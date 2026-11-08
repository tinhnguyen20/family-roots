import Twilio from 'twilio'
import { env } from '../env.js'
import { signInErrorFor } from './twilioErrors.js'

const client = Twilio(env.twilioAccountSid, env.twilioAuthToken)

export async function startVerification(phone: string) {
  try {
    return await client.verify.v2.services(env.twilioVerifyServiceSid).verifications.create({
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
  return client.verify.v2.services(env.twilioVerifyServiceSid).verificationChecks.create({
    to: phone,
    code,
  })
}
