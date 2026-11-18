import { apiFetch, setAccessToken, setSessionEnd, type AuthMethods, type AuthUser } from './api'

/** What every route that signs someone in answers, whichever method it was. */
export interface SessionResponse {
  accessToken: string
  user: AuthUser
  /** ISO time the session ends: 72 hours after sign-in, however often it renews. */
  expiresAt: string
}

/**
 * The one way a response becomes "signed in": keep its token and when the
 * session ends, hand back its user. Phone, dev-login and the email routes all
 * end here.
 */
export function startSession(data: SessionResponse): AuthUser {
  setSessionEnd(data.expiresAt)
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

/**
 * Spends a confirmation link, the token from `/#confirm=`. Needs no session and
 * makes none, so a forwarded link signs nobody in. 400 with one message for a
 * link that has expired, was used, or never was one.
 */
export async function confirmEmail(token: string): Promise<void> {
  await apiFetch('/auth/email/confirm', { method: 'POST', body: JSON.stringify({ token }) })
}

/**
 * Spends a reset link, the token from `/#reset=`, on a new password, and signs
 * in to that account. The server also confirms its email and signs it out
 * everywhere else. 400 with the rule's words for a refused password, or the one
 * message for a spent link.
 */
export async function resetPassword(token: string, password: string): Promise<AuthUser> {
  return startSession(
    await apiFetch<SessionResponse>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
  )
}

/**
 * Mails a fresh confirmation link to the signed-in account's address and voids
 * the earlier ones. 429 within a minute of the last link; 409 once the email is
 * confirmed.
 */
export async function resendConfirmation(): Promise<void> {
  await apiFetch('/auth/me/email/resend', { method: 'POST' })
}

/**
 * Corrects the address of an unconfirmed email and mails a link to the new one.
 * The confirm-by date does not move. Resolves with the account as it now is.
 * 409 if another account has the address or this one is confirmed already.
 */
export async function correctEmail(email: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/auth/me/email', {
    method: 'PATCH',
    body: JSON.stringify({ email }),
  })
  return data.user
}

/**
 * Gives an account with no email, a phone account, an email and a password.
 * Password sign-in works at once; a confirmation link goes to the address, but
 * no confirm-by date is set, since the phone already proves the account.
 * Resolves with the account as it now is. 409 if another account has the
 * address; 400 with the rule's words for a refused password.
 */
export async function addEmail(email: string, password: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/auth/me/email', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  return data.user
}

/**
 * Gives an account with no phone, an email account, the number a code from
 * requestOtp was sent to. Clears the confirm-by date: a proved number is enough
 * to keep the account. Resolves with the account as it now is. 409 if another
 * account uses the number; 400 for a wrong or expired code.
 */
export async function addPhone(phone: string, code: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/auth/me/phone', {
    method: 'POST',
    body: JSON.stringify({ phone, code }),
  })
  return data.user
}

/**
 * Changes the password, given the current one. This device stays signed in
 * (its refresh cookie goes with the request) and every other one is signed out.
 * 403 for a wrong current password, 429 while paused, 400 with the rule's words.
 */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiFetch('/auth/me/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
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
  setSessionEnd(null)
  setAccessToken(null)
}
