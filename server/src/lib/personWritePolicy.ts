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

/**
 * Who may upload a photo to a tree. An upload is not tied to a person yet, so this
 * only asks whether the caller could put a photo on anyone; attaching it, through
 * mayWritePerson, is where "only your own" holds. Editors and above may; below that,
 * only a member who has said which person they are.
 */
export function mayUploadPhoto(input: { role: AccessRole; hasPerson: boolean }): boolean {
  return atLeast(input.role, 'EDITOR') || input.hasPerson
}
