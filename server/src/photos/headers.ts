/**
 * What a photo read answers with (docs/specs/person-photos.md, "Read a photo").
 *
 * - Always a JPEG, typed by the server and never from anything stored about the upload,
 *   with no sniffing, a policy that allows nothing and sandboxes the response, and
 *   inline disposition: a photo can never be treated as a page or a script.
 * - Cached privately and for good. A new upload always gets a new address, so there is
 *   nothing to revalidate: no ETag, no Last-Modified.
 * - No Vary on Authorization. The access token changes at every refresh, and varying on
 *   it would throw away every cached photo each time.
 */
export const PHOTO_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'image/jpeg',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Content-Disposition': 'inline',
  'Cache-Control': 'private, max-age=31536000, immutable',
}

/** A refused read is never cached, so someone who joins the tree later is not served it. */
export const PHOTO_REFUSAL_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
}
