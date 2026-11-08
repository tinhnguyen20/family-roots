/**
 * What the live connection does after its socket closes, or after asking for a
 * ticket to open one fails.
 *
 * y-websocket would reconnect on its own, on every close, whatever the code, and
 * with the URL it already has. That URL now carries a one-time ticket, spent the
 * moment the socket opened, so its reconnects could never succeed. useYjsSync
 * takes reconnecting over, and this decides each step of it. Pure, so the two
 * things that matter are tested without a socket: that a final answer is final,
 * and that a server which keeps accepting and then closing is not hammered.
 */

/** The access token that opened the socket expired. A fresh ticket fixes it. */
export const CLOSE_SESSION_EXPIRED = 4001
/** No such tree for this person: deleted, or never theirs. Final. */
export const CLOSE_TREE_UNAVAILABLE = 4003
/** This person was removed from the tree. Final. */
export const CLOSE_ACCESS_REVOKED = 4004

const MIN_BACKOFF_MS = 250
const MAX_BACKOFF_MS = 10_000

/**
 * How long a socket has to stay up before its close stops counting as a failure.
 * The server answers a socket it accepts and then refuses with a close, so going
 * by "it opened" alone would reset the backoff on every attempt and reconnect as
 * fast as the server could refuse.
 */
export const STABLE_AFTER_MS = 10_000

export type NextStep =
  | { kind: 'gone' }
  | { kind: 'removed' }
  | { kind: 'reconnect'; delayMs: number; failures: number }

function reconnect(failures: number): NextStep {
  return { kind: 'reconnect', delayMs: Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** (failures - 1)), failures }
}

/**
 * After a close. `code` is null when the provider closed the socket itself, as
 * it does when the server goes quiet. `failures` counts the closes since the
 * last socket that stayed up.
 */
export function afterClose(code: number | null, failures: number, openForMs: number): NextStep {
  if (code === CLOSE_TREE_UNAVAILABLE) return { kind: 'gone' }
  if (code === CLOSE_ACCESS_REVOKED) return { kind: 'removed' }
  return reconnect((openForMs >= STABLE_AFTER_MS ? 0 : failures) + 1)
}

/**
 * After asking for a ticket failed. `status` is the HTTP status, or null when
 * the request never got an answer. A 404 is the server saying this tree is not
 * this person's any more, which is as final as a 4003.
 */
export function afterTicketFailed(status: number | null, failures: number): NextStep {
  if (status === 404) return { kind: 'gone' }
  return reconnect(failures + 1)
}
