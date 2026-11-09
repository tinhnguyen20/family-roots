/**
 * Sign-in methods are interchangeable, and each can be switched off.
 *
 *   1. A session's access token carries no phone claim, and its `user` has the
 *      wire shape; a token from before, with a phone claim, still works
 *   2. GET /methods reports phone, email and both
 *   3. With email only and no Twilio settings at all, the server boots and the
 *      phone routes answer 404; with phone on they are open
 *   4. Dev-login ignores the setting
 *   5. At startup each method that is off logs how many accounts it locks out,
 *      as a count and nothing else
 *   6. An empty AUTH_METHODS, or phone on without Twilio settings, refuses to start
 */

import { isDeepStrictEqual } from 'node:util'
import jwt from 'jsonwebtoken'
import { claimsOf, TWILIO_ENV, type AuthSection } from '../support/authHarness.js'

const section: AuthSection = {
  title: 'Sign-in methods',
  async run(h) {
    // Booting is the slow part, so every instance starts at once.
    const [phoneOnly, emailOnly, both, emptyList, phoneNoTwilio] = await Promise.all([
      h.start({ unset: ['AUTH_METHODS'] }),
      h.start({ env: { AUTH_METHODS: 'email' }, unset: TWILIO_ENV }),
      h.start({ env: { AUTH_METHODS: 'phone,email' } }),
      h.bootRefused({ env: { AUTH_METHODS: '' } }),
      h.bootRefused({ env: { AUTH_METHODS: 'phone' }, unset: TWILIO_ENV }),
    ])

    // ── 1. One session, whatever the method ──
    const acct = await h.phoneAccount()
    const session = await h.call(phoneOnly.api, '/auth/refresh', { method: 'POST', cookie: acct.refreshCookie })
    h.check('a refresh signs in', session.status === 200, `got ${session.status}`)
    const claims = claimsOf(session.body.accessToken)
    h.check('the access token carries no phone claim', !('phone' in claims), `claims: ${Object.keys(claims).join(', ')}`)
    const wanted = {
      id: acct.user.id,
      name: acct.user.name,
      phone: acct.user.phone,
      email: null,
      emailConfirmed: false,
      confirmBy: null,
    }
    h.check('the session’s user has the wire shape', isDeepStrictEqual(session.body.user, wanted), JSON.stringify(session.body.user))

    const me = await h.call(phoneOnly.api, '/auth/me', { token: session.body.accessToken })
    h.check('GET /me answers the same user', isDeepStrictEqual(me.body.user, wanted), JSON.stringify(me.body))

    const issuedBefore = jwt.sign({ sub: acct.user.id, phone: acct.user.phone }, process.env.JWT_ACCESS_SECRET!, { expiresIn: 60 })
    const old = await h.call(phoneOnly.api, '/auth/me', { token: issuedBefore })
    h.check('a token issued with a phone claim still works', old.status === 200, `got ${old.status}`)

    // ── 2. What the sign-in screen is told ──
    for (const [label, instance, methods] of [
      ['unset (phone)', phoneOnly, { phone: true, email: false }],
      ['email', emailOnly, { phone: false, email: true }],
      ['phone,email', both, { phone: true, email: true }],
    ] as const) {
      const { status, body } = await h.call(instance.api, '/auth/methods')
      h.check(`/methods with ${label}: ${JSON.stringify(methods)}`, status === 200 && isDeepStrictEqual(body, methods), `got ${status} ${JSON.stringify(body)}`)
    }

    // ── 3. A method that is off is shut ──
    h.check('email only, with no Twilio settings at all, boots', true)
    for (const route of ['/auth/otp/start', '/auth/otp/check']) {
      const { status } = await h.call(emailOnly.api, route, { method: 'POST', body: {} })
      h.check(`email only: ${route} answers 404`, status === 404, `got ${status}`)
    }
    // An empty body, so a route that is open fails its parse and never reaches Twilio.
    const open = await h.call(phoneOnly.api, '/auth/otp/start', { method: 'POST', body: {} })
    h.check('phone on: /auth/otp/start is open (400 for an empty body)', open.status === 400, `got ${open.status}`)

    // ── 4. Dev-login ignores the setting ──
    // A key no fixture has: the route's own 404 proves it ran, and nobody is signed in.
    const dev = await h.call(emailOnly.api, '/auth/dev-login', { method: 'POST', body: { key: 'auth-it-nobody' } })
    h.check('email only: dev-login still runs', dev.status === 404 && /No test user/.test(dev.body.error), `got ${dev.status} ${JSON.stringify(dev.body)}`)

    // ── 5. Who switching a method off locks out ──
    const offLine = (method: string) => new RegExp(`^\\[auth\\] ${method} sign-in is off: \\d+ accounts? can sign in only by ${method}$`)
    const phoneOff = await emailOnly.waitFor(/\[auth\] phone sign-in is off/)
    h.check('email only logs a count of phone-only accounts, and nothing else', phoneOff !== null && offLine('phone').test(phoneOff), `got ${phoneOff}`)
    const emailOff = await phoneOnly.waitFor(/\[auth\] email sign-in is off/)
    h.check('phone only logs a count of email-only accounts', emailOff !== null && offLine('email').test(emailOff), `got ${emailOff}`)
    h.check('both on logs neither', !/sign-in is off/.test(both.log()))

    // ── 6. Settings that refuse to start ──
    h.check('an empty AUTH_METHODS refuses to start', emptyList.refused && /AUTH_METHODS/.test(emptyList.output), emptyList.output.slice(-400))
    h.check(
      'phone on without Twilio settings refuses to start',
      phoneNoTwilio.refused && /TWILIO_ACCOUNT_SID/.test(phoneNoTwilio.output),
      phoneNoTwilio.output.slice(-400),
    )
  },
}

export default section
