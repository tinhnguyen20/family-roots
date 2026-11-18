/**
 * What a person's entry offers about "This is me" (docs/specs/person-photos.md,
 * '"This is me" in the entry').
 *
 *  - 'this-is-me': nobody has marked this person; the member may say it is them,
 *    which moves their mark here if it was on someone else.
 *  - 'this-is-you': the member marked this person. The entry says so and offers
 *    "This isn't me".
 *  - 'nothing': someone else has marked them, or the member may not mark
 *    themselves at all. Nothing is offered and nothing is said: who has marked
 *    whom is between a member and the admins.
 *
 * Plain TypeScript: no React.
 */

export type SelfMarkOffer = 'this-is-me' | 'this-is-you' | 'nothing'

export interface SelfMarkQuestion {
  personId: string
  /** The person this member has marked, or null. */
  myPersonId: string | null
  /** The people other members have marked, without saying by whom. */
  takenPersonIds: readonly string[]
  /** Whether the member's role holds `markSelf` (./permissions). Every role does today. */
  mayMark?: boolean
}

export function selfMarkOffer({ personId, myPersonId, takenPersonIds, mayMark = true }: SelfMarkQuestion): SelfMarkOffer {
  if (!mayMark) return 'nothing'
  if (personId === myPersonId) return 'this-is-you'
  if (takenPersonIds.includes(personId)) return 'nothing'
  return 'this-is-me'
}
