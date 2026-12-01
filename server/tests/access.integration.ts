/**
 * Taking access back
 *
 * Invites used to be permanent, membership could not be withdrawn, any admin
 * could demote the owner and then delete the tree, and a socket outlived both
 * the access token that opened it and the membership behind it. This script
 * holds the line on each of those against real instances.
 *
 * Verifies:
 *   1. A new link lasts a week and ten joins; the eleventh is refused, and a
 *      member re-using a link costs it nothing
 *   2. A revoked link is refused, and links are listed without their tokens
 *   3. Nobody grants past their own role; an editor manages only their own links
 *   4. The owner cannot be demoted, removed or leave, and only they can delete
 *   5. Removing a member closes their socket on another instance, refuses them a
 *      ticket, and kills the links they made; demoting one kills their stronger links
 *   6. A ticket opens one socket, once, for one tree, for seconds; the access
 *      token in the url opens nothing
 *   7. A socket is closed when the access token that opened it expires
 *   8. A quiz link is made and listed as one, and joining by it answers so, for
 *      a new member and for one re-using it; a plain link answers not; a
 *      revoked quiz link is refused like any other
 *
 * Prerequisites:
 *   - Redis and Postgres reachable at the URLs in server/.env
 *   - Ports 4013 and 4014 free
 *
 * Safety: the database behind this is real. Everything here is on trees this
 * script made, for users it made, and cleanup is scoped to exactly those.
 *
 * Usage:
 *   npx tsx tests/access.integration.ts
 */

import 'dotenv/config'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import jwt from 'jsonwebtoken'
import WebSocket from 'ws'
import { prisma } from '../src/prisma.js'
import { signAccessToken } from '../src/lib/jwt.js'
import { wsTicket, wsUrl } from './support/wsTicket.js'

// Clear of collab-cluster's 4001 and tree-delete's 4011/4012.
const PORT_A = 4013
const PORT_B = 4014
const API_A = `http://localhost:${PORT_A}/api`
const API_B = `http://localhost:${PORT_B}/api`

/** Short, so an expired ticket is a sleep away. Every other ticket here is spent at once. */
const WS_TICKET_TTL_MS = 1500

const CLOSE_SESSION_EXPIRED = 4001
const CLOSE_ACCESS_REVOKED = 4004

const CLOSE_WAIT_MS = 1500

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
function expect(label: string, actual: unknown, wanted: unknown) {
  if (actual === wanted) ok(label)
  else fail(label, `got ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`)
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
    env: { ...process.env, PORT: String(port), WS_TICKET_TTL_MS: String(WS_TICKET_TTL_MS) },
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

// ── Test utilities ────────────────────────────────────────────────
const CLEANUP_PHONES = Array.from({ length: 16 }, (_, i) => `+155599900${40 + i}`)

async function createUser(phone: string, name: string) {
  const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone, name } })
  return { user, token: signAccessToken({ sub: user.id }) }
}

async function cleanup(treeIds: string[]) {
  await prisma.familyTree.deleteMany({ where: { id: { in: treeIds } } })
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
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

interface Client {
  ws: WebSocket
  /** Resolves on the server's first frame: this socket has been let into the room. */
  admitted: Promise<void>
  closed: Promise<{ code: number; reason: string }>
}

function open(url: string): Client {
  const ws = new WebSocket(url)
  const admitted = new Promise<void>((resolve) => ws.once('message', () => resolve()))
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    ws.on('close', (code, reason) => resolve({ code, reason: reason.toString() }))
  })
  ws.on('error', () => {})
  return { ws, admitted, closed }
}

/** The close code, or null if the socket was still open when the wait ran out. */
async function closeCodeWithin(client: Client, ms: number): Promise<number | null> {
  const close = await Promise.race([client.closed, sleep(ms).then(() => null)])
  return close?.code ?? null
}

/** 101 if the upgrade was accepted, otherwise the HTTP status it was refused with. */
function upgradeStatus(url: string): Promise<number> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url)
    ws.on('open', () => {
      resolve(101)
      ws.terminate()
    })
    ws.on('unexpected-response', (req, res) => {
      resolve(res.statusCode ?? 0)
      req.destroy()
    })
    ws.on('error', () => resolve(0))
  })
}

// ── Main test ─────────────────────────────────────────────────────
async function run() {
  console.log(bold('\n── Taking access back ──────────────────────────────────'))

  const instances: Instance[] = []
  const treeIds: string[] = []

  try {
    console.log('\n[1] Starting two instances…')
    const [a, b] = await Promise.all([startInstance(PORT_A), startInstance(PORT_B)])
    instances.push(a, b)
    ok(`instances healthy on :${PORT_A} and :${PORT_B}`)

    await cleanup([])
    const olive = await createUser(CLEANUP_PHONES[0], 'Olive Owner')
    const adam = await createUser(CLEANUP_PHONES[1], 'Adam Admin')
    const eve = await createUser(CLEANUP_PHONES[2], 'Eve Editor')
    const crowd = await Promise.all(
      Array.from({ length: 11 }, (_, i) => createUser(CLEANUP_PHONES[3 + i], `Cousin ${i}`)),
    )

    const { body: tree } = await apiCall(API_A, '/trees', olive.token, 'POST', { name: 'ZZ access' })
    treeIds.push(tree.id)
    expect('whoever creates a tree is its owner', tree.role, 'OWNER')

    console.log('\n[2] A new link lasts a week and ten joins…')
    const { body: link } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'VIEWER' })
    const days = (new Date(link.expiresAt).getTime() - Date.now()) / 86_400_000
    if (days > 6.9 && days <= 7) ok('it expires in seven days', days.toFixed(3))
    else fail('it expires in seven days', `${days} days`)
    expect('it allows ten joins', link.maxUses, 10)

    const joins = []
    for (const cousin of crowd.slice(0, 10)) {
      joins.push((await apiCall(API_A, `/trees/join/${link.token}`, cousin.token, 'POST')).status)
    }
    expect('ten people join with it', joins.filter((s) => s === 200).length, 10)
    const { status: eleventh } = await apiCall(API_B, `/trees/join/${link.token}`, crowd[10].token, 'POST')
    expect('the eleventh is refused', eleventh, 404)
    const { status: again, body: rejoined } = await apiCall(API_A, `/trees/join/${link.token}`, crowd[0].token, 'POST')
    expect('a member re-using the spent link still gets in', again, 200)
    expect('…as what they already were', rejoined.role, 'VIEWER')
    const used = await prisma.treeInvite.findUniqueOrThrow({ where: { id: link.id } })
    expect('…and it cost the link nothing', used.useCount, 10)

    const { status: tooLong } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', {
      role: 'VIEWER',
      expiresInDays: 365,
    })
    expect('a link may not be asked to last a year', tooLong, 400)

    console.log('\n[3] A revoked link stops working…')
    const { body: revoked } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'EDITOR' })
    const { status: revokeStatus } = await apiCall(API_B, `/trees/${tree.id}/invites/${revoked.id}`, olive.token, 'DELETE')
    expect('revoking answers 204', revokeStatus, 204)
    const { status: afterRevoke } = await apiCall(API_A, `/trees/join/${revoked.token}`, eve.token, 'POST')
    expect('the revoked link is refused', afterRevoke, 404)

    const { body: forAdam } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'ADMIN' })
    await apiCall(API_A, `/trees/join/${forAdam.token}`, adam.token, 'POST')
    const { body: forEve } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'EDITOR' })
    await apiCall(API_A, `/trees/join/${forEve.token}`, eve.token, 'POST')

    const { body: listed } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token)
    expect('the owner sees the live links, not the spent or revoked ones', listed.invites.length, 2)
    if (listed.invites.every((i: Record<string, unknown>) => !('token' in i))) ok('no listed link carries its token')
    else fail('a listed link carries its token')

    console.log('\n[4] Nobody grants past their own role…')
    const { status: eveAdmin } = await apiCall(API_A, `/trees/${tree.id}/invites`, eve.token, 'POST', { role: 'ADMIN' })
    expect('an editor cannot make an admin link', eveAdmin, 403)
    const { body: evesLink } = await apiCall(API_A, `/trees/${tree.id}/invites`, eve.token, 'POST', { role: 'VIEWER' })
    const { body: eveSees } = await apiCall(API_A, `/trees/${tree.id}/invites`, eve.token)
    expect('an editor sees only the links they made', JSON.stringify(eveSees.invites.map((i: { id: string }) => i.id)), JSON.stringify([evesLink.id]))
    const { status: eveRevokes } = await apiCall(API_A, `/trees/${tree.id}/invites/${forAdam.id}`, eve.token, 'DELETE')
    expect("an editor cannot revoke someone else's link", eveRevokes, 403)

    console.log('\n[5] The owner keeps the tree…')
    const { status: demoteOwner } = await apiCall(API_A, `/trees/${tree.id}/members/${olive.user.id}`, adam.token, 'PATCH', { role: 'VIEWER' })
    expect('an admin cannot demote the owner', demoteOwner, 403)
    const { status: removeOwner } = await apiCall(API_A, `/trees/${tree.id}/members/${olive.user.id}`, adam.token, 'DELETE')
    expect('an admin cannot remove the owner', removeOwner, 403)
    const { status: ownerLeaves } = await apiCall(API_A, `/trees/${tree.id}/members/${olive.user.id}`, olive.token, 'DELETE')
    expect('the owner cannot leave', ownerLeaves, 403)
    const { status: adminDeletes } = await apiCall(API_A, `/trees/${tree.id}`, adam.token, 'DELETE')
    expect('an admin cannot delete the tree', adminDeletes, 403)
    const { status: ghost } = await apiCall(API_A, `/trees/${tree.id}/members/not-a-member`, adam.token, 'PATCH', { role: 'VIEWER' })
    expect('changing someone who is not a member is a 404, not a crash', ghost, 404)
    const { body: members } = await apiCall(API_B, `/trees/${tree.id}/members`, adam.token)
    const owner = members.members.find((m: { userId: string }) => m.userId === olive.user.id)
    expect('the member list names the owner', owner?.role, 'OWNER')
    const { body: adamsTrees } = await apiCall(API_A, '/trees', adam.token)
    expect('to an admin it is an admin tree', adamsTrees.trees.find((t: { id: string }) => t.id === tree.id)?.role, 'ADMIN')

    console.log('\n[6] Removing Eve on A reaches her socket on B…')
    const eveSocket = open(await wsUrl(PORT_B, eve.token, tree.id))
    const adamSocket = open(await wsUrl(PORT_B, adam.token, tree.id))
    await Promise.all([eveSocket.admitted, adamSocket.admitted])
    const spareTicket = await wsTicket(API_B, eve.token, tree.id)

    const { status: removed } = await apiCall(API_A, `/trees/${tree.id}/members/${eve.user.id}`, adam.token, 'DELETE')
    expect('an admin removes an editor', removed, 204)
    expect('her socket on the other instance is closed as revoked', await closeCodeWithin(eveSocket, CLOSE_WAIT_MS), CLOSE_ACCESS_REVOKED)
    expect("everyone else's stays open", await closeCodeWithin(adamSocket, 300), null)
    const { status: noTicket } = await apiCall(API_A, `/trees/${tree.id}/ws-ticket`, eve.token, 'POST')
    expect('she gets no new ticket', noTicket, 404)
    expect('the ticket she already held opens nothing', await upgradeStatus(`ws://localhost:${PORT_B}/yjs/${tree.id}?ticket=${spareTicket}`), 401)
    const { status: herLink } = await apiCall(API_A, `/trees/join/${evesLink.token}`, crowd[10].token, 'POST')
    expect('the link she made is dead', herLink, 404)
    adamSocket.ws.terminate()

    const { body: adamsLink } = await apiCall(API_A, `/trees/${tree.id}/invites`, adam.token, 'POST', { role: 'ADMIN' })
    await apiCall(API_A, `/trees/${tree.id}/members/${adam.user.id}`, olive.token, 'PATCH', { role: 'EDITOR' })
    const { status: strongerLink } = await apiCall(API_A, `/trees/join/${adamsLink.token}`, crowd[10].token, 'POST')
    expect('a demoted admin\'s admin link is dead', strongerLink, 404)

    const { status: leaves } = await apiCall(API_A, `/trees/${tree.id}/members/${crowd[1].user.id}`, crowd[1].token, 'DELETE')
    expect('a viewer can leave', leaves, 204)

    console.log('\n[7] A ticket is one socket, once, for one tree, for seconds…')
    const ticket = await wsTicket(API_A, olive.token, tree.id)
    expect('a fresh ticket opens the socket', await upgradeStatus(`ws://localhost:${PORT_A}/yjs/${tree.id}?ticket=${ticket}`), 101)
    expect('the same ticket again does not', await upgradeStatus(`ws://localhost:${PORT_B}/yjs/${tree.id}?ticket=${ticket}`), 401)

    const { body: other } = await apiCall(API_A, '/trees', olive.token, 'POST', { name: 'ZZ access other' })
    treeIds.push(other.id)
    const elsewhere = await wsTicket(API_A, olive.token, other.id)
    expect("another tree's ticket does not open this one", await upgradeStatus(`ws://localhost:${PORT_A}/yjs/${tree.id}?ticket=${elsewhere}`), 401)

    const stale = await wsTicket(API_A, olive.token, tree.id)
    await sleep(WS_TICKET_TTL_MS + 200)
    expect('an expired ticket does not', await upgradeStatus(`ws://localhost:${PORT_A}/yjs/${tree.id}?ticket=${stale}`), 401)
    expect('nor does an access token in the url', await upgradeStatus(`ws://localhost:${PORT_A}/yjs/${tree.id}?token=${olive.token}`), 401)

    console.log('\n[8] A socket ends with the access token that opened it…')
    const shortLived = jwt.sign({ sub: olive.user.id }, process.env.JWT_ACCESS_SECRET!, { expiresIn: 2 })
    const expiring = open(await wsUrl(PORT_A, shortLived, tree.id))
    await expiring.admitted
    expect('it is closed as expired', await closeCodeWithin(expiring, 4000), CLOSE_SESSION_EXPIRED)

    console.log('\n[9] A quiz link says so, and only that is different…')
    const { status: madeStatus, body: quizLink } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', {
      role: 'EDITOR',
      quiz: true,
    })
    expect('a quiz link is made', madeStatus, 201)
    expect('…and says it is one', quizLink.quiz, true)
    const { body: plainLink } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'VIEWER' })
    expect('a link made without asking is plain', plainLink.quiz, false)
    const { body: links } = await apiCall(API_B, `/trees/${tree.id}/invites`, olive.token)
    const listedAs = (id: string) => links.invites.find((i: { id: string }) => i.id === id)?.quiz
    expect('the quiz link is listed as one', listedAs(quizLink.id), true)
    expect('the plain link is listed as plain', listedAs(plainLink.id), false)

    const quinn = await createUser(CLEANUP_PHONES[14], 'Quinn Quiz')
    const { status: quizJoin, body: quizJoined } = await apiCall(API_A, `/trees/join/${quizLink.token}`, quinn.token, 'POST')
    expect('joining by it works like any link', quizJoin, 200)
    expect('…and answers that it is a quiz link', quizJoined.quiz, true)
    expect('…with the role it grants', quizJoined.role, 'EDITOR')
    const { status: quizAgain, body: quizRejoined } = await apiCall(API_B, `/trees/join/${quizLink.token}`, quinn.token, 'POST')
    expect('the same member re-using it gets in', quizAgain, 200)
    expect('…and is answered that it is a quiz link again', quizRejoined.quiz, true)

    const pat = await createUser(CLEANUP_PHONES[15], 'Pat Plain')
    const { body: plainJoined } = await apiCall(API_A, `/trees/join/${plainLink.token}`, pat.token, 'POST')
    expect('joining by a plain link answers that it is not a quiz link', plainJoined.quiz, false)

    const { body: revokedQuiz } = await apiCall(API_A, `/trees/${tree.id}/invites`, olive.token, 'POST', { role: 'VIEWER', quiz: true })
    await apiCall(API_A, `/trees/${tree.id}/invites/${revokedQuiz.id}`, olive.token, 'DELETE')
    const { status: afterQuizRevoke } = await apiCall(API_B, `/trees/join/${revokedQuiz.token}`, crowd[10].token, 'POST')
    expect('a revoked quiz link is refused like any other', afterQuizRevoke, 404)

    console.log('\n[10] Only the owner deletes…')
    const { status: ownerDeletes } = await apiCall(API_A, `/trees/${tree.id}`, olive.token, 'DELETE')
    expect('the owner deletes the tree', ownerDeletes, 204)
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
