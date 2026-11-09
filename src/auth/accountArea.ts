/**
 * The dashboard's account area, minus the drawing: what it shows an account,
 * which changes it offers, and what it says when one is refused.
 *
 * Pure, so it can be tested without rendering anything.
 */

import type { AuthMethods, AuthUser } from './api'
import { DID_NOT_GO_THROUGH, EMAIL_TAKEN } from './emailForm'
import { checkPasswordLength } from './password'

type Account = Pick<AuthUser, 'phone' | 'email'>

/** The changes the area offers, each a text link that opens its own small form. */
export interface AccountOffers {
  addEmail: boolean
  addPhone: boolean
  changePassword: boolean
}

const NO_OFFERS: AccountOffers = { addEmail: false, addPhone: false, changePassword: false }

/**
 * Which changes to offer this account, with these methods on. Each route
 * answers 404 while its method is off, so a method that is off is offered
 * nothing, "change password" included: with email off a password signs nobody
 * in. Null methods (still being asked) offers nothing yet, so a link that is
 * wrong for this server never flashes up and goes.
 */
export function accountOffers(account: Account, methods: AuthMethods | null): AccountOffers {
  if (!methods) return NO_OFFERS
  return {
    addEmail: methods.email && account.email === null,
    addPhone: methods.phone && account.phone === null,
    changePassword: methods.email && account.email !== null,
  }
}

/**
 * Beside the address: whether its link has been pressed. Null for an account
 * with no email. A phone account that added one reads "not confirmed yet" with
 * no confirm-by date, which is right: the address signs it in all the same.
 */
export function emailStatus(account: Pick<AuthUser, 'email' | 'emailConfirmed'>): string | null {
  if (account.email === null) return null
  return account.emailConfirmed ? 'confirmed' : 'not confirmed yet'
}

// ── what a change says once it is made ────────────────────────────

/** A phone account's new email has no confirm-by date, so this is news, not a warning. */
export const EMAIL_ADDED = 'email and password added. we sent a link to confirm the address'
export const PHONE_ADDED = 'phone number added. it signs you in too'
/** The server kept this device's session and ended the rest (story 53). */
export const PASSWORD_CHANGED = 'password changed, and every other device was signed out'

// ── changing the password ─────────────────────────────────────────

export type ChangePasswordCheck =
  | { ok: true; currentPassword: string; newPassword: string }
  | { ok: false; error: string }

/**
 * What "change password" checks before it sends anything, in the order the
 * form reads. Both go as typed. The length rule is for the new one only: the
 * current one is whatever it is, and an empty box is asked for rather than
 * sent as a wrong password that counts towards the pause.
 */
export function checkChangePassword(currentPassword: string, newPassword: string): ChangePasswordCheck {
  if (currentPassword.length === 0) return { ok: false, error: 'enter your current password' }
  const length = checkPasswordLength(newPassword)
  if (!length.ok) return length
  return { ok: true, currentPassword, newPassword }
}

/**
 * The server's 403 for a wrong current password. 403 rather than 401, because
 * apiFetch takes a 401 as an expired token. Written here as well as in
 * server/src/lib/authCopy.ts on purpose: change one, change the other.
 */
export const CURRENT_PASSWORD_WRONG = 'current password is incorrect'

/** What "change password" says when the request is refused or fails. */
export function changePasswordFailure(err: unknown): string {
  if (statusOf(err) === 403) return CURRENT_PASSWORD_WRONG
  // A broken rule (400) and the pause (429) are interface copy, and only the
  // server knows them all: the common-password list never leaves it.
  return serverWords(err) ?? DID_NOT_GO_THROUGH
}

// ── adding the other method ───────────────────────────────────────

// The server's 409s for an account that gained the method elsewhere since this
// page was drawn. Written here as well as in server/src/lib/authCopy.ts on
// purpose, like the refusals in ./emailForm: change one, change the other.
export const ALREADY_HAS_EMAIL = 'this account already has an email address'
export const ALREADY_HAS_PHONE = 'this account already has a phone number'

/** The other 409 when adding a phone number, fixed in the spec's README. */
export const PHONE_TAKEN = 'another account already uses this number'

export interface AddFailure {
  message: string
  /**
   * The account already has the method, added on another device: reload it,
   * and the offer goes with the form.
   */
  reload: boolean
  /** Another account has the address or number: that is the thing to change. */
  taken: boolean
}

/** What "add email and password" says when the request is refused or fails. */
export function addEmailFailure(err: unknown): AddFailure {
  return addFailure(err, ALREADY_HAS_EMAIL, EMAIL_TAKEN)
}

/** What "add phone number" says when the code is refused or the request fails. */
export function addPhoneFailure(err: unknown): AddFailure {
  return addFailure(err, ALREADY_HAS_PHONE, PHONE_TAKEN)
}

/**
 * What "add phone number" says when the code could not be sent. A 429 is the
 * 30 seconds between codes to one number or the per-IP limit; neither one's
 * words are interface copy, so they are not shown.
 */
export function codeRequestFailure(err: unknown): string {
  return statusOf(err) === 429
    ? 'wait a little, then ask for another code'
    : "couldn't send a code to that number. check it and try again"
}

/**
 * Both 409s carry fixed words: the method this account has already, or the
 * value another account has. Anything a 409 says that is not the first is the
 * second, so a taken value always reads the same.
 */
function addFailure(err: unknown, alreadyHas: string, taken: string): AddFailure {
  if (statusOf(err) === 409) {
    return err instanceof Error && err.message === alreadyHas
      ? { message: alreadyHas, reload: true, taken: false }
      : { message: taken, reload: false, taken: true }
  }
  // A malformed value, a refused password, a wrong code and the per-IP limits
  // are all interface copy from the server.
  return { message: serverWords(err) ?? DID_NOT_GO_THROUGH, reload: false, taken: false }
}

// ── reading a refusal ─────────────────────────────────────────────

/**
 * The server's own words for a 400 or a 429, which are interface copy. Null for
 * anything else. Duck-typed rather than `instanceof ApiError`, which would load
 * the fetch module and its `import.meta.env` into the unit tests.
 */
function serverWords(err: unknown): string | null {
  const status = statusOf(err)
  if ((status === 400 || status === 429) && err instanceof Error && err.message) return err.message
  return null
}

function statusOf(err: unknown): number | null {
  const status = (err as { status?: unknown } | null)?.status
  return typeof status === 'number' ? status : null
}
