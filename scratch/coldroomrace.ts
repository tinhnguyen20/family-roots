/**
 * Room and connection hardening probe.
 *
 * Three things the in-process tests cannot reach, checked against real sockets:
 *
 *   A  25 sockets onto one cold tree in the same tick → ONE hydration. Before the
 *      registry, each socket that lost the get-then-await-then-set race built its
 *      own room; the losers then served a doc nothing published into.
 *   B  A non-member's socket is closed 4003, and an HttpError is still told apart
 *      from a server fault after the setup path was wrapped.
 *   C  An instance whose Postgres is unreachable closes the joining socket 1011
 *      and STAYS UP. That rejection used to be unhandled, and Node turns an
 *      unhandled rejection into a process exit — one failed join dropped every
 *      other collaborator on the instance.
 *   D  A half-open socket — handshake completed, then silence — is pinged and
 *      terminated. Nothing used to reap these, so each one pinned its room.
 *   E  A frame over maxPayload is refused rather than buffered.
 *
 * Boots its own instances on spare ports with stdout captured, so it neither reads
 * the dev server's terminal nor disturbs it. Creates its own tree through the API
 * and deletes it again — it never opens one that was already there.
 *
 * Usage:  npx tsx scratch/coldroomrace.ts     (from the repo root)
 */

import { spawn, type ChildProcess } from 'node:child_process'
import net from 'node:net'
import { randomBytes } from 'node:crypto'
import path from 'node:path'

const SOCKETS = 25
const SERVER_DIR = path.resolve(import.meta.dirname, '../server')

const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const authed = (token: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` })

let failures = 0
const ok = (msg: string) => console.log(green('✓'), msg)
const bad = (msg: string) => {
  failures++
  console.log(red('✗'), msg)
}

interface Instance {
  port: number
  api: string
  child: ChildProcess
  log: () => string
}

function boot(port: number, env: Record<string, string> = {}): Instance {
  const chunks: string[] = []
  const child = spawn('npx', ['tsx', 'src/index.ts'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(port), ...env },
  })
  child.stdout?.on('data', (b: Buffer) => chunks.push(b.toString()))
  child.stderr?.on('data', (b: Buffer) => chunks.push(b.toString()))
  return { port, api: `http://localhost:${port}/api`, child, log: () => chunks.join('') }
}

async function waitForHealth(inst: Instance, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${inst.api}/health`)).ok) return true
    } catch {
      /* not up yet */
    }
    await wait(200)
  }
  return false
}

async function devLogin(inst: Instance, key: string): Promise<string> {
  const res = await fetch(`${inst.api}/auth/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  })
  return ((await res.json()) as { accessToken: string }).accessToken
}

/** Resolves with the close code, or 'open' if the socket is still up after the wait. */
function closeCode(url: string, settleMs: number): Promise<number | 'open'> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url)
    const timer = setTimeout(() => {
      const still = ws.readyState === WebSocket.OPEN
      ws.close()
      resolve(still ? 'open' : -1)
    }, settleMs)
    ws.addEventListener('close', (ev) => {
      clearTimeout(timer)
      resolve((ev as CloseEvent).code)
    })
  })
}


/**
 * A socket that completes the WebSocket handshake by hand and then says nothing
 * at all — not even a pong. `ws` and the browser's WebSocket both answer pings
 * for you, so a half-open peer cannot be simulated with either.
 * Resolves with how the connection ended.
 */
function silentPeer(port: number, treeId: string, token: string, waitMs: number): Promise<'closed-by-server' | 'still-open'> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, 'localhost', () => {
      socket.write(
        `GET /yjs/${treeId}?token=${token} HTTP/1.1\r\n` +
          `Host: localhost:${port}\r\n` +
          'Upgrade: websocket\r\n' +
          'Connection: Upgrade\r\n' +
          `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n` +
          'Sec-WebSocket-Version: 13\r\n\r\n',
      )
    })
    let upgraded = false
    socket.on('data', (chunk: Buffer) => {
      if (!upgraded && chunk.toString('latin1').startsWith('HTTP/1.1 101')) upgraded = true
      // Everything after the handshake — ping frames included — is ignored.
    })
    socket.on('error', reject)
    const timer = setTimeout(() => {
      const open = !socket.destroyed
      socket.destroy()
      resolve(open ? 'still-open' : 'closed-by-server')
    }, waitMs)
    socket.on('close', () => {
      if (!upgraded) return reject(new Error('the handshake never completed'))
      clearTimeout(timer)
      resolve('closed-by-server')
    })
  })
}

async function main() {
  const good = boot(4102)
  // A live Redis, a Postgres that is not there: hydration rejects.
  const broken = boot(4103, { DATABASE_URL: 'postgresql://family_roots:family_roots@127.0.0.1:5999/family_roots' })
  // Same code, limits wound down so a heartbeat and a payload cap can be seen
  // inside a probe run rather than over the default half-minute.
  const strict = boot(4104, {
    CLIENT_PING_INTERVAL_MS: '400',
    CLIENT_MAX_MISSED_PONGS: '1',
    WS_MAX_PAYLOAD_BYTES: '1024',
  })

  let treeId = ''
  let token = ''
  try {
    if (!(await waitForHealth(good, 40_000))) throw new Error('probe instance never came up on :4102')
    ok('probe instance healthy on :4102')

    token = await devLogin(good, 'primary')
    const created = await fetch(`${good.api}/trees`, {
      method: 'POST',
      headers: authed(token),
      body: JSON.stringify({ name: `Room hardening probe ${Date.now()}` }),
    })
    treeId = ((await created.json()) as { id: string }).id
    ok(`own tree created  id=${treeId}`)

    // ── A ── the cold-room race
    await wait(800)
    const loadsBefore = good.log().split('[yjs] room loaded').length - 1
    const url = `ws://localhost:${good.port}/yjs/${treeId}?token=${token}`

    const herd = Array.from({ length: SOCKETS }, () => new WebSocket(url))
    await Promise.all(
      herd.map(
        (ws, i) =>
          new Promise<void>((resolve, reject) => {
            ws.addEventListener('open', () => resolve())
            ws.addEventListener('error', () => reject(new Error(`socket ${i} failed to open`)))
          }),
      ),
    )
    await wait(1500)

    const hydrations = good.log().split('[yjs] room loaded').length - 1 - loadsBefore
    if (hydrations === 1) ok(`A · ${SOCKETS} simultaneous joins → ${hydrations} hydration`)
    else bad(`A · ${SOCKETS} simultaneous joins → ${hydrations} hydrations (expected 1)`)

    const dropped = herd.filter((ws) => ws.readyState !== WebSocket.OPEN).length
    if (dropped === 0) ok(`A · all ${SOCKETS} sockets served off the one room`)
    else bad(`A · ${dropped} socket(s) dropped`)

    for (const ws of herd) ws.close()
    await wait(5000)
    const reopened = await closeCode(url, 1200)
    const afterReopen = good.log().split('[yjs] room loaded').length - 1 - loadsBefore
    if (reopened === 'open' && afterReopen === 2) ok('A · room evicted, then rehydrated once on reopen')
    else bad(`A · expected reopen to hydrate a 2nd time, saw ${afterReopen} (socket ${reopened})`)

    // ── B ── a non-member is refused, and still told apart from a fault
    const strangerToken = await devLogin(good, 'collaborator')
    const strangerCode = await closeCode(`ws://localhost:${good.port}/yjs/${treeId}?token=${strangerToken}`, 4000)
    if (strangerCode === 4003) ok('B · non-member closed 4003 Forbidden')
    else bad(`B · non-member got ${strangerCode}, expected 4003`)

    // ── C ── a dead Postgres closes the socket, not the process
    if (!(await waitForHealth(broken, 40_000))) throw new Error('broken instance never came up on :4103')
    const faultCode = await closeCode(`ws://localhost:${broken.port}/yjs/${treeId}?token=${token}`, 15_000)
    if (faultCode === 1011) ok('C · unreachable Postgres closed the socket 1011')
    else bad(`C · expected 1011 from the broken instance, got ${faultCode}`)

    const stillAlive = await fetch(`${broken.api}/health`).then((r) => r.ok).catch(() => false)
    if (stillAlive) ok('C · broken instance still serving — the rejection did not kill it')
    else bad('C · broken instance died on a failed join')

    // ── D ── a socket that never answers a ping is reaped
    if (!(await waitForHealth(strict, 40_000))) throw new Error('strict instance never came up on :4104')
    const silent = await silentPeer(strict.port, treeId, token, 6000)
    if (silent === 'closed-by-server') ok('D · half-open socket pinged, then terminated')
    else bad('D · half-open socket was left connected indefinitely')

    // ── E ── an oversized frame is refused
    const fat = await new Promise<number | 'open'>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${strict.port}/yjs/${treeId}?token=${token}`)
      const timer = setTimeout(() => {
        const still = ws.readyState === WebSocket.OPEN
        ws.close()
        resolve(still ? 'open' : -1)
      }, 4000)
      ws.addEventListener('open', () => ws.send(new Uint8Array(4096)))
      ws.addEventListener('close', (ev) => {
        clearTimeout(timer)
        resolve((ev as CloseEvent).code)
      })
    })
    if (fat === 1009) ok('E · frame over maxPayload closed 1009 Message Too Big')
    else bad(`E · oversized frame got ${fat}, expected 1009`)
  } finally {
    // Only the tree this probe made.
    if (treeId && token) {
      await fetch(`${good.api}/trees/${treeId}`, { method: 'DELETE', headers: authed(token) }).catch(() => {})
    }
    await wait(300)
    good.child.kill('SIGKILL')
    broken.child.kill('SIGKILL')
    strict.child.kill('SIGKILL')
  }

  console.log(failures === 0 ? green('\n✅ PASS') : red(`\n❌ ${failures} failure(s)`))
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(red('probe error:'), err)
  process.exit(1)
})
