/**
 * TRUST_PROXY: whose address the per-IP sign-in limits count by.
 *
 *   1. With one proxy trusted, two visitors behind it have their own allowances:
 *      the forgot-password limit (5 per 15 minutes) stops one and not the other
 *   2. With none trusted (the default), X-Forwarded-For is ignored, so a client
 *      cannot forge its way past the limit
 *
 * Safety: every request asks for a reset of an address this script owns and no
 * account has, so nothing is written and no email is sent.
 */

import type { AuthHarness, AuthSection, Instance } from '../support/authHarness.js'

const LIMIT = 5

const section: AuthSection = {
  title: 'Trusting the proxy',
  async run(h: AuthHarness) {
    const [trusting, direct] = await Promise.all([
      h.start({ env: { AUTH_METHODS: 'phone,email', TRUST_PROXY: '1' } }),
      h.start({ env: { AUTH_METHODS: 'phone,email' }, unset: ['TRUST_PROXY'] }),
    ])
    const email = h.emailAddress('proxy')
    const forgot = (instance: Instance, from: string) =>
      h.call(instance.api, '/auth/password/forgot', {
        method: 'POST',
        body: { email },
        headers: { 'X-Forwarded-For': from },
      })
    /** Spends one visitor's whole allowance, then answers the request past it. */
    const exhaust = async (instance: Instance, from: string) => {
      for (let i = 0; i < LIMIT; i++) {
        const res = await forgot(instance, from)
        if (res.status !== 200) throw new Error(`request ${i + 1} from ${from}: ${res.status}`)
      }
      return forgot(instance, from)
    }

    try {
      // ── 1. Behind one proxy ──
      const over = await exhaust(trusting, '203.0.113.1')
      h.check('behind a trusted proxy, a visitor past the limit is refused', over.status === 429, `got ${over.status}`)
      const other = await forgot(trusting, '203.0.113.2')
      h.check('and another visitor behind it is not', other.status === 200, `got ${other.status}`)

      // ── 2. Nothing trusted ──
      const overDirect = await exhaust(direct, '203.0.113.1')
      h.check('with no proxy trusted, the limit still applies', overDirect.status === 429, `got ${overDirect.status}`)
      const forged = await forgot(direct, '203.0.113.2')
      h.check('and a forged X-Forwarded-For does not get past it', forged.status === 429, `got ${forged.status}`)
    } finally {
      await Promise.all([trusting.stop(), direct.stop()])
    }
  },
}

export default section
