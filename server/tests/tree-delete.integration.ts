/**
 * Deleting a tree while people are connected to it
 *
 * A tree's row and its live room are two different things, and the delete has to
 * end both. Left running, the room goes on accepting frames, and its next save
 * has no tree to point at: the upsert fails on the foreign key, once for the
 * debounce that was armed and again when the room is evicted.
 *
 * Boots two instances of its own, rather than leaning on the one on :4000, so it
 * can read what they log: "nothing failed" is an assertion here, and only a
 * process this script started can be asked.
 *
 * Verifies, with a socket on each instance:
 *   1. The delete closes the socket on the instance that served it
 *   2. It closes the socket on the other one too, across the Redis relay
 *   3. A frame already on the wire as the socket closes writes nothing
 *   4. Neither instance logs a failed save, through debounce and eviction
 *   5. A connect that loses the race with the delete is refused, not left in a room
 *   6. A reconnect afterwards is refused: there is no ticket to be had for the tree
 *   7. A REST write afterwards is refused
 *   8. A room that never heard about the delete ends itself at its next save,
 *      which is what is left when the relay is down or the publish was missed
 *
 * Prerequisites:
 *   - Redis and Postgres reachable at the URLs in server/.env
 *   - Ports 4011 and 4012 free
 *
 * Safety: the database behind this is real. Everything here is on a tree this
 * script made, for users it made, and cleanup is scoped to exactly those.
 *
 * Usage:
 *   npx tsx tests/tree-delete.integration.ts
 */

import 'dotenv/config'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import WebSocket from 'ws'
import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as encoding from 'lib0/encoding'
import { prisma } from '../src/prisma.js'
import { signAccessToken } from '../src/lib/jwt.js'
import { wsUrl } from './support/wsTicket.js'

// Clear of the 4001 collab-cluster uses: a server left behind there would answer
// the health check here, and this script would read an empty log and call it clean.
const PORT_A = 4011
const PORT_B = 4012
const API_A = `http://localhost:${PORT_A}/api`
const API_B = `http://localhost:${PORT_B}/api`

/** Past the debounce and the eviction window the instances are started with. */
const DOC_SAVE_DEBOUNCE_MS = 200
const ROOM_IDLE_EVICT_MS = 300
const QUIET_MS = DOC_SAVE_DEBOUNCE_MS + ROOM_IDLE_EVICT_MS + 700

/** How long a socket gets to hear about a delete before it counts as ignored. */
const CLOSE_WAIT_MS = 1000
/** What the server sends for "there is no such tree for you". */
const CLOSE_TREE_UNAVAILABLE = 4003

const RACE_ROUNDS = 20

const FAILED_SAVE = /\[yjs\] save error/

// ── ANSI helpers ──────────────────────────────────────────────────
const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`

let passed = 0
let failed = 0
function ok(label: string, detail = '') {
  passed++
  console.log(`  ${green('✓')} ${label}${detail ? `  ${detail}` : ''}`)
}
function fail(label: string, detail = '') {
  failed++
  console.log(`  ${red('✗')} ${label}${detail ? `  ${detail}` : ''}`)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ── Instances ─────────────────────────────────────────────────────
const SERVER_DIR = path.resolve(import.meta.dirname, '..')

interface Instance {
  child: ChildProcessWithoutNullStreams
  log(): string
  stop(): void
}

async function waitForHealth(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${port}/api/health`)).ok) return true
    } catch {
      // not up yet
    }
    await sleep(100)
  }
  return false
}

async function startInstance(port: number): Promise<Instance> {
  // node rather than npx, so killing the child kills the server and not a wrapper.
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      DOC_SAVE_DEBOUNCE_MS: String(DOC_SAVE_DEBOUNCE_MS),
      ROOM_IDLE_EVICT_MS: String(ROOM_IDLE_EVICT_MS),
    },
    stdio: 'pipe',
  })
  let output = ''
  child.stdout.on('data', (d) => { output += d.toString() })
  child.stderr.on('data', (d) => { output += d.toString() })

  const instance = { child, log: () => output, stop: () => { child.kill() } }
  if (!(await waitForHealth(port, 15000))) {
    instance.stop()
    throw new Error(`instance on :${port} never became healthy\n${output}`)
  }
  return instance
}

// ── Test utilities (same shapes as collab.integration.ts) ─────────
async function createUser(phone: string, name: string) {
  const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone, name } })
  return { user, token: signAccessToken({ sub: user.id }) }
}

async function apiCall(base: string, path: string, token: string, method = 'GET', body?: object) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  try { return { status: res.status, body: JSON.parse(text) } }
  catch { return { status: res.status, body: text } }
}

/** `opened` is false for an upgrade the server refused before there was a socket. */
interface CloseInfo { code: number; reason: string; opened: boolean }

interface Client {
  ws: WebSocket
  /** Resolves on the server's first frame: this socket has been let into the room. */
  admitted: Promise<void>
  closed: Promise<CloseInfo>
}

async function connect(port: number, token: string, treeId: string): Promise<Client> {
  return open(await wsUrl(port, token, treeId))
}

function open(url: string): Client {
  const ws = new WebSocket(url)
  let opened = false
  ws.on('open', () => { opened = true })
  const admitted = new Promise<void>((resolve) => ws.once('message', () => resolve()))
  const closed = new Promise<CloseInfo>((resolve) => {
    ws.on('close', (code, reason) => resolve({ code, reason: reason.toString(), opened }))
  })
  ws.on('error', (e) => console.error(`      WS error on ${new URL(url).host}:`, e.message))
  return { ws, admitted, closed }
}

/** The close, or null if the socket was still open when the wait ran out. */
function closedWithin(client: Client, ms: number): Promise<CloseInfo | null> {
  return Promise.race([client.closed, sleep(ms).then(() => null)])
}

/** A sync frame carrying a person, the way a client writing straight to the doc would. */
function writeFrame(): Buffer {
  const doc = new Y.Doc()
  doc.getMap('persons').set('ghost', { id: 'ghost', name: 'Written after the delete', x: 0, y: 0 })
  const msg = encoding.createEncoder()
  encoding.writeVarUint(msg, 0 /* MESSAGE_SYNC */)
  syncProtocol.writeUpdate(msg, Y.encodeStateAsUpdate(doc))
  return Buffer.from(encoding.toUint8Array(msg))
}

const CLEANUP_PHONES = ['+15559990031', '+15559990032']

async function cleanup(treeIds: string[]) {
  await prisma.familyTree.deleteMany({ where: { id: { in: treeIds } } })
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}

const failedSaves = (instance: Instance) => instance.log().split('\n').filter((line) => FAILED_SAVE.test(line)).length

function checkClosed(label: string, close: CloseInfo | null) {
  if (close?.code === CLOSE_TREE_UNAVAILABLE) ok(`${label} closed with ${close.code}`, `"${close.reason}"`)
  else if (close) fail(`${label} closed with ${close.code}, wanted ${CLOSE_TREE_UNAVAILABLE}`)
  else fail(`${label} still open ${CLOSE_WAIT_MS}ms after the delete`)
}

// ── Main test ─────────────────────────────────────────────────────
async function run() {
  console.log(bold('\n── Deleting a tree with people connected ───────────────'))

  const instances: Instance[] = []
  const treeIds: string[] = []

  try {
    console.log('\n[1] Starting two instances…')
    const [a, b] = await Promise.all([startInstance(PORT_A), startInstance(PORT_B)])
    instances.push(a, b)
    ok(`instances healthy on :${PORT_A} and :${PORT_B}`)

    await cleanup([])
    const { token: tokenA } = await createUser(CLEANUP_PHONES[0], 'Alice Delete')
    const { token: tokenB } = await createUser(CLEANUP_PHONES[1], 'Bob Delete')

    console.log('\n[2] Alice makes a tree on A and Bob joins it through B…')
    const { body: tree } = await apiCall(API_A, '/trees', tokenA, 'POST', { name: 'ZZ tree-delete' })
    treeIds.push(tree.id)
    const { body: inv } = await apiCall(API_A, `/trees/${tree.id}/invites`, tokenA, 'POST', { role: 'EDITOR' })
    await apiCall(API_B, `/trees/join/${inv.token}`, tokenB, 'POST')

    const alice = await connect(PORT_A, tokenA, tree.id)
    const bob = await connect(PORT_B, tokenB, tree.id)
    await Promise.all([alice.admitted, bob.admitted])
    ok('Alice is in the room on A, Bob in the room on B')

    console.log('\n[3] An edit arms the save, and the tree is deleted inside the debounce…')
    // Paused sockets read nothing, so neither client sees the close until told to.
    // Whatever they send below reaches a server that has already started closing,
    // every run, rather than only when the timing happens to fall that way.
    alice.ws.pause()
    bob.ws.pause()
    await apiCall(API_A, `/trees/${tree.id}/persons`, tokenA, 'POST', { name: 'Carol', x: 0, y: 0 })
    const { status: deleted } = await apiCall(API_A, `/trees/${tree.id}`, tokenA, 'DELETE')
    if (deleted === 204) ok('DELETE returned 204')
    else fail(`DELETE returned ${deleted}`)

    // The relay is a publish away from reaching B.
    await sleep(150)

    console.log('\n[4] Both sockets write as the close reaches them…')
    alice.ws.send(writeFrame())
    bob.ws.send(writeFrame())
    alice.ws.resume()
    bob.ws.resume()

    console.log('\n[5] Each socket is told…')
    checkClosed('the socket on the instance that served the delete', await closedWithin(alice, CLOSE_WAIT_MS))
    checkClosed('the socket on the other instance', await closedWithin(bob, CLOSE_WAIT_MS))
    alice.ws.terminate()
    bob.ws.terminate()

    console.log('\n[6] Nothing tried to save into the deleted tree…')
    await sleep(QUIET_MS)
    for (const [name, instance] of [['A', a], ['B', b]] as const) {
      const count = failedSaves(instance)
      if (count === 0) ok(`instance ${name} logged no failed save`)
      else fail(`instance ${name} logged ${count} failed save(s)`)
    }

    console.log('\n[7] A connect racing the delete does not survive it…')
    let survivors = 0
    let wrongCode = 0
    for (let round = 0; round < RACE_ROUNDS; round++) {
      const { body: racing } = await apiCall(API_A, '/trees', tokenA, 'POST', { name: 'ZZ tree-delete race' })
      treeIds.push(racing.id)
      // The ticket first, so it is the socket that races the delete. It loses
      // either way: let in and then closed with 4003, or refused at the upgrade
      // because the delete took its ticket with the tree.
      const racer = open(await wsUrl(PORT_A, tokenA, racing.id))
      await apiCall(API_A, `/trees/${racing.id}`, tokenA, 'DELETE')
      const close = await closedWithin(racer, CLOSE_WAIT_MS)
      if (close === null) survivors++
      else if (close.code !== CLOSE_TREE_UNAVAILABLE && close.opened) wrongCode++
      racer.ws.terminate()
    }
    if (survivors === 0 && wrongCode === 0) ok(`all ${RACE_ROUNDS} racing sockets refused`)
    else fail(`${survivors} of ${RACE_ROUNDS} racing sockets left open, ${wrongCode} closed with the wrong code`)

    console.log('\n[8] The tree stays shut afterwards…')
    const { status: ticket } = await apiCall(API_B, `/trees/${tree.id}/ws-ticket`, tokenB, 'POST')
    if (ticket === 404) ok('a reconnect gets no ticket: 404')
    else fail(`a ticket for the deleted tree returned ${ticket}`)

    const { status: write } = await apiCall(API_B, `/trees/${tree.id}/persons`, tokenB, 'POST', { name: 'Dan', x: 0, y: 0 })
    if (write === 404) ok('a REST write is refused with 404')
    else fail(`a REST write returned ${write}`)

    console.log('\n[9] A room that missed the delete finds out at its next save…')
    // The write arms a 200ms save and the delete must land before it fires, so this
    // step races a timer. This is the first familyTree.delete in the process, and its
    // cold start (plus a slow CI runner) can lose: the save then succeeds and nothing
    // is left to close the socket. That is the scenario not happening, not the server
    // failing, so such an attempt is void: go again on a fresh tree, now warm.
    let unaware: Client | null = null
    let savesBefore = 0
    for (let attempt = 1; attempt <= 5 && !unaware; attempt++) {
      const { body: missed } = await apiCall(API_A, '/trees', tokenA, 'POST', { name: 'ZZ tree-delete missed' })
      treeIds.push(missed.id)
      const candidate = await connect(PORT_A, tokenA, missed.id)
      await candidate.admitted
      savesBefore = failedSaves(a)
      await apiCall(API_A, `/trees/${missed.id}/persons`, tokenA, 'POST', { name: 'Erin', x: 0, y: 0 })
      const armedAt = Date.now()
      // Behind the server's back, so no relay and no discard: this scratch tree's
      // row simply goes, which is exactly what an instance out of Redis's reach sees.
      await prisma.familyTree.delete({ where: { id: missed.id } })
      const deleteMs = Date.now() - armedAt
      if (deleteMs < DOC_SAVE_DEBOUNCE_MS) unaware = candidate
      else {
        console.log(`      attempt ${attempt}: the delete took ${deleteMs}ms, past the ${DOC_SAVE_DEBOUNCE_MS}ms debounce; retrying`)
        candidate.ws.terminate()
      }
    }
    if (!unaware) throw new Error(`the delete never beat the ${DOC_SAVE_DEBOUNCE_MS}ms debounce in 5 attempts`)
    checkClosed('a socket in that room', await closedWithin(unaware, DOC_SAVE_DEBOUNCE_MS + CLOSE_WAIT_MS))
    unaware.ws.terminate()
    if (failedSaves(a) === savesBefore) ok('the failed save was the signal, not an error')
    else fail('the save that found the tree gone was logged as a failure')
  } finally {
    await cleanup(treeIds)
    for (const instance of instances) instance.stop()
    await prisma.$disconnect()
  }

  console.log(bold('\n────────────────────────────────────────'))
  if (failed === 0) console.log(green(bold(`✅  PASS  ${passed} checks passed`)))
  else { console.log(red(bold(`❌  FAIL  ${failed} check(s) failed, ${passed} passed`))); process.exit(1) }
  console.log('────────────────────────────────────────\n')
}

run().catch((e) => {
  console.error(red('Unhandled error:'), e)
  process.exit(1)
})
