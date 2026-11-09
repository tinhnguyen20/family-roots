import { HttpError } from '../middleware/errorHandler.js'

/** Twilio's code for a trial account asked to text a number not verified on it. */
export const TRIAL_UNVERIFIED_NUMBER = 21608

export const UNVERIFIED_NUMBER_MESSAGE =
  'This phone number is unverified. It must be verified with this Twilio trial account before it can ' +
  'receive a sign-in code. Please contact the system admin.'

/** Twilio's codes for a code check with nothing to check against. */
const NO_PENDING_VERIFICATION = 20404 // expired, already used, or never sent
const TOO_MANY_CHECKS = 60202

function codeOf(err: unknown): unknown {
  return typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined
}

export function signInErrorFor(err: unknown): HttpError | null {
  if (codeOf(err) === TRIAL_UNVERIFIED_NUMBER) return new HttpError(403, UNVERIFIED_NUMBER_MESSAGE)
  return null
}

/**
 * True when a code check failed because that code can no longer pass: Twilio
 * throws for these rather than answering "pending", as it does for a wrong code.
 * To the person it is the same thing, an incorrect or expired code.
 */
export function isCodeRefusal(err: unknown): boolean {
  const code = codeOf(err)
  return code === NO_PENDING_VERIFICATION || code === TOO_MANY_CHECKS
}
