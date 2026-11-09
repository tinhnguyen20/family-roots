/**
 * Which sign-in method the screen draws, and whether it offers the other.
 *
 * The server says which methods are on (GET /api/auth/methods); the screen
 * shows only those, so nobody is offered something that would answer 404.
 * With both on, phone comes first, the way every account signed in before
 * email existed, and email is one press away.
 *
 * Pure, so it can be tested without rendering anything.
 */

import type { AuthMethods } from './api'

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
  if (methods.phone && methods.email) return { show: chosen, other: chosen === 'phone' ? 'email' : 'phone' }
  return { show: methods.email ? 'email' : 'phone', other: null }
}
