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

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let accessToken: string | null = null
let onAuthChange: ((user: AuthUser | null) => void) | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null

function scheduleProactiveRefresh(token: string) {
  if (refreshTimer) clearTimeout(refreshTimer)
  try {
    const exp = JSON.parse(atob(token.split('.')[1])).exp as number
    const delay = exp * 1000 - Date.now() - 5 * 60 * 1000 // 5 min before expiry
    if (delay > 0) refreshTimer = setTimeout(() => void refreshSession(), delay)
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

export function setAuthChangeListener(listener: ((user: AuthUser | null) => void) | null) {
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

async function doRefresh(): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
  if (!res.ok) {
    setAccessToken(null)
    onAuthChange?.(null)
    return null
  }
  const data = (await res.json()) as { accessToken: string; user: AuthUser }
  setAccessToken(data.accessToken)
  onAuthChange?.(data.user)
  return data.user
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const run = (token: string | null) =>
    fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    })

  let res = await run(accessToken)
  if (res.status === 401 && accessToken !== null) {
    await refreshSession()
    res = await run(accessToken)
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.error ?? res.statusText)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
