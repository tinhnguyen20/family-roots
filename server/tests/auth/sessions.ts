/**
 * Sessions: 72 hours from sign-in, renewal that never extends them, tabs that
 * race without signing each other out, reuse that revokes the session, and the
 * purge cycle's pruning.
 *
 *   1. Dev-login sets a cookie expiring 72 hours out, and `expiresAt` matches it
 *   2. Renewal rotates the token and keeps the same end, in the cookie and the body
 *   3. A session past its end gets a 401 and the cookie is cleared
 *   4. Renewed in its last hour, the access token expires at the session end
 *   5. Two renewals at once with one cookie: exactly one succeeds, and the other's
 *      401 does not clear the cookie
 *   6. An old token presented within the grace window gets a 401, keeps the
 *      cookie, and the successor still renews
 *   7. An old token presented after the grace window revokes the whole session:
 *      the successor is refused too, and the log names the session by id
 *   8. Logout revokes the session and clears the cookie
 *   9. Pruning deletes the tokens of sessions that have ended and keeps a revoked
 *      token whose session goes on
 *
 * Safety: every refresh token here belongs to an account this script made,
 * except the one dev-login issues in 1, which is revoked and deleted by its own
 * hash at the end; that fixture user's other sessions are never touched. Only
 * this script's own rows have their dates moved. Pruning runs with its clock in
 * 2000, after this script moved its own rows' dates before then: every real row
 * is live as of 2000, so nothing else can be reached.
 */

import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/prisma.js'
import { generateRefreshToken, hashRefreshToken } from '../../src/lib/jwt.js'
import { prismaPurgeStore } from '../../src/workers/prismaPurgeStore.js'
import { claimsOf, type AuthHarness, type AuthSection, type CallResult, type Instance } from '../support/authHarness.js'

const HOUR = 60 * 60 * 1000
const LIFETIME = 72 * HOUR

/** The `rt=` entry among a response's Set-Cookie headers, if it set one. */
function refreshCookieOf(res: CallResult): { value: string; expires: Date | null } | null {
  const line = res.setCookie.find((c) => c.startsWith('rt='))
  if (!line) return null
  const value = line.slice(3, line.indexOf(';') === -1 ? undefined : line.indexOf(';'))
  const expires = /Expires=([^;]+)/i.exec(line)?.[1]
  return { value, expires: expires ? new Date(expires) : null }
}

/** Whether the response tells the browser to drop the refresh cookie. */
function clears(res: CallResult): boolean {
  const cookie = refreshCookieOf(res)
  return cookie !== null && cookie.value === '' && (cookie.expires?.getTime() ?? 0) < Date.now()
}

/** Within a second, which is all a cookie's Expires carries. */
const sameSecond = (a: Date | null | undefined, b: Date | null | undefined) =>
  !!a && !!b && Math.abs(a.getTime() - b.getTime()) < 1000

const rawOf = (cookie: string) => cookie.replace(/^rt=/, '')

const section: AuthSection = {
  title: 'Sessions',
  async run(h: AuthHarness) {
    const api: Instance = await h.start()
    const refresh = (cookie: string) => h.call(api.api, '/auth/refresh', { method: 'POST', cookie })
    /** Renews `cookie` once and hands back the successor's cookie header. */
    const rotate = async (cookie: string) => {
      const res = await refresh(cookie)
      const next = refreshCookieOf(res)
      if (res.status !== 200 || !next) throw new Error(`renewal failed: ${res.status} ${JSON.stringify(res.body)}`)
      return `rt=${next.value}`
    }
    let devLoginRaw: string | null = null

    try {
      // ── 1. Sign-in starts 72 hours ──
      const before = Date.now()
      const dev = await h.call(api.api, '/auth/dev-login', { method: 'POST', body: {} })
      const devCookie = refreshCookieOf(dev)
      devLoginRaw = devCookie?.value || null
      if (dev.status !== 200 || !devCookie) {
        h.fail('dev-login signs in', `got ${dev.status} ${JSON.stringify(dev.body)}`)
      } else {
        const expiresAt = new Date(dev.body.expiresAt)
        const off = expiresAt.getTime() - (before + LIFETIME)
        h.check('sign-in: expiresAt is 72 hours out', off >= 0 && off < 10_000, `expiresAt ${dev.body.expiresAt}`)
        h.check('sign-in: the cookie expires at expiresAt', sameSecond(devCookie.expires, expiresAt), `cookie ${devCookie.expires?.toISOString()}`)
      }

      // ── 2. Renewal keeps the end ──
      {
        const acct = await h.phoneAccount()
        const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(rawOf(acct.refreshCookie)) } })
        const res = await refresh(acct.refreshCookie)
        const next = refreshCookieOf(res)
        h.check('renewal succeeds', res.status === 200, `got ${res.status}`)
        h.check('renewal rotates the token', !!next && next.value !== rawOf(acct.refreshCookie))
        h.check('renewal: expiresAt is the session’s original end', sameSecond(new Date(res.body.expiresAt), row.expiresAt), `${res.body.expiresAt} vs ${row.expiresAt.toISOString()}`)
        h.check('renewal: the cookie keeps the original end', sameSecond(next?.expires, row.expiresAt), `cookie ${next?.expires?.toISOString()}`)
      }

      // ── 3. Past its end ──
      {
        const acct = await h.phoneAccount()
        await prisma.refreshToken.update({
          where: { tokenHash: hashRefreshToken(rawOf(acct.refreshCookie)) },
          data: { expiresAt: new Date(Date.now() - 1000) },
        })
        const res = await refresh(acct.refreshCookie)
        h.check('an ended session gets a 401', res.status === 401, `got ${res.status}`)
        h.check('an ended session’s cookie is cleared', clears(res), res.setCookie.join(' | '))
      }

      // ── 4. The last hour caps the access token ──
      {
        const acct = await h.phoneAccount()
        const end = new Date(Date.now() + 20 * 60 * 1000)
        await prisma.refreshToken.update({ where: { tokenHash: hashRefreshToken(rawOf(acct.refreshCookie)) }, data: { expiresAt: end } })
        const res = await refresh(acct.refreshCookie)
        const exp = res.status === 200 ? (claimsOf(res.body.accessToken).exp as number) : NaN
        h.check('in the last hour, the access token expires at the session end', Math.abs(exp * 1000 - end.getTime()) < 2000, `exp ${exp}, end ${end.toISOString()}`)
      }

      // ── 5. Two renewals at once ──
      {
        const acct = await h.phoneAccount()
        const both = await Promise.all([refresh(acct.refreshCookie), refresh(acct.refreshCookie)])
        const statuses = both.map((r) => r.status).sort()
        h.check('two renewals at once: exactly one succeeds', statuses[0] === 200 && statuses[1] === 401, `got ${statuses.join(', ')}`)
        const loser = both.find((r) => r.status === 401)
        h.check('two renewals at once: the loser leaves the cookie alone', !!loser && refreshCookieOf(loser) === null, loser?.setCookie.join(' | '))
      }

      // ── 6. Inside the grace window ──
      {
        const acct = await h.phoneAccount()
        const successor = await rotate(acct.refreshCookie)
        const stale = await refresh(acct.refreshCookie)
        h.check('a token just rotated gets a 401', stale.status === 401, `got ${stale.status}`)
        h.check('a token just rotated leaves the cookie alone', refreshCookieOf(stale) === null, stale.setCookie.join(' | '))
        const res = await refresh(successor)
        h.check('the successor still renews', res.status === 200, `got ${res.status}`)
      }

      // ── 7. Reuse ──
      {
        const acct = await h.phoneAccount()
        const successor = await rotate(acct.refreshCookie)
        const old = await prisma.refreshToken.update({
          where: { tokenHash: hashRefreshToken(rawOf(acct.refreshCookie)) },
          data: { revokedAt: new Date(Date.now() - 60_000) },
        })
        const replay = await refresh(acct.refreshCookie)
        h.check('a replayed token gets a 401', replay.status === 401, `got ${replay.status}`)
        h.check('a replayed token’s cookie is cleared', clears(replay), replay.setCookie.join(' | '))
        const after = await refresh(successor)
        h.check('after a replay, the successor is refused too', after.status === 401, `got ${after.status}`)
        const live = await prisma.refreshToken.count({ where: { sessionId: old.sessionId, revokedAt: null } })
        h.check('after a replay, nothing in the session is live', live === 0, `${live} live`)
        const line = await api.waitFor(/\[auth\] refresh token reused/)
        h.check(
          'the replay is logged by session and account id',
          line?.includes(old.sessionId) === true && line.includes(acct.user.id) && !line.includes(acct.user.phone!),
          line ?? 'no line',
        )
      }

      // ── 8. Logout ──
      {
        const acct = await h.phoneAccount()
        const current = await rotate(acct.refreshCookie)
        const out = await h.call(api.api, '/auth/logout', { method: 'POST', cookie: current })
        h.check('logout clears the cookie', out.status === 200 && clears(out), `${out.status} ${out.setCookie.join(' | ')}`)
        const res = await refresh(current)
        h.check('after logout, the token is refused', res.status === 401, `got ${res.status}`)
      }

      // ── 9. Pruning ──
      {
        const acct = await h.phoneAccount()
        const at = (iso: string) => new Date(iso)
        const row = (sessionId: string, expiresAt: Date, revokedAt: Date | null) => ({
          userId: acct.user.id,
          sessionId,
          tokenHash: generateRefreshToken().hash,
          expiresAt,
          revokedAt,
        })
        const [ended, goesOn, loggedOut] = [randomUUID(), randomUUID(), randomUUID()]
        const rows = [
          row(ended, at('1999-12-31T00:00:00Z'), at('1999-12-30T00:00:00Z')),
          row(ended, at('1999-12-31T00:00:00Z'), null),
          row(goesOn, at('2000-01-02T00:00:00Z'), at('1999-12-31T12:00:00Z')),
          row(goesOn, at('2000-01-02T00:00:00Z'), null),
          row(loggedOut, at('2000-01-02T00:00:00Z'), at('1999-12-31T12:00:00Z')),
          row(loggedOut, at('2000-01-02T00:00:00Z'), at('1999-12-31T13:00:00Z')),
        ]
        await prisma.refreshToken.createMany({ data: rows })

        const pruned = await prismaPurgeStore.pruneSessions(at('2000-01-01T00:01:00Z'))
        const left = await prisma.refreshToken.findMany({ where: { sessionId: { in: [ended, goesOn, loggedOut] } } })
        const leftIn = (id: string) => left.filter((r) => r.sessionId === id).length
        h.check('pruning deletes an expired session’s tokens', leftIn(ended) === 0, `${leftIn(ended)} left`)
        h.check('pruning deletes a signed-out session’s tokens', leftIn(loggedOut) === 0, `${leftIn(loggedOut)} left`)
        h.check('pruning keeps a revoked token while its session goes on', leftIn(goesOn) === 2, `${leftIn(goesOn)} left`)
        h.check('pruning deletes nothing else', pruned === 4, `deleted ${pruned}`)
      }
    } finally {
      if (devLoginRaw) {
        // Only the row this section's own sign-in made: the fixture user may be
        // signed in elsewhere, in a browser, right now.
        await prisma.refreshToken.deleteMany({ where: { tokenHash: hashRefreshToken(devLoginRaw) } })
      }
      await api.stop()
    }
  },
}

export default section
