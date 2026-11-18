/**
 * What every section of tests/auth.integration.ts stands on: server instances
 * this script starts itself, the mail they print, accounts this script owns,
 * and the pass/fail tally.
 *
 * Instances are spawned with the node binary, never npx (an npx wrapper
 * outlives the kill and hangs CI), on ports from AUTH_IT_PORT_BASE (default
 * 4020, ten ports from there). Each one reads its settings only from the env
 * given here, never from server/.env on its own, so a setting this harness
 * removes is really gone. By default they run with the console mailer and the
 * purge off.
 *
 * Safety: the database behind this can be real. Phone accounts use made-up
 * numbers in +155599901NN, which no other script and nothing in test-users.json
 * uses; email accounts use auth-it.*@example.test. Cleanup deletes only those,
 * owned trees first because FamilyTree.ownerId is ON DELETE RESTRICT.
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { Prisma, User } from '../../src/generated/prisma/client.js'
import { prisma } from '../../src/prisma.js'
import { generateRefreshToken, signAccessToken } from '../../src/lib/jwt.js'
import { env } from '../../src/env.js'
import { parseConsoleMail, type MailMessage } from './consoleMail.js'

const SERVER_DIR = path.resolve(import.meta.dirname, '../..')
const PORT_BASE = Number(process.env.AUTH_IT_PORT_BASE ?? 4020)
const PORT_COUNT = 10
const BOOT_TIMEOUT_MS = 15_000

/** Unset these to start an instance with no Twilio settings at all. */
export const TWILIO_ENV = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID']

const PHONE_PREFIX = '+155599901'
const EMAIL_PREFIX = 'auth-it.'
const EMAIL_DOMAIN = '@example.test'

/** Every account this script made, in this run or one that died before cleaning up. */
const OWNED: Prisma.UserWhereInput = {
  OR: [
    { phone: { startsWith: PHONE_PREFIX } },
    { AND: [{ email: { startsWith: EMAIL_PREFIX } }, { email: { endsWith: EMAIL_DOMAIN } }] },
  ],
}

// ── ANSI helpers ──────────────────────────────────────────────────
export const green = (s: string) => `\x1b[32m${s}\x1b[0m`
export const red = (s: string) => `\x1b[31m${s}\x1b[0m`
export const bold = (s: string) => `\x1b[1m${s}\x1b[0m`

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface StartOptions {
  /** Set on top of the harness's env. */
  env?: Record<string, string>
  /** Left out of the instance's env entirely. */
  unset?: string[]
}

export interface Instance {
  port: number
  /** `http://localhost:<port>/api` */
  api: string
  /** Everything it has printed so far, stdout and stderr together. */
  log(): string
  /** Every message its console mailer has printed so far. */
  mail(): MailMessage[]
  /** The first line matching `pattern`, waiting for it up to `timeoutMs`; null if it never came. */
  waitFor(pattern: RegExp, timeoutMs?: number): Promise<string | null>
  stop(): Promise<void>
}

export interface PhoneAccount {
  user: User
  /** An access token signed directly, as the tree-delete script does. */
  token: string
  /** A `Cookie` header carrying a refresh token for this account, for POST /auth/refresh. */
  refreshCookie: string
}

export interface CallOptions {
  method?: string
  token?: string
  cookie?: string
  body?: unknown
  /** Sent as they are, after the ones above. */
  headers?: Record<string, string>
}

export interface CallResult {
  status: number
  /** Whatever the server sent, parsed if it was JSON: callers check its shape. */
  body: any
  setCookie: string[]
}

/** A section of the integration script: one file under tests/auth/. */
export interface AuthSection {
  title: string
  run(h: AuthHarness): Promise<void>
}

export type AuthHarness = ReturnType<typeof createAuthHarness>

export function createAuthHarness() {
  const freePorts = Array.from({ length: PORT_COUNT }, (_, i) => PORT_BASE + i)
  /** Every server process still alive, refused boots included, so stopAll leaves none behind. */
  const live = new Map<ChildProcessWithoutNullStreams, Promise<number | null>>()
  let phones = 0
  let addresses = 0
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
  function check(label: string, pass: boolean, detail = '') {
    if (pass) ok(label)
    else fail(label, detail)
  }

  function takePort(): number {
    const port = freePorts.shift()
    if (port === undefined) throw new Error(`all ${PORT_COUNT} ports from ${PORT_BASE} are in use`)
    return port
  }

  function envFor(port: number, opts: StartOptions): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: String(port),
      PURGE_MODE: 'off',
      // The child's dotenv reads nothing, so what is unset here stays unset.
      // This script loaded server/.env itself, and passes it on through process.env.
      DOTENV_CONFIG_PATH: '/dev/null',
      DOTENV_CONFIG_QUIET: 'true',
      ...opts.env,
    }
    // No SMTP_URL, so the console mailer prints what would have been sent.
    for (const name of ['SMTP_URL', ...(opts.unset ?? [])]) delete env[name]
    return env
  }

  function spawnServer(port: number, opts: StartOptions) {
    const child: ChildProcessWithoutNullStreams = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      cwd: SERVER_DIR,
      env: envFor(port, opts),
      stdio: 'pipe',
    })
    let output = ''
    child.stdout.on('data', (d) => { output += d.toString() })
    child.stderr.on('data', (d) => { output += d.toString() })
    const exited = new Promise<number | null>((resolve) => child.once('exit', (code) => resolve(code)))
    live.set(child, exited)
    // The port is free again only once the process that held it is gone.
    void exited.then(() => {
      live.delete(child)
      freePorts.push(port)
    })
    return { child, exited, output: () => output }
  }

  /** Kills the process if it is still running; resolves with its exit code, null if it was killed. */
  async function kill(child: ChildProcessWithoutNullStreams, exited: Promise<number | null>) {
    if (child.exitCode === null && child.signalCode === null) child.kill()
    return exited
  }

  /** True once /api/health answers, false if the process exits or the wait runs out first. */
  async function becameHealthy(port: number, exited: Promise<number | null>): Promise<boolean> {
    let gone = false
    void exited.then(() => { gone = true })
    const deadline = Date.now() + BOOT_TIMEOUT_MS
    while (!gone && Date.now() < deadline) {
      try {
        if ((await fetch(`http://localhost:${port}/api/health`)).ok) return true
      } catch {
        // not up yet
      }
      await sleep(100)
    }
    return false
  }

  /** Starts an instance and waits until it is healthy. Throws, with its output, if it never is. */
  async function start(opts: StartOptions = {}): Promise<Instance> {
    const port = takePort()
    const { child, exited, output } = spawnServer(port, opts)
    const instance: Instance = {
      port,
      api: `http://localhost:${port}/api`,
      log: output,
      mail: () => parseConsoleMail(output()),
      async waitFor(pattern, timeoutMs = 5000) {
        const deadline = Date.now() + timeoutMs
        for (;;) {
          const line = output().split('\n').find((l) => pattern.test(l))
          if (line !== undefined) return line
          if (Date.now() >= deadline) return null
          await sleep(50)
        }
      },
      async stop() {
        await kill(child, exited)
      },
    }
    if (!(await becameHealthy(port, exited))) {
      await instance.stop()
      throw new Error(`instance on :${port} never became healthy\n${output()}`)
    }
    return instance
  }

  /**
   * Starts an instance that ought to refuse to. `refused` is true when it exited
   * with a failure before it ever answered; one that boots is stopped again.
   */
  async function bootRefused(opts: StartOptions = {}): Promise<{ refused: boolean; output: string }> {
    const port = takePort()
    const { child, exited, output } = spawnServer(port, opts)
    if (await becameHealthy(port, exited)) {
      await kill(child, exited)
      return { refused: false, output: output() }
    }
    const code = await kill(child, exited)
    return { refused: code !== null && code !== 0, output: output() }
  }

  async function stopAll() {
    await Promise.all([...live].map(([child, exited]) => kill(child, exited)))
  }

  /**
   * A phone account this script owns: inserted directly with a made-up number
   * that is in no fixture file, never through dev-login, whose test users
   * persist between runs.
   */
  async function phoneAccount(): Promise<PhoneAccount> {
    const n = phones++
    if (n >= 100) throw new Error('out of harness phone numbers')
    const user = await prisma.user.create({
      data: { phone: `${PHONE_PREFIX}${String(n).padStart(2, '0')}`, name: `Auth IT ${n}` },
    })
    const refresh = generateRefreshToken()
    await prisma.refreshToken.create({
      data: { userId: user.id, sessionId: randomUUID(), tokenHash: refresh.hash, expiresAt: new Date(Date.now() + env.sessionLifetimeMs) },
    })
    return { user, token: signAccessToken({ sub: user.id }), refreshCookie: `rt=${refresh.raw}` }
  }

  /** A fresh address this script owns, for signing up through the API. */
  function emailAddress(label: string): string {
    return `${EMAIL_PREFIX}${label.toLowerCase()}.${addresses++}${EMAIL_DOMAIN}`
  }

  /** Deletes every account this script made, and every tree they own. */
  async function cleanup() {
    await prisma.familyTree.deleteMany({ where: { owner: OWNED } })
    await prisma.user.deleteMany({ where: OWNED })
  }

  async function call(base: string, route: string, opts: CallOptions = {}): Promise<CallResult> {
    const res = await fetch(`${base}${route}`, {
      method: opts.method ?? 'GET',
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.cookie ? { Cookie: opts.cookie } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    const text = await res.text()
    let body: unknown = text
    try { body = JSON.parse(text) } catch { /* not JSON: keep the text */ }
    return { status: res.status, body, setCookie: res.headers.getSetCookie() }
  }

  return {
    ok,
    fail,
    check,
    start,
    bootRefused,
    stopAll,
    phoneAccount,
    emailAddress,
    cleanup,
    call,
    results: () => ({ passed, failed }),
  }
}

/** The claims in a JWT, read without checking its signature. */
export function claimsOf(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
}
