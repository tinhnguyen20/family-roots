/**
 * Cross-instance collaboration integration test
 *
 * This is the test the Redis relay (ws/redisRelay.ts) exists to pass. It boots
 * a *second* server process on a different port, sharing the same Postgres and
 * Redis as the one already running, and proves a mutation made through one
 * instance reaches a collaborator whose WebSocket is connected to the other —
 * something the old in-process-only `rooms` Map could never do.
 *
 * Verifies:
 *   1. A REST mutation answered by instance A reaches a WS client connected
 *      only to instance B (no WS connection to A at all)
 *   2. The reverse direction: instance B → a client only connected to A
 *   3. Awareness (presence) crosses the same way
 *   4. Each instance applies its own locally-originated event exactly once
 *      (the self-echo filter in redisRelay.ts doesn't double-broadcast)
 *
 * Prerequisites:
 *   - Instance A already running on localhost:4000  (cd server && npm run dev)
 *   - Redis and Postgres reachable at the URLs in server/.env
 *   - This script spawns instance B itself (PORT=4001), sharing that same env
 *
 * Usage:
 *   npx tsx tests/collab-cluster.integration.ts
 */

import 'dotenv/config'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import WebSocket from 'ws'
import { prisma } from '../src/prisma.js'
import { signAccessToken, generateRefreshToken } from '../src/lib/jwt.js'
import { wsUrl } from './support/wsTicket.js'

const PORT_A = 4000
const PORT_B = 4001
const API_A = `http://localhost:${PORT_A}/api`
const API_B = `http://localhost:${PORT_B}/api`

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

// ── Second instance ──────────────────────────────────────────────
const SERVER_DIR = path.resolve(import.meta.dirname, '..')

function waitForHealth(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  return (async function poll(): Promise<boolean> {
    try {
      const res = await fetch(`http://localhost:${port}/api/health`)
      if (res.ok) return true
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) return false
    await new Promise((r) => setTimeout(r, 200))
    return poll()
  })()
}

interface InstanceB {
  child: ChildProcessWithoutNullStreams
  stop(): void
}

async function spawnInstanceB(): Promise<InstanceB> {
  // node rather than npx, so killing the child kills the server and not a wrapper.
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(PORT_B) },
    stdio: 'pipe',
  })
  let output = ''
  let stopping = false
  child.stdout.on('data', (d) => { output += d.toString() })
  child.stderr.on('data', (d) => { output += d.toString() })
  child.on('exit', (code, signal) => {
    if (!stopping && code !== null && code !== 0) console.error(`      instance B exited early: code=${code} signal=${signal}\n${output}`)
  })

  const instance = { child, stop: () => { stopping = true; child.kill() } }
  const healthy = await waitForHealth(PORT_B, 15000)
  if (!healthy) {
    instance.stop()
    throw new Error(`instance B never became healthy on :${PORT_B}\n${output}`)
  }
  return instance
}

// ── Test utilities (same shapes as collab.integration.ts) ─────────
async function getOrCreateUser(phone: string, name: string) {
  const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone, name } })
  const token = signAccessToken({ sub: user.id, phone: user.phone })
  const refresh = generateRefreshToken()
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt },
  })
  return { user, token }
}

async function connectWS(port: number, token: string, treeId: string, label: string): Promise<{ ws: WebSocket; msgs: Buffer[] }> {
  const url = await wsUrl(port, token, treeId)
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const msgs: Buffer[] = []
    ws.on('open', () => console.log(`      ✓ ${label} WS open (:${port})`))
    ws.on('message', (d: Buffer) => msgs.push(d))
    ws.on('error', (e: Error) => { console.error(`      ${label} WS error:`, e.message); reject(e) })
    setTimeout(() => resolve({ ws, msgs }), 1200)
  })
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

const CLEANUP_PHONES = ['+15559990021', '+15559990022']

async function setup() {
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}
async function cleanup(treeId?: string) {
  if (treeId) await prisma.familyTree.deleteMany({ where: { id: treeId } })
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}

// ── Awareness wire helpers (mirrors collab.integration.ts) ────────
function encodeVarUint(n: number): number[] {
  const out: number[] = []
  while (n > 0x7f) { out.push((n & 0x7f) | 0x80); n >>>= 7 }
  out.push(n)
  return out
}
function encodeVarString(s: string): number[] {
  const bytes = [...Buffer.from(s, 'utf8')]
  return [...encodeVarUint(bytes.length), ...bytes]
}
function buildAwarenessMsg(clientId: number, state: object | null): Buffer {
  const stateStr = state === null ? 'null' : JSON.stringify(state)
  const update = [...encodeVarUint(1), ...encodeVarUint(clientId), ...encodeVarUint(1), ...encodeVarString(stateStr)]
  return Buffer.from([1, ...encodeVarUint(update.length), ...update])
}

// ── Main test ───────────────────────────────────────────────────────
async function run() {
  console.log(bold('\n── Cross-instance collaboration test (Redis relay) ─────'))

  let treeId = ''
  let instanceB: InstanceB | null = null

  try {
    const a0 = await waitForHealth(PORT_A, 1000)
    if (!a0) {
      fail(`instance A not reachable on :${PORT_A} — start it first with \`npm run dev\``)
      return
    }
    ok(`instance A already running on :${PORT_A}`)

    console.log('\n[1] Spawning instance B…')
    instanceB = await spawnInstanceB()
    ok(`instance B healthy on :${PORT_B}`)

    await setup()

    console.log('\n[2] Setting up test users…')
    const { user: alice, token: tokenA } = await getOrCreateUser(CLEANUP_PHONES[0], 'Alice Cluster')
    const { user: bob, token: tokenB } = await getOrCreateUser(CLEANUP_PHONES[1], 'Bob Cluster')
    ok(`Alice created  id=${alice.id}`)
    ok(`Bob created    id=${bob.id}`)

    console.log('\n[3] Alice creates a tree via instance A…')
    const { status: treeStatus, body: tree } = await apiCall(API_A, '/trees', tokenA, 'POST', { name: 'Cluster Test Tree' })
    if (treeStatus === 201 && tree.id) { treeId = tree.id; ok(`Tree created  id=${tree.id}`) }
    else { fail(`Tree creation failed  status=${treeStatus}`); return }

    console.log('\n[4] Alice invites Bob (via A); Bob joins via instance B…')
    const { body: inv } = await apiCall(API_A, `/trees/${treeId}/invites`, tokenA, 'POST', { role: 'EDITOR' })
    const { status: joinStatus, body: joined } = await apiCall(API_B, `/trees/join/${inv.token}`, tokenB, 'POST')
    if (joinStatus === 200 && joined.role) ok(`Bob joined as ${joined.role} (REST answered by instance B)`)
    else { fail(`Bob join failed  status=${joinStatus}`); return }

    console.log('\n[5] Alice connects her WS to instance A; Bob connects his to instance B…')
    const { ws: wsA, msgs: msgsA } = await connectWS(PORT_A, tokenA, treeId, 'Alice')
    const { ws: wsB, msgs: msgsB } = await connectWS(PORT_B, tokenB, treeId, 'Bob')
    if (wsA.readyState !== WebSocket.OPEN || wsB.readyState !== WebSocket.OPEN) {
      fail('one of the WS connections did not open'); wsA.close(); wsB.close(); return
    }
    ok('Alice on :4000, Bob on :4001 — no WebSocket connects the two processes directly')

    console.log('\n[6] Alice creates a person via instance A → must reach Bob on instance B…')
    const bBefore = msgsB.length
    const { status: ps, body: person } = await apiCall(API_A, `/trees/${treeId}/persons`, tokenA, 'POST', {
      name: 'Carol Cluster', x: 400, y: 300,
    })
    if (ps === 202 && person.id) ok(`Alice REST (instance A) returned 202  person id=${person.id}`)
    else fail(`Unexpected response  status=${ps}  body=${JSON.stringify(person)}`)

    await new Promise((r) => setTimeout(r, 900))
    const bNew = msgsB.length - bBefore
    if (bNew === 1) ok(`Bob (instance B) received exactly 1 broadcast — crossed the Redis relay, no duplicate`)
    else if (bNew > 1) fail(`Bob received ${bNew} broadcasts for one mutation — self-echo or double-apply`)
    else fail(`Bob received nothing — the mutation never crossed from instance A to instance B`)

    console.log('\n[7] Bob creates a person via instance B → must reach Alice on instance A…')
    const aBefore = msgsA.length
    const { status: ps2, body: person2 } = await apiCall(API_B, `/trees/${treeId}/persons`, tokenB, 'POST', {
      name: 'Dan Cluster', x: 600, y: 300,
    })
    if (ps2 === 202 && person2.id) ok(`Bob REST (instance B) returned 202  person id=${person2.id}`)
    else fail(`Unexpected response  status=${ps2}  body=${JSON.stringify(person2)}`)

    await new Promise((r) => setTimeout(r, 900))
    const aNew = msgsA.length - aBefore
    if (aNew === 1) ok(`Alice (instance A) received exactly 1 broadcast from Bob's mutation on instance B`)
    else if (aNew > 1) fail(`Alice received ${aNew} broadcasts for one mutation — self-echo or double-apply`)
    else fail(`Alice received nothing — the mutation never crossed from instance B to instance A`)

    console.log('\n[8] Verifying both instances converge in Postgres…')
    await new Promise((r) => setTimeout(r, 500))
    const persons = await prisma.person.findMany({ where: { treeId } })
    const names = persons.map((p) => p.name)
    if (names.includes('Carol Cluster') && names.includes('Dan Cluster')) {
      ok(`Both mutations materialized  (${names.join(', ')})`)
    } else {
      fail(`Materialized rows missing one side  (${names.join(', ')})`)
    }

    console.log('\n[9] Awareness: Alice (instance A) publishes presence → must reach Bob (instance B)…')
    const aliceClientId = 88001
    const bBeforeAw = msgsB.length
    wsA.send(buildAwarenessMsg(aliceClientId, { user: { name: 'Alice Cluster', color: '#2563eb' } }))
    await new Promise((r) => setTimeout(r, 500))
    const awMsgsB = msgsB.slice(bBeforeAw).filter((m) => m[0] === 1 /* MESSAGE_AWARENESS */)
    if (awMsgsB.length > 0) ok(`Bob (instance B) received ${awMsgsB.length} awareness message(s) from Alice (instance A)`)
    else fail(`Bob received no awareness broadcast — presence didn't cross instances`)

    wsA.close()
    wsB.close()
  } finally {
    // Instance B goes first: if the cleanup throws, it must not be left running on :4001.
    if (instanceB) {
      instanceB.stop()
      await new Promise((r) => setTimeout(r, 300))
    }
    await cleanup(treeId)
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
