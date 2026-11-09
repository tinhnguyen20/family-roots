/**
 * The confirm and reset pages an emailed link opens, minus the drawing.
 *
 * Pure, so it can be tested without rendering anything.
 */

import type { Route } from '../family-tree/types'
import type { AuthContextValue } from './context'
import { DID_NOT_GO_THROUGH } from './emailForm'
import type { EmailLink } from './linkFragment'

type AuthStatus = AuthContextValue['status']

// Fixed in docs/specs/email-password-sign-in/README.md, and sent by the server
// from server/src/lib/authCopy.ts. Written twice on purpose: change one, change
// the other.
export const BAD_LINK = 'this link has expired or was already used'

/** The screen the app opens on: the page for the link in the address bar, or the landing. */
export function startRoute(link: EmailLink | null): Route {
  return link ? link.kind : 'landing'
}

/**
 * `read`, run on the first call only; every call answers what that one found.
 *
 * Taking the link clears the address bar, so a second look would find nothing,
 * and strict mode renders the app's first mount twice. Reading through this
 * makes every look see the link the app was opened on.
 */
export function readOnce<T>(read: () => T): () => T {
  let found: { value: T } | null = null
  return () => {
    found ??= { value: read() }
    return found.value
  }
}

/** Where the confirm page sends someone once it has an answer: their trees, or sign in. */
export type ConfirmPageNext = 'trees' | 'sign-in'

/**
 * Confirming needs no session and makes none, so the way on depends on whether
 * this device happens to be signed in. Null while that is still being found
 * out, so neither is offered to someone it is wrong for.
 */
export function confirmPageNext(status: AuthStatus): ConfirmPageNext | null {
  if (status === 'loading') return null
  return status === 'authenticated' ? 'trees' : 'sign-in'
}

/**
 * Under a spent confirmation link: where a new one comes from. Signed out, or
 * not known yet, it starts with signing in, which is right either way.
 */
export function newConfirmLinkHow(next: ConfirmPageNext | null): string {
  const press = 'press “send it again” on your trees page for a new one'
  return next === 'trees' ? press : `sign in, then ${press}`
}

export interface LinkPageFailure {
  message: string
  /** The link is spent or never was one: say how to get a new one, not "try again". */
  badLink: boolean
}

/**
 * What a link page says when its request is refused or fails. Takes whatever
 * was thrown: apiFetch throws an ApiError, which carries the status and the
 * body's `error`.
 */
export function linkPageFailure(err: unknown): LinkPageFailure {
  const status = (err as { status?: unknown } | null)?.status
  // 400 is a spent link or a refused new password, and 429 the limit on link
  // presses: each is interface copy. A spent link and a refused password are
  // both 400 { error }, so only the words tell them apart.
  if ((status === 400 || status === 429) && err instanceof Error && err.message) {
    return { message: err.message, badLink: err.message === BAD_LINK }
  }
  // A fault, a dropped connection, email switched off since the link was sent.
  // The link may still be good, so it is not called spent.
  return { message: DID_NOT_GO_THROUGH, badLink: false }
}
