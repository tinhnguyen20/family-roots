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

import type { Marks } from './types'

export type SelfMarkOffer = 'this-is-me' | 'this-is-you' | 'nothing'

export interface SelfMarkQuestion {
  personId: string
  marks: Marks
  /** Whether the member's role holds `markSelf` (./permissions). Every role does today. */
  mayMark?: boolean
}

export function selfMarkOffer({ personId, marks, mayMark = true }: SelfMarkQuestion): SelfMarkOffer {
  if (!mayMark) return 'nothing'
  if (personId === marks.mine) return 'this-is-you'
  if (marks.taken.includes(personId)) return 'nothing'
  return 'this-is-me'
}
