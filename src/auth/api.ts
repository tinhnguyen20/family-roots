const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

/** The `user` the server answers with: serializeUser in server/src/lib/userView.ts. */
export interface AuthUser {
  id: string
  /**
   * Never null: every route that mints or restores a session fills a missing
   * name with a generated one (ensureDisplayName in server/src/lib/session.ts).
   * A TreeMember's name is still nullable — that account may not have signed in
   * since — so the two are not the same type.
   */
  name: string
  /** Null for an account that signs in only by email. */
  phone: string | null
  /** Null for an account that signs in only by phone. */
  email: string | null
  emailConfirmed: boolean
  /**
   * ISO date-time when this account and the trees it started are deleted unless
   * it confirms first. Non-null is the one test for "unconfirmed": nothing
   * works it out from the fields above.
   */
  confirmBy: string | null
}

/** Which sign-in methods the server has on: GET /api/auth/methods. */
export interface AuthMethods {
  phone: boolean
  email: boolean
}

/** What a failed response's JSON body may say beyond its `error`. */
export interface ApiErrorDetail {
  /** Why a 400 refused: a photo upload's refusal code, spelled as the server spells it. */
  code?: string
  /** When to try again, from a 429's or 503's body (never the header, which another origin hides). */
  retryAfterSeconds?: number
}

export class ApiError extends Error {
  status: number
  code?: string
  retryAfterSeconds?: number
  constructor(status: number, message: string, detail: ApiErrorDetail = {}) {
    super(message)
    this.status = status
    if (detail.code !== undefined) this.code = detail.code
    if (detail.retryAfterSeconds !== undefined) this.retryAfterSeconds = detail.retryAfterSeconds
  }
}

/** An ApiError out of a failed response, reading what its body says when it is JSON. */
async function errorFrom(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  const message = typeof body?.error === 'string' ? body.error : res.statusText
  return new ApiError(res.status, message, {
    ...(typeof body?.code === 'string' ? { code: body.code } : {}),
    ...(typeof body?.retryAfterSeconds === 'number' ? { retryAfterSeconds: body.retryAfterSeconds } : {}),
  })
}

/** Why the last session ended on its own. Signing out yourself is not a reason. */
export type SessionEndReason = 'expired'

let accessToken: string | null = null
let onAuthChange: ((user: AuthUser | null, reason?: SessionEndReason) => void) | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null
/** When the session ends, in ms: the `expiresAt` of the last response that started or renewed it. */
let sessionEnd: number | null = null
let endTimer: ReturnType<typeof setTimeout> | null = null

/** setTimeout's ceiling. A longer delay overflows and fires at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1

function scheduleProactiveRefresh(token: string) {
  if (refreshTimer) clearTimeout(refreshTimer)
  try {
    const exp = (JSON.parse(atob(token.split('.')[1])) as { exp: number }).exp * 1000
    // A token that already runs to the session end is the last one: renewing
    // it could not get a later one, and must not be tried past the end.
    if (sessionEnd !== null && exp >= sessionEnd) return
    const delay = exp - Date.now() - 5 * 60 * 1000 // 5 min before expiry
    if (delay > 0 && delay <= MAX_TIMEOUT_MS) {
      // A failure here is a network one; the next request's 401 renews instead.
      refreshTimer = setTimeout(() => void refreshSession().catch(() => {}), delay)
    }
  } catch {
    // malformed token — reactive refresh on 401 will cover it
  }
}

export function setAccessToken(token: string | null) {
  if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null }
  accessToken = token
  if (token) scheduleProactiveRefresh(token)
}

export function getAccessToken(): string | null {
  return accessToken
}

/** Signs out on the spot, as the server would on the next request, once the session's end has come. */
function checkSessionEnd() {
  if (sessionEnd === null || Date.now() < sessionEnd) return
  setSessionEnd(null)
  setAccessToken(null)
  onAuthChange?.(null, 'expired')
}

/**
 * Remembers when the session ends (an ISO timestamp, or null when signed out)
 * and signs out at that moment. Set before the access token, so the proactive
 * renewal can be kept inside it. A value that is missing or unreadable, or too
 * far out for a timer, schedules nothing: the server's refusals still end it.
 */
export function setSessionEnd(expiresAt: string | null | undefined) {
  if (endTimer) { clearTimeout(endTimer); endTimer = null }
  const at = expiresAt ? Date.parse(expiresAt) : NaN
  sessionEnd = Number.isFinite(at) ? at : null
  if (sessionEnd === null) return
  const delay = sessionEnd - Date.now()
  if (delay <= 0) checkSessionEnd()
  else if (delay <= MAX_TIMEOUT_MS) endTimer = setTimeout(checkSessionEnd, delay)
}

// Timers stand still while a laptop sleeps, so the end is checked again as
// soon as the tab is looked at.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkSessionEnd()
  })
}

export function setAuthChangeListener(listener: ((user: AuthUser | null, reason?: SessionEndReason) => void) | null) {
  onAuthChange = listener
}

// Raw fetch (not apiFetch) so refreshing the token never itself triggers a refresh loop.
let refreshInFlight: Promise<AuthUser | null> | null = null

export function refreshSession(): Promise<AuthUser | null> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

/**
 * Renewal, one tab at a time across the browser. Renewal rotates the cookie, so
 * a tab that waited its turn sends the successor the tab before it received and
 * renews cleanly. Without Web Locks, each tab still sends one renewal at a time.
 */
const REFRESH_LOCK = 'family-roots:refresh'

function oneTabAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  return locks ? locks.request(REFRESH_LOCK, fn) : fn()
}

async function doRefresh(): Promise<AuthUser | null> {
  let res: Response
  try {
    res = await oneTabAtATime(() => fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' }))
  } catch (err) {
    // The server never saw it, so the cookie is as it was. On load that means
    // signed out for this page load only, rather than loading forever; once
    // signed in, the request that needed a token fails with the network.
    if (accessToken !== null) throw err
    onAuthChange?.(null)
    return null
  }
  if (!res.ok) {
    setSessionEnd(null)
    setAccessToken(null)
    onAuthChange?.(null)
    return null
  }
  const data = (await res.json()) as { accessToken: string; user: AuthUser; expiresAt?: string }
  setSessionEnd(data.expiresAt)
  setAccessToken(data.accessToken)
  onAuthChange?.(data.user)
  return data.user
}

/**
 * One authenticated request, retried once with a refreshed token after a 401.
 * Rejects with an ApiError for anything but a 2xx.
 *
 * A string body is JSON. Any other body (a Blob) is sent with its own type: a
 * Blob's type is what fetch puts in Content-Type when nothing here overrides it.
 * No `cache` mode is set, so a GET goes through the browser's HTTP cache, which
 * is what keeps a photo seen yesterday from costing a request today.
 */
async function send(path: string, init: RequestInit): Promise<Response> {
  const run = (token: string | null) =>
    fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    })

  let res = await run(accessToken)
  if (res.status === 401 && accessToken !== null) {
    await refreshSession()
    res = await run(accessToken)
  }

  if (!res.ok) throw await errorFrom(res)
  return res
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await send(path, init)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/**
 * The bytes at an API path, such as a photo address, read with the signed-in
 * person's credentials. An image tag cannot send the bearer header, so photos
 * are fetched with this and shown from what it returns.
 */
export async function apiFetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const res = await send(path, init)
  return res.blob()
}
