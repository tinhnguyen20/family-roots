/**
 * Password reset and change.
 *
 *   1. Forgot-password answers identically for a known address, an unknown one
 *      and a phone account's number, and mails only the known address
 *   2. One reset email a minute per address, and five asks per 15 minutes from
 *      one place
 *   3. A reset link works once: it signs in, confirms an unconfirmed address,
 *      signs every other session out and sends the password-changed email. A
 *      password that breaks a rule is refused by name and spends nothing; a
 *      link that cannot be used gets the one bad-link message
 *   4. A reset clears the pause that ten wrong passwords put on an account
 *   5. Changing the password keeps the session it was made from and signs out
 *      the others (all of them when no refresh cookie comes with it). A wrong
 *      current password answers 403 and counts towards the pause; an account
 *      with no password cannot change one
 *   6. With email off, all three routes answer 404
 *   7. No password, hash or token is printed outside the console mailer's
 *      messages
 */

import { isDeepStrictEqual } from 'node:util'
import { prisma } from '../../src/prisma.js'
import { TWILIO_ENV, type AuthSection, type CallResult, type Instance } from '../support/authHarness.js'
import { outsideMail } from '../support/consoleMail.js'

// The copy, as docs/specs/email-password-sign-in/README.md fixes it.
const WRONG = 'incorrect email or password'
const PAUSED = 'too many wrong passwords. wait 15 minutes or reset your password'
const BAD_LINK = 'this link has expired or was already used'
const CHANGED = 'your password was changed'
const INCORRECT = 'current password is incorrect'
const RESET_LINK = new RegExp(`^${process.env.CLIENT_ORIGIN}/#reset=([A-Za-z0-9_-]+)$`, 'm')
const CONFIRM_LINK = new RegExp(`^${process.env.CLIENT_ORIGIN}/#confirm=([A-Za-z0-9_-]+)$`, 'm')

/** The parts of a reply someone could compare between two addresses. */
const reply = (r: CallResult) => ({ status: r.status, body: r.body, setCookie: r.setCookie })

/** A `Cookie` header carrying the refresh token a reply set, for POST /auth/refresh. */
const refreshCookie = (r: CallResult) => `rt=${r.setCookie.map((c) => /^rt=([^;]*)/.exec(c)?.[1]).find(Boolean) ?? ''}`

/**
 * The newest message with `subject` to `to`, waiting for one to come (mail goes
 * out after the response); null if none did.
 */
async function mailTo(instance: Instance, to: string, subject: string): Promise<{ text: string } | null> {
  const deadline = Date.now() + 5000
  for (;;) {
    const mail = instance.mail().filter((m) => m.to === to && m.subject === subject)
    if (mail.length > 0) return mail[mail.length - 1]
    if (Date.now() >= deadline) return null
    await new Promise((r) => setTimeout(r, 50))
  }
}

/** The token in the newest reset email to `to`; null if none came. */
async function resetTokenFor(instance: Instance, to: string): Promise<string | null> {
  const mail = await mailTo(instance, to, 'reset your password')
  return (mail && RESET_LINK.exec(mail.text)?.[1]) ?? null
}

const section: AuthSection = {
  title: 'Password reset and change',
  async run(h) {
    const instances: Instance[] = []
    try {
      // The per-IP limits are per instance, so the pause gets one of its own.
      // Booting is the slow part, so every instance starts at once.
      const [a, p, emailOff] = await Promise.all([
        h.start({ env: { AUTH_METHODS: 'phone,email' } }),
        h.start({ env: { AUTH_METHODS: 'email' }, unset: TWILIO_ENV }),
        h.start({ unset: ['AUTH_METHODS'] }),
      ])
      instances.push(a, p, emailOff)
      /** Every password and token this section sends or is sent, for 7. */
      const secrets: string[] = []
      const call: typeof h.call = async (base, route, opts = {}) => {
        const body = (opts.body ?? {}) as Record<string, unknown>
        for (const value of [body.password, body.currentPassword, body.newPassword, body.token, opts.token]) {
          if (typeof value === 'string') secrets.push(value)
        }
        const res = await h.call(base, route, opts)
        if (typeof res.body?.accessToken === 'string') secrets.push(res.body.accessToken)
        for (const cookie of res.setCookie) secrets.push(/^rt=([^;]*)/.exec(cookie)?.[1] ?? '')
        return res
      }
      const forgot = (instance: Instance, email: string) =>
        call(instance.api, '/auth/password/forgot', { method: 'POST', body: { email } })
      const reset = (instance: Instance, token: string, password: string) =>
        call(instance.api, '/auth/password/reset', { method: 'POST', body: { token, password } })
      const signIn = (instance: Instance, email: string, password: string) =>
        call(instance.api, '/auth/email/login', { method: 'POST', body: { email, password } })
      const refresh = (instance: Instance, cookie: string) => call(instance.api, '/auth/refresh', { method: 'POST', cookie })

      // ── 1. Forgot-password says nothing about who has an account ──
      const ada = h.emailAddress('ada')
      const adaPassword = 'ada has a long password'
      const adaSignup = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: ada, password: adaPassword } })
      h.check('sign-up answers a session', adaSignup.status === 200, `got ${adaSignup.status} ${JSON.stringify(adaSignup.body)}`)
      const nobody = h.emailAddress('nobody')
      const phoneOnly = await h.phoneAccount()
      // Unknown and phone first, so by the time the known address's email has
      // arrived, theirs would have too.
      const forNobody = await forgot(a, nobody)
      const forPhone = await forgot(a, phoneOnly.user.phone!)
      const forAda = await forgot(a, ` ${ada.toUpperCase()}`)
      h.check('forgot-password answers 200 for a known address', forAda.status === 200, `got ${forAda.status} ${JSON.stringify(forAda.body)}`)
      h.check(
        'an unknown address and a phone account get the identical reply',
        isDeepStrictEqual(reply(forNobody), reply(forAda)) && isDeepStrictEqual(reply(forPhone), reply(forAda)),
        JSON.stringify([reply(forAda), reply(forNobody), reply(forPhone)]),
      )
      const adaReset = await resetTokenFor(a, ada)
      h.check('the known address is sent a reset link', adaReset !== null, JSON.stringify(a.mail()))
      const resetMail = a.mail().filter((m) => m.subject === 'reset your password')
      h.check('no one else is sent anything', resetMail.length === 1, JSON.stringify(resetMail.map((m) => m.to)))

      // ── 2. One a minute per address, five per 15 minutes from one place ──
      const bob = h.emailAddress('bob')
      const bobSignup = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: bob, password: 'bob has a long password' } })
      const adaAgain = await forgot(a, ada)
      h.check('asking again within the minute gets the same reply', isDeepStrictEqual(reply(adaAgain), reply(forAda)), JSON.stringify(reply(adaAgain)))
      // Bob's email is the barrier: the cooldown is checked before anything is
      // looked up, so by the time his has gone out a second one to Ada would have.
      const forBob = await forgot(a, bob)
      const bobReset = await resetTokenFor(a, bob)
      h.check('another address is sent its link meanwhile', forBob.status === 200 && bobReset !== null)
      const adaResets = a.mail().filter((m) => m.to === ada && m.subject === 'reset your password')
      h.check('but the address asked again within the minute is not sent another', adaResets.length === 1, `${adaResets.length} sent`)
      const sixth = await forgot(a, h.emailAddress('sixth'))
      h.check('the sixth ask from one place in 15 minutes answers 429', sixth.status === 429, `got ${sixth.status} ${JSON.stringify(sixth.body)}`)

      // ── 3. A reset link ──
      const asEmail = await reset(a, adaReset ?? '', ada)
      h.check(
        "a new password that is the account's address is refused by name",
        asEmail.status === 400 && asEmail.body.error === 'a password cannot be your email address',
        `got ${asEmail.status} ${JSON.stringify(asEmail.body)}`,
      )
      const tooShort = await reset(a, adaReset ?? '', 'too short')
      h.check('so is one that is too short', tooShort.status === 400 && tooShort.body.error === 'use at least 12 characters', `got ${tooShort.status} ${JSON.stringify(tooShort.body)}`)
      const adaNewPassword = 'ada chose a new password'
      const done = await reset(a, adaReset ?? '', adaNewPassword)
      h.check(
        'the link still works after those, and signs in to the account',
        done.status === 200 && typeof done.body.accessToken === 'string' && done.body.user?.id === adaSignup.body.user?.id &&
          done.setCookie.some((c) => c.startsWith('rt=')),
        `got ${done.status} ${JSON.stringify(done.body)}`,
      )
      h.check(
        'the reset confirms the unconfirmed address',
        done.body.user?.emailConfirmed === true && done.body.user?.confirmBy === null,
        JSON.stringify(done.body.user),
      )
      const twice = await reset(a, adaReset ?? '', 'yet another new password')
      h.check('a second use gets the bad-link message', twice.status === 400 && twice.body.error === BAD_LINK, `got ${twice.status} ${JSON.stringify(twice.body)}`)
      const oldSession = await refresh(a, refreshCookie(adaSignup))
      h.check('the session from before the reset is signed out', oldSession.status === 401, `got ${oldSession.status} ${JSON.stringify(oldSession.body)}`)
      const newSession = await refresh(a, refreshCookie(done))
      h.check('the session the reset made refreshes', newSession.status === 200, `got ${newSession.status} ${JSON.stringify(newSession.body)}`)
      h.check('the password-changed email goes out', (await mailTo(a, ada, CHANGED)) !== null, JSON.stringify(a.mail().map((m) => [m.to, m.subject])))
      const withNew = await signIn(a, ada, adaNewPassword)
      const withOld = await signIn(a, ada, adaPassword)
      h.check('the new password signs in', withNew.status === 200, `got ${withNew.status} ${JSON.stringify(withNew.body)}`)
      h.check('the old one does not', withOld.status === 401 && withOld.body.error === WRONG, `got ${withOld.status} ${JSON.stringify(withOld.body)}`)

      const confirmToken = CONFIRM_LINK.exec(a.mail().find((m) => m.to === ada)?.text ?? '')?.[1] ?? ''
      // Only this script's own account's links, moved past their hour.
      await prisma.emailLink.updateMany({ where: { userId: bobSignup.body.user?.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
      const unusable = await Promise.all([
        reset(a, confirmToken, 'a perfectly good password'),
        reset(a, bobReset ?? '', 'a perfectly good password'),
        reset(a, 'never-a-link', 'a perfectly good password'),
      ])
      h.check(
        'a confirmation link, an expired reset link and a made-up one each get the bad-link message',
        confirmToken !== '' && unusable.every((r) => r.status === 400 && r.body.error === BAD_LINK),
        JSON.stringify(unusable.map((r) => [r.status, r.body])),
      )

      // ── 4. A reset clears the pause ──
      const dave = h.emailAddress('dave')
      await call(p.api, '/auth/email/signup', { method: 'POST', body: { email: dave, password: 'dave has a long password' } })
      for (let i = 0; i < 10; i++) await signIn(p, dave, `wrong guess number ${i}`)
      const paused = await signIn(p, dave, 'dave has a long password')
      h.check('ten wrong passwords pause the account', paused.status === 429 && paused.body.error === PAUSED, `got ${paused.status} ${JSON.stringify(paused.body)}`)
      await forgot(p, dave)
      const daveReset = await reset(p, (await resetTokenFor(p, dave)) ?? '', 'dave chose a new password')
      h.check('a paused account can still reset its password', daveReset.status === 200, `got ${daveReset.status} ${JSON.stringify(daveReset.body)}`)
      const unpaused = await signIn(p, dave, 'dave chose a new password')
      h.check('and the reset clears the pause', unpaused.status === 200, `got ${unpaused.status} ${JSON.stringify(unpaused.body)}`)

      // ── 5. Changing the password ──
      const change = (from: { token: string; cookie?: string }, currentPassword: string, newPassword: string) =>
        call(a.api, '/auth/me/password', { method: 'POST', token: from.token, cookie: from.cookie, body: { currentPassword, newPassword } })
      const erin = h.emailAddress('erin')
      const erinPassword = 'erin has a long password'
      const erinNewPassword = 'erin chose a new password'
      const hereSession = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: erin, password: erinPassword } })
      const elsewhere = await signIn(a, erin, erinPassword)
      const here = { token: hereSession.body.accessToken as string, cookie: refreshCookie(hereSession) }
      const wrongCurrent = await change(here, 'not what erin has', erinNewPassword)
      h.check('a wrong current password answers 403', wrongCurrent.status === 403 && wrongCurrent.body.error === INCORRECT, `got ${wrongCurrent.status} ${JSON.stringify(wrongCurrent.body)}`)
      const breaksRule = await change(here, erinPassword, erin)
      h.check(
        'a new password that breaks a rule is refused by name',
        breaksRule.status === 400 && breaksRule.body.error === 'a password cannot be your email address',
        `got ${breaksRule.status} ${JSON.stringify(breaksRule.body)}`,
      )
      const changed = await change(here, erinPassword, erinNewPassword)
      h.check('the right current password changes it', changed.status === 200, `got ${changed.status} ${JSON.stringify(changed.body)}`)
      const kept = await refresh(a, here.cookie)
      h.check('the session it was changed from stays signed in', kept.status === 200, `got ${kept.status} ${JSON.stringify(kept.body)}`)
      const other = await refresh(a, refreshCookie(elsewhere))
      h.check('another session is signed out', other.status === 401, `got ${other.status} ${JSON.stringify(other.body)}`)
      h.check('the password-changed email goes out', (await mailTo(a, erin, CHANGED)) !== null, JSON.stringify(a.mail().map((m) => [m.to, m.subject])))
      const erinNew = await signIn(a, erin, erinNewPassword)
      const erinOld = await signIn(a, erin, erinPassword)
      h.check('the new password signs in and the old one does not', erinNew.status === 200 && erinOld.status === 401, `got ${erinNew.status}, ${erinOld.status}`)

      const noCookie = await change({ token: kept.body.accessToken }, erinNewPassword, 'erin chose another password')
      const keptNoMore = await refresh(a, refreshCookie(kept))
      h.check(
        'changed with no refresh cookie, every session is signed out',
        noCookie.status === 200 && keptNoMore.status === 401,
        `got ${noCookie.status} ${JSON.stringify(noCookie.body)}, then ${keptNoMore.status}`,
      )
      const wrongs: number[] = []
      for (let i = 0; i < 10; i++) wrongs.push((await change({ token: kept.body.accessToken }, `wrong guess number ${i}`, erinNewPassword)).status)
      const pausedChange = await change({ token: kept.body.accessToken }, 'erin chose another password', erinNewPassword)
      const pausedSignIn = await signIn(a, erin, 'erin chose another password')
      h.check(
        'ten wrong current passwords pause the account, for changing and for signing in',
        wrongs.every((s) => s === 403) && pausedChange.status === 429 && pausedChange.body.error === PAUSED && pausedSignIn.status === 429,
        `got ${wrongs}, then ${pausedChange.status} ${JSON.stringify(pausedChange.body)}, then ${pausedSignIn.status}`,
      )
      const noPassword = await change({ token: phoneOnly.token }, 'anything at all here', 'a perfectly good password')
      h.check('an account with no password cannot change one', noPassword.status === 400, `got ${noPassword.status} ${JSON.stringify(noPassword.body)}`)

      // ── 6. With email off ──
      const routes = [
        ['POST', '/auth/password/forgot'],
        ['POST', '/auth/password/reset'],
        ['POST', '/auth/me/password'],
      ]
      const shut = await Promise.all(routes.map(([method, route]) => call(emailOff.api, route, { method, token: phoneOnly.token, body: {} })))
      h.check(
        'with email off, every password route answers 404',
        shut.every((r) => r.status === 404),
        routes.map(([, route], i) => `${route} ${shut[i].status}`).join(', '),
      )

      // ── 7. Nothing secret in the logs ──
      for (const instance of [a, p]) {
        for (const m of instance.mail()) secrets.push(...[...m.text.matchAll(/#(?:reset|confirm)=([A-Za-z0-9_-]+)/g)].map((t) => t[1]))
      }
      const hashes = await prisma.user.findMany({ where: { email: { in: [ada, dave, erin] } }, select: { passwordHash: true } })
      secrets.push(...hashes.map((u) => u.passwordHash ?? ''))
      const printed = outsideMail(a.log()) + outsideMail(p.log())
      const leaked = [...new Set(secrets)].filter((s) => s.length >= 12 && printed.includes(s))
      h.check(
        `no password, hash or token is printed outside the mailer's messages (${new Set(secrets).size} looked for)`,
        leaked.length === 0,
        leaked.map((s) => `${s.slice(0, 6)}…`).join(', '),
      )
    } finally {
      // Ports are shared with every other section.
      await Promise.all(instances.map((i) => i.stop()))
    }
  },
}

export default section
