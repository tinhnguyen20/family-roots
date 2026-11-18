/**
 * The photo address: what a person's photo field holds when they have a photo.
 *
 * It is a path relative to the API root, `/trees/<treeId>/photos/<photoId>`, in
 * the shape `apiFetch` paths take, with no host and no scheme
 * (docs/specs/person-photos.md, "The photo address").
 *
 * The client never trusts the field. It comes out of the live document, which
 * is not a trust boundary: it holds whatever was written before the server
 * checked it (free-text links to anywhere) and whatever the socket accepted.
 * So nothing puts a photo field in an image's source without asking this module
 * first, and anything it does not recognise reads as no photo. The server
 * accepts exactly the same shape (PHOTO_ADDRESS in server/src/lib/validation.ts):
 * written twice on purpose, like the password rules; change one, change the other.
 *
 * Plain TypeScript: no React, no fetch.
 */

/** The one shape both sides accept, and nothing else. */
const ADDRESS = /^\/trees\/([A-Za-z0-9_-]{1,64})\/photos\/([A-Za-z0-9_-]{1,64})$/

/**
 * The address in `value` when it is one and names the tree being viewed, else
 * null. Another tree's photo, a full URL and anything that is not a string are
 * all null, which every caller draws as no photo.
 */
export function photoAddressFor(value: unknown, treeId: string): string | null {
  if (typeof value !== 'string') return null
  const match = ADDRESS.exec(value)
  if (!match || match[1] !== treeId) return null
  return value
}
