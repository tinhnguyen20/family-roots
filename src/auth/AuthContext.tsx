import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthUser, SessionEndReason } from './api'
import { setAuthChangeListener, refreshSession } from './api'
import {
  addEmail,
  addPhone,
  changePassword,
  confirmEmail,
  confirmOtp,
  correctEmail,
  devLogin as devLoginRequest,
  logout as logoutRequest,
  requestOtp,
  requestPasswordReset,
  resendConfirmation,
  resetPassword,
  signInWithEmail,
  signUpWithEmail,
  updateDisplayName as updateDisplayNameRequest,
} from './authApi'
import { AuthContext, type AuthContextValue } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [endReason, setEndReason] = useState<SessionEndReason | null>(null)

  useEffect(() => {
    setAuthChangeListener((u, reason) => {
      setUser(u)
      setStatus(u ? 'authenticated' : 'unauthenticated')
      if (u) setEndReason(null)
      else if (reason) setEndReason(reason)
    })
    refreshSession().then((u) => {
      setUser(u)
      setStatus(u ? 'authenticated' : 'unauthenticated')
    })
    return () => setAuthChangeListener(null)
  }, [])

  const adopt = useCallback((u: AuthUser) => {
    setUser(u)
    setStatus('authenticated')
    setEndReason(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      endReason,
      requestOtp,
      confirmOtp: async (phone, code) => {
        const u = await confirmOtp(phone, code)
        adopt(u)
        return u
      },
      signUpWithEmail: async (email, password) => {
        const u = await signUpWithEmail(email, password)
        adopt(u)
        return u
      },
      signInWithEmail: async (email, password) => {
        const u = await signInWithEmail(email, password)
        adopt(u)
        return u
      },
      requestPasswordReset,
      confirmEmail,
      resetPassword: async (token, password) => {
        const u = await resetPassword(token, password)
        adopt(u)
        return u
      },
      resendConfirmation,
      // The address on the note, and in the account area, is auth.user's.
      correctEmail: async (email) => {
        const u = await correctEmail(email)
        adopt(u)
        return u
      },
      // Neither issues a new session: the token in flight carries only { sub }.
      addEmail: async (email, password) => {
        const u = await addEmail(email, password)
        adopt(u)
        return u
      },
      addPhone: async (phone, code) => {
        const u = await addPhone(phone, code)
        adopt(u)
        return u
      },
      changePassword,
      adopt,
      // refreshSession reports what it finds through the listener above, so the
      // user (or its absence) lands in state on its own.
      refreshUser: refreshSession,
      // setUser is private to this provider, so a rename has to land here to be
      // seen by anything reading auth.user — including the awareness publisher.
      updateDisplayName: async (name) => {
        const u = await updateDisplayNameRequest(name)
        setUser(u)
        return u
      },
      logout: async () => {
        await logoutRequest()
        setUser(null)
        setStatus('unauthenticated')
      },
      devLogin: import.meta.env.DEV
        ? async (key: string) => {
            const u = await devLoginRequest(key)
            adopt(u)
            return u
          }
        : undefined,
    }),
    [status, user, endReason, adopt],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
