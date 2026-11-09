// The token rides in the fragment, never the query string: a browser never sends
// a fragment to any server, so it stays out of access logs and Referer headers.
// The app reads it, removes it from the address bar, and POSTs it; nothing acts
// on a GET, so a mail scanner opening the link cannot use it up.
//
// `origin` is CLIENT_ORIGIN, which already has no trailing slash because CORS
// matches it against the browser's Origin header exactly.

export function confirmLink(origin: string, token: string): string {
  return `${origin}/#confirm=${token}`
}

export function resetLink(origin: string, token: string): string {
  return `${origin}/#reset=${token}`
}
