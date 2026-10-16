import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthUser } from './api'
import { setAuthChangeListener, refreshSession } from './api'
import {
  confirmOtp,
  devLogin as devLoginRequest,
  logout as logoutRequest,
  requestOtp,
  updateDisplayName as updateDisplayNameRequest,
} from './authApi'
import { AuthContext, type AuthContextValue } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    setAuthChangeListener((u) => {
      setUser(u)
      setStatus(u ? 'authenticated' : 'unauthenticated')
    })
    refreshSession().then((u) => {
      setUser(u)
      setStatus(u ? 'authenticated' : 'unauthenticated')
    })
    return () => setAuthChangeListener(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      requestOtp,
      confirmOtp: async (phone, code) => {
        const u = await confirmOtp(phone, code)
        setUser(u)
        setStatus('authenticated')
        return u
      },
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
            setUser(u)
            setStatus('authenticated')
            return u
          }
        : undefined,
    }),
    [status, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
