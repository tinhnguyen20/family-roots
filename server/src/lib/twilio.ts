import Twilio from 'twilio'
import { env } from '../env.js'
import { signInErrorFor } from './twilioErrors.js'

let client: ReturnType<typeof Twilio> | null = null

/**
 * Made on first use rather than at import: the SDK rejects a malformed SID as
 * it is constructed, and with phone sign-in off there are no Twilio settings
 * to construct it from. The phone routes are shut by then, so this throw is
 * only ever a route that forgot requireMethod('phone').
 */
function verifyService() {
  if (!env.twilio) throw new Error('Twilio is not configured: phone sign-in is off')
  client ??= Twilio(env.twilio.accountSid, env.twilio.authToken)
  return client.verify.v2.services(env.twilio.verifyServiceSid)
}

export async function startVerification(phone: string) {
  try {
    return await verifyService().verifications.create({
      to: phone,
      channel: 'sms',
    })
  } catch (err) {
    const shown = signInErrorFor(err)
    if (!shown) throw err
    console.warn(`Sign-in code not sent to ${phone}: ${shown.message}`)
    throw shown
  }
}

export async function checkVerification(phone: string, code: string) {
  return verifyService().verificationChecks.create({
    to: phone,
    code,
  })
}
