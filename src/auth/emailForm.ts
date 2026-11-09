/**
 * The email form on the sign-in screen, minus the drawing: one form that is
 * either signing in to an account or creating one.
 *
 * Pure, so it can be tested without rendering anything.
 */

import { validateEmail } from './email'
import { checkPasswordLength } from './password'

export type EmailFormMode = 'sign-in' | 'create'

export type EmailFormCheck = { ok: true; email: string; password: string } | { ok: false; error: string }

/**
 * What the form checks before it sends anything. On success the address is the
 * normalised one, which is what must be sent; the password is as typed.
 */
export function checkEmailForm(mode: EmailFormMode, rawEmail: string, password: string): EmailFormCheck {
  const address = validateEmail(rawEmail)
  if (!address.ok) return address
  if (mode === 'create') {
    const length = checkPasswordLength(password)
    if (!length.ok) return length
  } else if (password.length === 0) {
    // The length rule is for new passwords only. An empty box is the one
    // sign-in check, so it is not sent as a wrong password that counts
    // towards the pause.
    return { ok: false, error: 'enter your password' }
  }
  return { ok: true, email: address.email, password }
}

// The refusals fixed in docs/specs/email-password-sign-in/README.md, which the
// server sends from server/src/lib/authCopy.ts. Written twice on purpose, like
// the password rules: change one, change the other.
export const EMAIL_TAKEN = 'an account with this email already exists'
export const WRONG_EMAIL_OR_PASSWORD = 'incorrect email or password'

/** A fault, a dropped connection, a method switched off since the screen was drawn. */
export const DID_NOT_GO_THROUGH = "that didn't go through. try again in a moment"

export interface EmailFormFailure {
  message: string
  /** The address has an account: offer "sign in" (keeping the address) and "forgot password?". */
  offerSignIn: boolean
}

/**
 * What the form says when a request is refused or fails. Takes whatever was
 * thrown: apiFetch throws an ApiError, which carries the status and the body's
 * `error`. Duck-typed rather than `instanceof ApiError`, which would load the
 * fetch module and its `import.meta.env` into the unit tests.
 */
export function emailFormFailure(err: unknown): EmailFormFailure {
  const status = statusOf(err)
  if (status === 409) return { message: EMAIL_TAKEN, offerSignIn: true }
  // One line for every miss, whatever came back, so the form cannot be made
  // to say which of the two was wrong.
  if (status === 401) return { message: WRONG_EMAIL_OR_PASSWORD, offerSignIn: false }
  // 400 is a broken password rule or a malformed address, and 429 is either the
  // account's pause or the per-IP limit. Each is interface copy, and only the
  // server knows which one it is (the common-password list never leaves it).
  if ((status === 400 || status === 429) && err instanceof Error && err.message) {
    return { message: err.message, offerSignIn: false }
  }
  return { message: DID_NOT_GO_THROUGH, offerSignIn: false }
}

function statusOf(err: unknown): number | null {
  const status = (err as { status?: unknown } | null)?.status
  return typeof status === 'number' ? status : null
}

/**
 * The line under the password box while it is typed: on "create account", the
 * length rule until the password meets it, so nobody learns it only after
 * pressing the button. Nothing on "sign in".
 */
export function passwordHint(mode: EmailFormMode, password: string): string | null {
  if (mode !== 'create') return null
  const length = checkPasswordLength(password)
  return length.ok ? null : length.error
}
