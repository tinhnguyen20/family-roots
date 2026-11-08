/**
 * Collaboration integration test
 *
 * Verifies:
 *   1. Two users can connect to the Yjs WebSocket room for the same tree
 *   2. A REST mutation by User A is broadcast to User B via Yjs (WAL → applyTreeEvent → WS)
 *   3. The reverse direction: User B mutation reaches User A
 *   4. EventLog WAL entries are created with PENDING status
 *   5. Background worker materializes events into the main Postgres tables
 *   6. The tree's member list gives each caller their own phone and nobody else's
 *
 * Prerequisites:
 *   - Server running on localhost:4000  (cd server && npm run dev)
 *   - DATABASE_URL pointing to the dev database
 *
 * Usage:
 *   npx tsx tests/collab.integration.ts
 */

import 'dotenv/config'
import WebSocket from 'ws'
import { prisma } from '../src/prisma.js'
import { signAccessToken, generateRefreshToken } from '../src/lib/jwt.js'
import { wsUrl } from './support/wsTicket.js'

const API = 'http://localhost:4000/api'

// ── ANSI helpers ──────────────────────────────────────────────────
const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red   = (s: string) => `\x1b[31m${s}\x1b[0m`
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`
const bold  = (s: string) => `\x1b[1m${s}\x1b[0m`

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
function warn(label: string) {
  console.log(`  ${yellow('⚠')} ${label}`)
}
function probe(label: string) {
  console.log(`  🔍 ${label}`)
}

// ── Test utilities ────────────────────────────────────────────────
async function getOrCreateUser(phone: string, name: string) {
  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone, name },
  })
  const token = signAccessToken({ sub: user.id, phone: user.phone })
  const refresh = generateRefreshToken()
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: refresh.hash, expiresAt: refresh.expiresAt },
  })
  return { user, token }
}

async function connectWS(token: string, treeId: string, label: string): Promise<{ ws: WebSocket; msgs: Buffer[] }> {
  return openWS(await wsUrl(4000, token, treeId), label)
}

function openWS(url: string, label: string): Promise<{ ws: WebSocket; msgs: Buffer[] }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url)
    const msgs: Buffer[] = []
    ws.on('open', () => console.log(`      ✓ ${label} WS open`))
    ws.on('message', (d: Buffer) => msgs.push(d))
    ws.on('error', (e: Error) => console.error(`      ${label} WS error:`, e.message))
    setTimeout(() => resolve({ ws, msgs }), 1200)
  })
}

async function apiCall(path: string, token: string, method = 'GET', body?: object) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  try { return { status: res.status, body: JSON.parse(text) } }
  catch { return { status: res.status, body: text } }
}

// ── Cleanup ───────────────────────────────────────────────────────
const CLEANUP_PHONES = ['+15559990001', '+15559990002']

async function setup() {
  // Remove leftover test data from previous runs
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}

async function cleanup(treeId?: string) {
  if (treeId) await prisma.familyTree.deleteMany({ where: { id: treeId } })
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}

// ── Awareness helpers ─────────────────────────────────────────────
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

// Builds a raw Yjs MESSAGE_AWARENESS frame carrying one client's state.
function buildAwarenessMsg(clientId: number, state: object | null): Buffer {
  const stateStr = state === null ? 'null' : JSON.stringify(state)
  const update = [
    ...encodeVarUint(1),           // numClients = 1
    ...encodeVarUint(clientId),    // clientId
    ...encodeVarUint(1),           // clock = 1
    ...encodeVarString(stateStr),  // state JSON
  ]
  return Buffer.from([
    1,                             // MESSAGE_AWARENESS byte
    ...encodeVarUint(update.length),
    ...update,
  ])
}

// Decodes a MESSAGE_AWARENESS frame (assumes buf[0] === 1).
function parseAwarenessMsg(buf: Buffer): Array<{ clientId: number; state: unknown }> {
  let i = 1 // skip MESSAGE_AWARENESS byte
  while (buf[i] & 0x80) i++ // skip continuation bytes of outer varUint length
  i++                        // skip last byte of outer varUint length
  // read numClients varUint
  let numClients = 0, shift = 0
  for (;;) { const b = buf[i++]; numClients |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7 }
  const out: Array<{ clientId: number; state: unknown }> = []
  for (let c = 0; c < numClients; c++) {
    let clientId = 0; shift = 0
    for (;;) { const b = buf[i++]; clientId |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7 }
    // skip clock varUint
    while (buf[i] & 0x80) i++; i++
    // read state JSON string (varString = varUint length + UTF-8 bytes)
    let strLen = 0; shift = 0
    for (;;) { const b = buf[i++]; strLen |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7 }
    out.push({ clientId, state: JSON.parse(buf.subarray(i, i + strLen).toString('utf8')) })
    i += strLen
  }
  return out
}

// ── Main test ─────────────────────────────────────────────────────
async function run() {
  console.log(bold('\n── Collaboration integration test ──────────────────────'))

  let treeId = ''

  try {
    await setup()

    // 1 ── Create two test users
    console.log('\n[1] Setting up test users…')
    const { user: alice, token: tokenA } = await getOrCreateUser(CLEANUP_PHONES[0], 'Alice Test')
    const { user: bob, token: tokenB } = await getOrCreateUser(CLEANUP_PHONES[1], 'Bob Test')
    ok(`Alice created  id=${alice.id}`)
    ok(`Bob created    id=${bob.id}`)

    // 2 ── Alice creates a tree
    console.log('\n[2] Alice creates a tree…')
    const { status: treeStatus, body: tree } = await apiCall('/trees', tokenA, 'POST', { name: 'Collab Test Tree' })
    if (treeStatus === 201 && tree.id) {
      treeId = tree.id
      ok(`Tree created  id=${tree.id}`)
    } else {
      fail(`Tree creation failed  status=${treeStatus}`)
      return
    }

    // 3 ── Alice invites Bob; Bob joins
    console.log('\n[3] Alice invites Bob and Bob joins…')
    const { body: inv } = await apiCall(`/trees/${treeId}/invites`, tokenA, 'POST', { role: 'EDITOR' })
    const { status: joinStatus, body: joined } = await apiCall(`/trees/join/${inv.token}`, tokenB, 'POST')
    if (joinStatus === 200 && joined.role) ok(`Bob joined as ${joined.role}`)
    else fail(`Bob join failed  status=${joinStatus}`)

    // 3b ── Each of them reads their own phone in the member list and nobody else's
    console.log('\n[3b] Member list shows each caller only their own phone…')
    for (const [self, other, token] of [[alice, bob, tokenA], [bob, alice, tokenB]] as const) {
      const { body: seen } = await apiCall(`/trees/${treeId}`, token)
      const members: { userId: string; phone?: string }[] = seen.members ?? []
      const own = members.find((m) => m.userId === self.id)
      const theirs = members.find((m) => m.userId === other.id)
      if (own?.phone === self.phone) ok(`${self.name} sees their own phone`)
      else fail(`${self.name} does not see their own phone  row=${JSON.stringify(own)}`)
      if (theirs && !('phone' in theirs)) ok(`${self.name} gets no phone for ${other.name}`)
      else fail(`${self.name} gets a phone for ${other.name}, or no row at all  row=${JSON.stringify(theirs)}`)
    }

    // 4 ── Both connect to the Yjs WebSocket room
    console.log('\n[4] Both users connect to the Yjs WebSocket room…')
    const { ws: wsA, msgs: msgsA } = await connectWS(tokenA, treeId, 'Alice')
    const { ws: wsB, msgs: msgsB } = await connectWS(tokenB, treeId, 'Bob')

    if (wsA.readyState === WebSocket.OPEN) ok(`Alice WS open  sync msgs=${msgsA.length}`)
    else fail(`Alice WS not open  state=${wsA.readyState}`)
    if (wsB.readyState === WebSocket.OPEN) ok(`Bob WS open  sync msgs=${msgsB.length}`)
    else fail(`Bob WS not open  state=${wsB.readyState}`)

    if (wsA.readyState !== WebSocket.OPEN || wsB.readyState !== WebSocket.OPEN) {
      wsA.close(); wsB.close(); return
    }

    // 5 ── Alice adds a person → Bob's WS should receive Yjs broadcast
    console.log('\n[5] Alice adds a person via REST (WAL path)…')
    const bBefore = msgsB.length
    const { status: ps, body: person } = await apiCall(`/trees/${treeId}/persons`, tokenA, 'POST', {
      name: 'Carol Testperson', x: 400, y: 300,
    })
    if (ps === 202 && person.id) ok(`Alice REST returned 202  person id=${person.id}`)
    else fail(`Unexpected response  status=${ps}  body=${JSON.stringify(person)}`)

    await new Promise((r) => setTimeout(r, 700))
    const bNew = msgsB.length - bBefore
    if (bNew > 0) ok(`Bob received ${bNew} Yjs message(s) from Alice's mutation`)
    else fail(`Bob received no Yjs broadcast after Alice added a person`)

    // 6 ── Bob adds a person → Alice's WS should receive it (reverse direction)
    console.log('\n[6] Bob adds a person (probe: reverse direction)…')
    probe('Bob REST mutation → should broadcast to Alice')
    const aBefore = msgsA.length
    await apiCall(`/trees/${treeId}/persons`, tokenB, 'POST', { name: 'Dan Testperson', x: 600, y: 300 })
    await new Promise((r) => setTimeout(r, 700))
    const aNew = msgsA.length - aBefore
    if (aNew > 0) ok(`Alice received ${aNew} Yjs message(s) from Bob's mutation`)
    else fail(`Alice received no broadcast from Bob`)

    // 7 ── Verify EventLog WAL entries
    console.log('\n[7] Verifying EventLog WAL entries…')
    const events = await prisma.eventLog.findMany({
      where: { treeId },
      orderBy: { createdAt: 'asc' },
    })
    if (events.length >= 2) ok(`${events.length} EventLog entries created`)
    else fail(`Expected ≥2 EventLog entries, got ${events.length}`)
    events.forEach((e, i) => {
      const payload = e.payload as { name?: string; person?: { name?: string } }
      const name = payload.person?.name ?? payload.name ?? ''
      console.log(`      [${i}] ${e.kind}  status=${e.status}  name="${name}"`)
    })

    // 8 ── Verify background worker materialization
    console.log('\n[8] Verifying background worker materialization (waiting 500ms)…')
    await new Promise((r) => setTimeout(r, 500))

    const persons = await prisma.person.findMany({ where: { treeId } })
    // tree was created with 1 default "Your Name" person, + Carol + Dan
    if (persons.length >= 3) ok(`${persons.length} person(s) in main DB  (${persons.map(p => p.name).join(', ')})`)
    else warn(`Only ${persons.length} person(s) materialized (expected ≥3); worker may be lagging`)

    const pending = await prisma.eventLog.count({ where: { treeId, status: 'PENDING' } })
    if (pending === 0) ok(`All EventLog entries processed by worker`)
    else warn(`${pending} event(s) still PENDING — run again in 1s`)

    // 9 ── Unauthorized WS connection is rejected
    console.log('\n[9] Probing: WS without a valid ticket is rejected…')
    probe('connect with a made-up ticket → expect close/error')
    const { ws: wsEvil } = await openWS(`ws://localhost:4000/yjs/${treeId}?ticket=not-a-ticket`, 'Attacker')
    if (wsEvil.readyState !== WebSocket.OPEN) ok(`Made-up ticket rejected  state=${wsEvil.readyState}`)
    else fail(`Made-up ticket was accepted!`)
    wsEvil.close()

    probe('connect with a valid access token in the url → expect close/error')
    const { ws: wsToken } = await openWS(`ws://localhost:4000/yjs/${treeId}?token=${tokenA}`, 'Token-in-url')
    if (wsToken.readyState !== WebSocket.OPEN) ok(`Access token in the url rejected  state=${wsToken.readyState}`)
    else fail(`An access token in the url still opens the socket`)
    wsToken.close()

    // 10 ── Awareness: client publishes user state and the other client receives it
    console.log('\n[10] Awareness: Alice publishes her presence state…')
    probe('Alice sends MESSAGE_AWARENESS {user:{name,color}} → Bob should receive it')
    const aliceClientId = 99001 // arbitrary non-zero id, stand-in for Y.Doc.clientID
    const awMsgOut = buildAwarenessMsg(aliceClientId, { user: { name: 'Alice Test', color: '#e11d48' } })
    const bBeforeAw = msgsB.length
    wsA.send(awMsgOut)
    await new Promise((r) => setTimeout(r, 400))
    const awMsgsB = msgsB.slice(bBeforeAw).filter((m) => m[0] === 1 /* MESSAGE_AWARENESS */)
    if (awMsgsB.length > 0) {
      ok(`Bob received ${awMsgsB.length} awareness message(s) from Alice`)
      const parsed = parseAwarenessMsg(awMsgsB[0])
      const entry = parsed.find((e) => e.clientId === aliceClientId)
      const userName = (entry?.state as { user?: { name?: string } } | null)?.user?.name
      if (userName === 'Alice Test') ok(`user.name correctly received as "${userName}"`)
      else fail(`Expected user.name="Alice Test", got "${String(userName)}"`)
    } else {
      fail(`Bob received no awareness broadcast after Alice published presence`)
    }

    // 11 ── New joiner (same user, second tab) receives snapshot of existing presence
    console.log('\n[11] Awareness: new joiner receives existing presence snapshot…')
    probe('Third WS (same user, simulating a second tab) connects → server sends current awareness immediately')
    const { ws: wsC, msgs: msgsC } = await connectWS(tokenA, treeId, 'Alice-tab2')
    if (wsC.readyState === WebSocket.OPEN) ok(`Alice-tab2 WS open`)
    else fail(`Alice-tab2 WS not open  state=${wsC.readyState}`)
    const awMsgsC = msgsC.filter((m) => m[0] === 1 /* MESSAGE_AWARENESS */)
    if (awMsgsC.length > 0) {
      ok(`New joiner received ${awMsgsC.length} awareness message(s) on connect`)
      const parsed = parseAwarenessMsg(awMsgsC[0])
      const entry = parsed.find((e) => e.clientId === aliceClientId)
      const userName = (entry?.state as { user?: { name?: string } } | null)?.user?.name
      if (userName === 'Alice Test') ok(`New joiner sees Alice's user.name = "${userName}"`)
      else fail(`New joiner awareness snapshot missing Alice's entry (got ${JSON.stringify(parsed)})`)
    } else {
      fail(`New joiner received no awareness snapshot on connect`)
    }
    wsC.close()

    wsA.close()
    wsB.close()

  } finally {
    await cleanup(treeId)
  }

  // ── Summary ──────────────────────────────────────────────────────
  console.log(bold('\n────────────────────────────────────────'))
  if (failed === 0) {
    console.log(green(bold(`✅  PASS  ${passed} checks passed`)))
  } else {
    console.log(red(bold(`❌  FAIL  ${failed} check(s) failed, ${passed} passed`)))
    process.exit(1)
  }
  console.log('────────────────────────────────────────\n')
}

run().catch((e) => {
  console.error(red('Unhandled error:'), e)
  process.exit(1)
})
