/**
 * Which sign-in method the screen draws, and whether it offers the other.
 *
 * The server says which methods are on (GET /api/auth/methods); the screen
 * shows only those, so nobody is offered something that would answer 404.
 * With both on, email comes first and phone is one press away.
 *
 * Pure, so it can be tested without rendering anything.
 */

import type { AuthMethods } from './api'

/**
 * Phone sign-in is switched off for now: the code and the server route stay,
 * but the screen never draws it. Flip to true to bring the phone method back
 * (with both on, email stays the default).
 */
export const PHONE_SIGN_IN = false

export type SignInMethod = 'phone' | 'email'

export interface SignInView {
  /** The method drawn, or null while the server is still being asked. */
  show: SignInMethod | null
  /** The method one press away, or null when it is off: no trace of it then. */
  other: SignInMethod | null
}

/** `chosen` is the method the person last switched to; it counts only when both are on. */
export function signInView(methods: AuthMethods | null, chosen: SignInMethod): SignInView {
  if (!methods) return { show: null, other: null }
  const phone = PHONE_SIGN_IN && methods.phone
  if (phone && methods.email) return { show: chosen, other: chosen === 'phone' ? 'email' : 'phone' }
  return { show: methods.email || !phone ? 'email' : 'phone', other: null }
}
