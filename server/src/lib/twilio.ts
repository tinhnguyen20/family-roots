import Twilio from 'twilio'
import { env } from '../env.js'

const client = Twilio(env.twilioAccountSid, env.twilioAuthToken)

export async function startVerification(phone: string) {
  return client.verify.v2.services(env.twilioVerifyServiceSid).verifications.create({
    to: phone,
    channel: 'sms',
  })
}

export async function checkVerification(phone: string, code: string) {
  return client.verify.v2.services(env.twilioVerifyServiceSid).verificationChecks.create({
    to: phone,
    code,
  })
}
