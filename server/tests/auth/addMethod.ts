/**
 * Adding the other method to an account.
 *
 *   1. A phone account adds an email and a password: the address is set and
 *      unconfirmed with no confirm-by date, the confirmation email states no
 *      date, and password sign-in opens the same account straight away
 *   2. Adding an email is refused for an account that has one, and for an
 *      address another account has
 *   3. Attaching a phone is refused for a number another account uses, and for
 *      an account that has one, both before Twilio is asked; the code check
 *      itself is not exercised
 *   4. Each route answers 404 while its method is off, and has a per-IP limit
 */

import { TWILIO_ENV, type AuthSection, type Instance } from '../support/authHarness.js'

// The copy. README.md fixes the two "taken" ones; the others are these routes' own.
const EMAIL_TAKEN = 'an account with this email already exists'
const PHONE_TAKEN = 'another account already uses this number'
const ALREADY_HAS_EMAIL = 'this account already has an email address'
const ALREADY_HAS_PHONE = 'this account already has a phone number'
const CONFIRM_LINK =new RegExp(`^${process.env.CLIENT_ORIGIN}/#confirm=([A-Za-z0-9_-]+)$`, 'm')

/** The token and text of the newest confirmation email to `to`, waiting for one (mail goes out after the response); null if none came. */
async function confirmMailFor(instance: Instance, to: string): Promise<{ token: string; text: string } | null> {
  const deadline = Date.now() + 5000
  for (;;) {
    const mail = instance.mail().filter((m) => m.to === to && m.subject === 'confirm your email')
    if (mail.length > 0) {
      const text = mail[mail.length - 1].text
      const token = CONFIRM_LINK.exec(text)?.[1]
      return token ? { token, text } : null
    }
    if (Date.now() >= deadline) return null
    await new Promise((r) => setTimeout(r, 50))
  }
}

const section: AuthSection = {
  title: 'Adding the other method',
  async run(h) {
    const instances: Instance[] = []
    try {
      // Booting is the slow part, so every instance starts at once.
      const [a, emailOnly, phoneOnly] = await Promise.all([
        h.start({ env: { AUTH_METHODS: 'phone,email' } }),
        h.start({ env: { AUTH_METHODS: 'email' }, unset: TWILIO_ENV }),
        h.start({ unset: ['AUTH_METHODS'] }),
      ])
      instances.push(a, emailOnly, phoneOnly)

      // ── 1. Email and password on a phone account ──
      const phone = await h.phoneAccount()
      const address = h.emailAddress('added')
      const password = 'phone person adds a password'
      const added = await h.call(a.api, '/auth/me/email', {
        method: 'POST',
        token: phone.token,
        body: { email: ` ${address.toUpperCase()}`, password },
      })
      const user = added.body.user ?? {}
      h.check(
        'adding an email answers the user with the address set and unconfirmed, and no confirm-by date',
        added.status === 200 && user.id === phone.user.id && user.phone === phone.user.phone &&
          user.email === address && user.emailConfirmed === false && user.confirmBy === null,
        `got ${added.status} ${JSON.stringify(added.body)}`,
      )
      const mail = await confirmMailFor(a, address)
      h.check('a confirmation email goes out with a link', mail !== null, JSON.stringify(a.mail()))
      h.check(
        'it states no confirm-by date: a phone account is confirmed already',
        !!mail && !/confirmed by|deleted/.test(mail.text),
        mail?.text,
      )
      const signIn = await h.call(a.api, '/auth/email/login', { method: 'POST', body: { email: address, password } })
      h.check(
        'email sign-in with that password opens the same account, straight away',
        signIn.status === 200 && typeof signIn.body.accessToken === 'string' && signIn.body.user?.id === phone.user.id &&
          signIn.body.user?.phone === phone.user.phone,
        `got ${signIn.status} ${JSON.stringify(signIn.body)}`,
      )
      const confirmed = await h.call(a.api, '/auth/email/confirm', { method: 'POST', body: { token: mail?.token ?? '' } })
      const now = await h.call(a.api, '/auth/me', { token: phone.token })
      h.check(
        'the link confirms the added address',
        confirmed.status === 200 && now.body.user?.emailConfirmed === true && now.body.user?.confirmBy === null,
        `got ${confirmed.status} ${JSON.stringify(now.body)}`,
      )

      // ── 2. Refusals ──
      const addEmail = (token: string, email: string) =>
        h.call(a.api, '/auth/me/email', { method: 'POST', token, body: { email, password: 'another long password' } })
      const again = await addEmail(phone.token, h.emailAddress('second'))
      h.check(
        'an account that has an email cannot add another',
        again.status === 409 && again.body.error === ALREADY_HAS_EMAIL,
        `got ${again.status} ${JSON.stringify(again.body)}`,
      )
      const other = await h.phoneAccount()
      const taken = await addEmail(other.token, address.toUpperCase())
      h.check(
        'adding an address another account has, however typed, answers 409',
        taken.status === 409 && taken.body.error === EMAIL_TAKEN,
        `got ${taken.status} ${JSON.stringify(taken.body)}`,
      )

      // ── 3. A phone number on an email account, refused before any code is checked ──
      const signup = await h.call(a.api, '/auth/email/signup', {
        method: 'POST',
        body: { email: h.emailAddress('wants-phone'), password: 'email person wants a phone' },
      })
      const emailToken: string = signup.body.accessToken
      const addPhone = (token: string, phone: string) =>
        h.call(a.api, '/auth/me/phone', { method: 'POST', token, body: { phone, code: '123456' } })
      const takenNumber = await addPhone(emailToken, other.user.phone!)
      h.check(
        'attaching a number another account uses answers 409, without asking Twilio',
        takenNumber.status === 409 && takenNumber.body.error === PHONE_TAKEN,
        `got ${takenNumber.status} ${JSON.stringify(takenNumber.body)}`,
      )
      const second = await addPhone(phone.token, `${phone.user.phone!.slice(0, -2)}99`)
      h.check(
        'an account that has a number cannot attach another',
        second.status === 409 && second.body.error === ALREADY_HAS_PHONE,
        `got ${second.status} ${JSON.stringify(second.body)}`,
      )

      // ── 4. Settings and limits ──
      const shutEmail = await h.call(phoneOnly.api, '/auth/me/email', { method: 'POST', token: other.token, body: {} })
      const shutPhone = await h.call(emailOnly.api, '/auth/me/phone', { method: 'POST', token: emailToken, body: {} })
      h.check(
        'each route answers 404 while the method it adds is off',
        shutEmail.status === 404 && shutPhone.status === 404,
        `/me/email ${shutEmail.status}, /me/phone ${shutPhone.status}`,
      )
      // Unsigned, so each try stops at the session check, after the limiter has
      // counted it. Each instance keeps its own counts.
      const limited = async (instance: Instance, route: string, allowed: number) => {
        const statuses: number[] = []
        for (let i = 0; i <= allowed; i++) statuses.push((await h.call(instance.api, route, { method: 'POST', body: {} })).status)
        return statuses
      }
      const emailTries = await limited(emailOnly, '/auth/me/email', 10)
      const phoneTries = await limited(phoneOnly, '/auth/me/phone', 20)
      h.check(
        'adding an email is limited to 10 tries an hour from one place, and a phone to 20 per 15 minutes',
        emailTries.slice(0, -1).every((s) => s === 401) && emailTries.at(-1) === 429 &&
          phoneTries.slice(0, -1).every((s) => s === 401) && phoneTries.at(-1) === 429,
        `email ${emailTries}, phone ${phoneTries}`,
      )
    } finally {
      // Ports are shared with every other section.
      await Promise.all(instances.map((i) => i.stop()))
    }
  },
}

export default section
