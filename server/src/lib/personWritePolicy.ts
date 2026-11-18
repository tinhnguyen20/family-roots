import { atLeast, type AccessRole } from './memberPolicy.js'

/**
 * Who may write which fields of a person. Pure, like memberPolicy: the route
 * looks up the caller's role and whether this is the person they marked as
 * themselves, and this decides.
 *
 * An editor and above may write anything. Below that, the one write allowed is
 * the photo alone, on the caller's own person: a mark lets a viewer put their
 * face up, never rewrite their dates or anything else about them
 * (docs/specs/person-photos.md, "Permissions").
 */
export function mayWritePerson(input: { role: AccessRole; ownPerson: boolean; fields: readonly string[] }): boolean {
  if (atLeast(input.role, 'EDITOR')) return true
  return input.ownPerson && input.fields.length === 1 && input.fields[0] === 'photoUrl'
}
