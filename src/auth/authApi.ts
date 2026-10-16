import { apiFetch, setAccessToken, type AuthUser } from './api'

export function requestOtp(phone: string): Promise<void> {
  return apiFetch('/auth/otp/start', { method: 'POST', body: JSON.stringify({ phone }) })
}

export async function confirmOtp(phone: string, code: string): Promise<AuthUser> {
  const data = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/otp/check', {
    method: 'POST',
    body: JSON.stringify({ phone, code }),
  })
  setAccessToken(data.accessToken)
  return data.user
}

export async function devLogin(key?: string): Promise<AuthUser> {
  const data = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/dev-login', {
    method: 'POST',
    body: JSON.stringify({ key }),
  })
  setAccessToken(data.accessToken)
  return data.user
}

/**
 * Renames the signed-in account. Resolves with the stored name, which is the
 * trimmed one, not necessarily the string that was passed in.
 *
 * No setAccessToken: the JWT carries only { sub, phone }, so the token in flight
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
