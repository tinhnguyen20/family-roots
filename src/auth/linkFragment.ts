/**
 * Reading a confirmation or reset link when the app opens on one.
 *
 * The emails link to `/#confirm=<token>` and `/#reset=<token>`. The token rides
 * in the fragment, which a browser never sends to a server, so it stays out of
 * access logs and Referer headers.
 *
 * The browser objects are handed in rather than named here, so this runs under
 * `node --test`, where there is no `window`. In the app, `window` itself is
 * both: `takeLinkFromFragment(window)`.
 */

export type EmailLinkKind = 'confirm' | 'reset'

export interface EmailLink {
  kind: EmailLinkKind
  token: string
}

/** The parts of `window.location` this reads. */
export interface LinkLocation {
  readonly pathname: string
  readonly search: string
  readonly hash: string
}

/** The parts of `window.history` this uses. */
export interface LinkHistory {
  readonly state: unknown
  replaceState(data: unknown, unused: string, url?: string | URL | null): void
}

const LINK = /^#(confirm|reset)=(.*)$/

/**
 * The link the address bar holds, or null. Taking it removes the fragment from
 * the address bar and from this history entry, so the token is not left on
 * screen, in the back button or in a bookmark. The path and query stay as they
 * were, so a `?join=` invite waiting beside it still works.
 *
 * Any fragment that names one of the two links is cleared, even with its token
 * missing. Whatever follows the `=` is the token, unjudged: a mangled one goes
 * to the server and comes back as "this link has expired or was already used",
 * which tells the person more than landing on the front page would. A fragment
 * that is not a link is left where it is.
 */
export function takeLinkFromFragment({ location, history }: { location: LinkLocation; history: LinkHistory }): EmailLink | null {
  const m = LINK.exec(location.hash)
  if (!m) return null
  history.replaceState(history.state, '', location.pathname + location.search)
  const token = m[2]
  return token === '' ? null : { kind: m[1] as EmailLinkKind, token }
}
