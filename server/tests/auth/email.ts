/**
 * Email sign-up, sign-in and confirmation.
 *
 *   1. Sign-up signs in, unconfirmed, with a confirm-by date the confirmation
 *      email states
 *   2. An address that is taken answers 409, two sign-ups racing included
 *   3. Sign-in with the right password; a wrong password and an unknown
 *      address get one identical 401
 *   4. An unconfirmed account cannot make an invite link, and can join by one
 *   5. The link confirms once, and creates no session
 *   6. Asking again (once a minute) and correcting the address void the earlier
 *      links; a confirmed address is neither changed nor sent another
 *   7. An expired link is refused
 *   8. Ten wrong passwords pause the account: the eleventh, right or wrong,
 *      answers 429 until the pause runs out
 *   9. With email off, every email route answers 404; in production with email
 *      on and no SMTP_URL, the server refuses to start
 *  10. No password or token is printed outside the console mailer's messages
 */

import { isDeepStrictEqual } from 'node:util'
import { prisma } from '../../src/prisma.js'
import { TWILIO_ENV, type AuthSection, type Instance } from '../support/authHarness.js'
import { outsideMail } from '../support/consoleMail.js'

const DAY = 24 * 60 * 60 * 1000
// The copy, as docs/specs/email-password-sign-in/README.md fixes it.
const EMAIL_TAKEN = 'an account with this email already exists'
const WRONG = 'incorrect email or password'
const PAUSED = 'too many wrong passwords. wait 15 minutes or reset your password'
const BAD_LINK = 'this link has expired or was already used'
const CONFIRM_TO_INVITE = 'confirm your email to invite people'
const CONFIRM_LINK = new RegExp(`^${process.env.CLIENT_ORIGIN}/#confirm=([A-Za-z0-9_-]+)$`, 'm')

/**
 * "december 8, 2026": how an email names a whole-day deadline, worked out
 * independently of the server's formatter. It is the day that has just ended in
 * UTC−12 ("Etc/GMT+12": the sign is POSIX's, the other way round).
 */
const inMailWords = (iso: string) =>
  new Date(Date.parse(iso) - 1)
    .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Etc/GMT+12' })
    .toLowerCase()

/**
 * The confirmation link in the newest message to `to`, once there are more
 * than `after` of them (mail goes out after the response); null if none came.
 */
async function confirmTokenFor(instance: Instance, to: string, after = 0): Promise<{ token: string; text: string } | null> {
  const deadline = Date.now() + 5000
  for (;;) {
    const mail = instance.mail().filter((m) => m.to === to)
    if (mail.length > after) {
      const text = mail[mail.length - 1].text
      const token = CONFIRM_LINK.exec(text)?.[1]
      return token ? { token, text } : null
    }
    if (Date.now() >= deadline) return null
    await new Promise((r) => setTimeout(r, 50))
  }
}

const section: AuthSection = {
  title: 'Email sign-up, sign-in and confirmation',
  async run(h) {
    const instances: Instance[] = []
    try {
      // The per-IP limits are per instance, so the pause gets one of its own.
      // Booting is the slow part, so every instance starts at once.
      const [a, p, phoneOnly, prodNoSmtp] = await Promise.all([
        h.start({ env: { AUTH_METHODS: 'phone,email' } }),
        h.start({ env: { AUTH_METHODS: 'email' }, unset: TWILIO_ENV }),
        h.start({ unset: ['AUTH_METHODS'] }),
        h.bootRefused({ env: { NODE_ENV: 'production', AUTH_METHODS: 'email' }, unset: [...TWILIO_ENV, 'MAIL_FROM'] }),
      ])
      instances.push(a, p, phoneOnly)
      /** Every password and token this section sends or is sent, for 10. */
      const secrets: string[] = []
      const call: typeof h.call = async (base, route, opts = {}) => {
        const body = (opts.body ?? {}) as Record<string, unknown>
        for (const value of [body.password, body.token, opts.token]) if (typeof value === 'string') secrets.push(value)
        const res = await h.call(base, route, opts)
        if (typeof res.body?.accessToken === 'string') secrets.push(res.body.accessToken)
        for (const cookie of res.setCookie) secrets.push(/^rt=([^;]*)/.exec(cookie)?.[1] ?? '')
        return res
      }

      // ── 1. Sign-up ──
      const ada = h.emailAddress('ada')
      const adaPassword = 'correct horse battery ada'
      const before = Date.now()
      const signup = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: ada, password: adaPassword } })
      h.check('sign-up answers a session', signup.status === 200 && typeof signup.body.accessToken === 'string', `got ${signup.status} ${JSON.stringify(signup.body)}`)
      h.check('sign-up sets the refresh cookie', signup.setCookie.some((c) => c.startsWith('rt=')), JSON.stringify(signup.setCookie))
      const user = signup.body.user ?? {}
      const confirmBy = Date.parse(user.confirmBy)
      h.check(
        'the account comes back unconfirmed, with a confirm-by date at the end of a whole day 30 days out',
        user.email === ada && user.emailConfirmed === false && user.phone === null &&
          confirmBy > before + 30 * DAY && confirmBy <= Date.now() + 31.5 * DAY &&
          new Date(confirmBy).toISOString().endsWith('T12:00:00.000Z'),
        JSON.stringify(user),
      )
      const adaMail = await confirmTokenFor(a, ada)
      h.check('a confirmation email goes out with a link', adaMail !== null, JSON.stringify(a.mail()))
      h.check(
        'the confirmation email states the confirm-by date',
        !!adaMail && adaMail.text.includes(inMailWords(user.confirmBy)),
        adaMail?.text,
      )

      // ── 2. An address that is taken ──
      const taken = await call(a.api, '/auth/email/signup', {
        method: 'POST',
        body: { email: `  ${ada.toUpperCase()} `, password: 'another long password' },
      })
      h.check('signing up again with the address, however typed, answers 409', taken.status === 409 && taken.body.error === EMAIL_TAKEN, `got ${taken.status} ${JSON.stringify(taken.body)}`)
      const raced = h.emailAddress('raced')
      const race = await Promise.all(
        [1, 2].map(() => call(a.api, '/auth/email/signup', { method: 'POST', body: { email: raced, password: 'racing for one address' } })),
      )
      const statuses = race.map((r) => r.status).sort()
      h.check('two sign-ups racing for one address: one account, one 409', statuses[0] === 200 && statuses[1] === 409, `got ${statuses}`)

      // ── 3. Sign-in, before confirming ──
      const signIn = (instance: Instance, email: string, password: string) =>
        call(instance.api, '/auth/email/login', { method: 'POST', body: { email, password } })
      const right = await signIn(a, ada.toUpperCase(), adaPassword)
      h.check(
        'the right password signs in, unconfirmed',
        right.status === 200 && typeof right.body.accessToken === 'string' && right.body.user?.id === user.id &&
          right.body.user?.confirmBy === user.confirmBy && right.setCookie.some((c) => c.startsWith('rt=')),
        `got ${right.status} ${JSON.stringify(right.body)}`,
      )
      const wrong = await signIn(a, ada, 'not the password at all')
      const unknown = await signIn(a, h.emailAddress('nobody'), adaPassword)
      h.check('a wrong password answers 401', wrong.status === 401 && wrong.body.error === WRONG, `got ${wrong.status} ${JSON.stringify(wrong.body)}`)
      h.check(
        'an unknown address gets the identical 401',
        unknown.status === 401 && isDeepStrictEqual(unknown.body, wrong.body),
        `got ${unknown.status} ${JSON.stringify(unknown.body)}`,
      )

      // ── 4. Invites, unconfirmed ──
      const adaToken: string = signup.body.accessToken
      const invite = (token: string, treeId: string) =>
        call(a.api, `/trees/${treeId}/invites`, { method: 'POST', token, body: { role: 'VIEWER' } })
      const adaTree = await call(a.api, '/trees', { method: 'POST', token: adaToken, body: { name: 'Auth IT ada' } })
      h.check('an unconfirmed account can start a tree', adaTree.status === 201 || adaTree.status === 200, `got ${adaTree.status}`)
      const refused = await invite(adaToken, adaTree.body.id)
      h.check('it cannot make an invite link', refused.status === 403 && refused.body.error === CONFIRM_TO_INVITE, `got ${refused.status} ${JSON.stringify(refused.body)}`)
      const host = await h.phoneAccount()
      const hostTree = await call(a.api, '/trees', { method: 'POST', token: host.token, body: { name: 'Auth IT host' } })
      const hostInvite = await invite(host.token, hostTree.body.id)
      h.check('a phone account can make one', hostInvite.status === 201, `got ${hostInvite.status} ${JSON.stringify(hostInvite.body)}`)
      const joined = await call(a.api, `/trees/join/${hostInvite.body.token}`, { method: 'POST', token: adaToken })
      h.check('an unconfirmed account can join by link', joined.status === 200 && joined.body.id === hostTree.body.id, `got ${joined.status} ${JSON.stringify(joined.body)}`)

      // ── 5. The link confirms, once, and signs nobody in ──
      const confirm = (instance: Instance, token: string) =>
        call(instance.api, '/auth/email/confirm', { method: 'POST', body: { token } })
      const confirmed = await confirm(a, adaMail?.token ?? '')
      h.check('the confirmation link confirms', confirmed.status === 200, `got ${confirmed.status} ${JSON.stringify(confirmed.body)}`)
      h.check(
        'confirming sets no cookie and returns no token',
        confirmed.setCookie.length === 0 && !JSON.stringify(confirmed.body).includes('accessToken'),
        `${JSON.stringify(confirmed.setCookie)} ${JSON.stringify(confirmed.body)}`,
      )
      const again = await confirm(a, adaMail?.token ?? '')
      h.check('a second use is refused', again.status === 400 && again.body.error === BAD_LINK, `got ${again.status} ${JSON.stringify(again.body)}`)
      const adaNow = await call(a.api, '/auth/me', { token: adaToken })
      h.check(
        'the account is confirmed, with no confirm-by date',
        adaNow.body.user?.emailConfirmed === true && adaNow.body.user?.confirmBy === null,
        JSON.stringify(adaNow.body),
      )
      const allowed = await invite(adaToken, adaTree.body.id)
      h.check('once confirmed, it can make an invite link', allowed.status === 201, `got ${allowed.status} ${JSON.stringify(allowed.body)}`)
      const after = await signIn(a, ada, adaPassword)
      h.check('the right password signs in after confirming', after.status === 200 && after.body.user?.emailConfirmed === true, `got ${after.status} ${JSON.stringify(after.body)}`)

      // ── 6. Asking again and correcting the address void the earlier links ──
      const bob = h.emailAddress('bob')
      const bobSignup = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: bob, password: 'bob has a long password' } })
      const bobToken: string = bobSignup.body.accessToken
      const bobId: string = bobSignup.body.user?.id
      const link1 = await confirmTokenFor(a, bob)
      const resend = () => call(a.api, '/auth/me/email/resend', { method: 'POST', token: bobToken })
      const tooSoon = await resend()
      h.check('asking again within a minute of the last link answers 429', tooSoon.status === 429, `got ${tooSoon.status} ${JSON.stringify(tooSoon.body)}`)
      // Only this script's own account's links, moved back past the minute.
      await prisma.emailLink.updateMany({ where: { userId: bobId }, data: { createdAt: new Date(Date.now() - 2 * 60_000) } })
      const resent = await resend()
      h.check('a minute later, it sends a new link', resent.status === 200, `got ${resent.status} ${JSON.stringify(resent.body)}`)
      const link2 = await confirmTokenFor(a, bob, 1)
      h.check('the new link is a different one', !!link2 && link2.token !== link1?.token)
      const old1 = await confirm(a, link1?.token ?? '')
      h.check('the link from before asking again is refused', old1.status === 400 && old1.body.error === BAD_LINK, `got ${old1.status} ${JSON.stringify(old1.body)}`)

      const correct = (email: string) => call(a.api, '/auth/me/email', { method: 'PATCH', token: bobToken, body: { email } })
      const takenFix = await correct(ada)
      h.check('correcting to an address that is taken answers 409', takenFix.status === 409 && takenFix.body.error === EMAIL_TAKEN, `got ${takenFix.status} ${JSON.stringify(takenFix.body)}`)
      const bob2 = h.emailAddress('bob-fixed')
      const fixed = await correct(bob2.toUpperCase())
      h.check(
        'correcting the address answers the user, with the confirm-by date unmoved',
        fixed.status === 200 && fixed.body.user?.email === bob2 && fixed.body.user?.emailConfirmed === false &&
          fixed.body.user?.confirmBy === bobSignup.body.user?.confirmBy,
        `got ${fixed.status} ${JSON.stringify(fixed.body)}`,
      )
      const link3 = await confirmTokenFor(a, bob2)
      h.check('the corrected address is sent a link', link3 !== null)
      const old2 = await confirm(a, link2?.token ?? '')
      h.check('the link from before the correction is refused', old2.status === 400 && old2.body.error === BAD_LINK, `got ${old2.status} ${JSON.stringify(old2.body)}`)
      const bobConfirmed = await confirm(a, link3?.token ?? '')
      h.check('the link to the corrected address confirms', bobConfirmed.status === 200, `got ${bobConfirmed.status} ${JSON.stringify(bobConfirmed.body)}`)
      const lateFix = await correct(h.emailAddress('bob-late'))
      h.check('a confirmed address cannot be changed', lateFix.status === 409, `got ${lateFix.status} ${JSON.stringify(lateFix.body)}`)
      await prisma.emailLink.updateMany({ where: { userId: bobId }, data: { createdAt: new Date(Date.now() - 2 * 60_000) } })
      const lateResend = await resend()
      h.check('a confirmed address is not sent another link', lateResend.status === 409, `got ${lateResend.status} ${JSON.stringify(lateResend.body)}`)

      // ── 7. An expired link ──
      const cara = h.emailAddress('cara')
      const caraSignup = await call(a.api, '/auth/email/signup', { method: 'POST', body: { email: cara, password: 'cara has a long password' } })
      const caraLink = await confirmTokenFor(a, cara)
      await prisma.emailLink.updateMany({ where: { userId: caraSignup.body.user?.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
      const expired = await confirm(a, caraLink?.token ?? '')
      h.check('an expired link is refused', expired.status === 400 && expired.body.error === BAD_LINK, `got ${expired.status} ${JSON.stringify(expired.body)}`)

      // ── 8. The pause ──
      const dave = h.emailAddress('dave')
      const davePassword = 'dave has a long password'
      const daveSignup = await call(p.api, '/auth/email/signup', { method: 'POST', body: { email: dave, password: davePassword } })
      const misses: number[] = []
      for (let i = 0; i < 10; i++) misses.push((await signIn(p, dave, `wrong guess number ${i}`)).status)
      h.check('ten wrong passwords in a row each answer 401', misses.every((s) => s === 401), `got ${misses}`)
      const eleventhWrong = await signIn(p, dave, 'wrong guess number 10')
      h.check('the eleventh, wrong, answers 429', eleventhWrong.status === 429 && eleventhWrong.body.error === PAUSED, `got ${eleventhWrong.status} ${JSON.stringify(eleventhWrong.body)}`)
      const eleventhRight = await signIn(p, dave, davePassword)
      h.check('the eleventh, right, answers 429 too', eleventhRight.status === 429 && eleventhRight.body.error === PAUSED, `got ${eleventhRight.status} ${JSON.stringify(eleventhRight.body)}`)
      // Only this script's own account, moved to just past the end of its pause.
      await prisma.user.updateMany({ where: { id: daveSignup.body.user?.id }, data: { passwordPausedUntil: new Date(Date.now() - 1000) } })
      const ranOut = await signIn(p, dave, davePassword)
      h.check('once the pause has run out, the right password signs in', ranOut.status === 200, `got ${ranOut.status} ${JSON.stringify(ranOut.body)}`)

      // ── 9. Settings ──
      const emailRoutes = [
        ['POST', '/auth/email/signup'],
        ['POST', '/auth/email/login'],
        ['POST', '/auth/email/confirm'],
        ['POST', '/auth/me/email/resend'],
        ['PATCH', '/auth/me/email'],
      ]
      const shut = await Promise.all(emailRoutes.map(([method, route]) => call(phoneOnly.api, route, { method, body: {} })))
      h.check(
        'with email off, every email route answers 404',
        shut.every((r) => r.status === 404),
        emailRoutes.map(([, route], i) => `${route} ${shut[i].status}`).join(', '),
      )
      h.check(
        'production with email on and no SMTP_URL refuses to start',
        prodNoSmtp.refused && /SMTP_URL/.test(prodNoSmtp.output),
        prodNoSmtp.output.slice(-400),
      )
      h.check('the instance logs which mailer it sends with', /^\[mail\] sending with the console mailer$/m.test(a.log()), a.log().slice(0, 400))

      // ── 10. Nothing secret in the logs ──
      for (const instance of [a, p]) {
        for (const m of instance.mail()) secrets.push(...[...m.text.matchAll(/#confirm=([A-Za-z0-9_-]+)/g)].map((t) => t[1]))
      }
      const hashes = await prisma.user.findMany({ where: { email: { in: [ada, dave] } }, select: { passwordHash: true } })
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
