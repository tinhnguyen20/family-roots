import { HttpError } from '../middleware/errorHandler.js'

/** Twilio's code for a trial account asked to text a number not verified on it. */
export const TRIAL_UNVERIFIED_NUMBER = 21608

export const UNVERIFIED_NUMBER_MESSAGE =
  'This phone number is unverified. It must be verified with this Twilio trial account before it can ' +
  'receive a sign-in code. Please contact the system admin.'

export function signInErrorFor(err: unknown): HttpError | null {
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined
  if (code === TRIAL_UNVERIFIED_NUMBER) return new HttpError(403, UNVERIFIED_NUMBER_MESSAGE)
  return null
}
