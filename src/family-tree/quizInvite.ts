/**
 * What "Quiz them when they join" tells the person making the link: the one
 * line under the choice, saying what the quiz will ask whoever joins by it
 * (docs/specs/quiz-link.md, "Making the link (client)").
 *
 * Worded for the role the link grants, by asking ./permissions whether that
 * role may edit people: the quiz's birthday pages change dates, so only a role
 * that may write them is asked them. Everyone is asked who they are and for a
 * photo of themselves, which any role may give. Never by comparing role names.
 *
 * Plain TypeScript: no React.
 */

import { can, type Role } from './permissions'

export function quizInviteLine(role: Role): string {
  return can(role, 'editPerson')
    ? "They'll be asked who they are, for a photo, and to check some birthdays."
    : "They'll be asked who they are, and for a photo."
}
