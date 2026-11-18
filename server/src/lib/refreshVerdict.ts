/**
 * What a renewal does with the refresh token it was handed. Pure, so its edges
 * are tested without a database; lib/session.ts reads the rows and acts on it.
 *
 * - `renew`: live, so it is rotated.
 * - `race`: rotated moments ago while its session goes on, which is what a
 *   second tab or a retried request looks like. Refused, but the cookie is left
 *   alone: the browser already holds the successor.
 * - `reuse`: rotated longer ago than that while its session goes on. Someone
 *   is replaying an old token, so the whole session is revoked.
 * - `refuse`: unknown, past its session's end, or from a session nothing is
 *   live in any more (signed out, or a password change elsewhere).
 */
export type RefreshVerdict = 'renew' | 'race' | 'reuse' | 'refuse'

export function refreshVerdict(
  token: { expiresAt: Date; revokedAt: Date | null } | null,
  /** Unrevoked, unexpired tokens in the same session at `now`. Read only for a revoked token. */
  liveInSession: number,
  now: Date,
  graceMs: number,
): RefreshVerdict {
  if (!token || token.expiresAt.getTime() <= now.getTime()) return 'refuse'
  if (!token.revokedAt) return 'renew'
  if (liveInSession === 0) return 'refuse'
  return now.getTime() - token.revokedAt.getTime() < graceMs ? 'race' : 'reuse'
}
