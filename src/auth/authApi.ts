import { apiFetch, setAccessToken, type AuthMethods, type AuthUser } from './api'

/** What every route that signs someone in answers, whichever method it was. */
export interface SessionResponse {
  accessToken: string
  user: AuthUser
}

/**
 * The one way a response becomes "signed in": keep its token, hand back its
 * user. Phone, dev-login and the email routes all end here.
 */
export function startSession(data: SessionResponse): AuthUser {
  setAccessToken(data.accessToken)
  return data.user
}

export function getAuthMethods(): Promise<AuthMethods> {
  return apiFetch('/auth/methods')
}

export function requestOtp(phone: string): Promise<void> {
  return apiFetch('/auth/otp/start', { method: 'POST', body: JSON.stringify({ phone }) })
}

export async function confirmOtp(phone: string, code: string): Promise<AuthUser> {
  return startSession(
    await apiFetch<SessionResponse>('/auth/otp/check', {
      method: 'POST',
      body: JSON.stringify({ phone, code }),
    }),
  )
}

/**
 * Creates an unconfirmed account and signs in to it at once, so a tree can be
 * started before the confirmation email is opened. 409 if the address already
 * has an account; 400 with the rule's words for a refused password.
 */
export async function signUpWithEmail(email: string, password: string): Promise<AuthUser> {
  return startSession(
    await apiFetch<SessionResponse>('/auth/email/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  )
}

/** 401 with one generic message for any miss; 429 while the account is paused. */
export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  return startSession(
    await apiFetch<SessionResponse>('/auth/email/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  )
}

/**
 * Asks for a reset link. The server answers the same whether or not the address
 * has an account, so resolving says nothing about who is on the app.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  await apiFetch('/auth/password/forgot', { method: 'POST', body: JSON.stringify({ email }) })
}

export async function devLogin(key?: string): Promise<AuthUser> {
  return startSession(
    await apiFetch<SessionResponse>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),
  )
}

/**
 * Renames the signed-in account. Resolves with the stored name, which is the
 * trimmed one, not necessarily the string that was passed in.
 *
 * No setAccessToken: the JWT carries only { sub }, so the token in flight
 * stays valid across a rename.
 */
export async function updateDisplayName(name: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  })
  return data.user
}

export async function logout(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' })
  setAccessToken(null)
}
