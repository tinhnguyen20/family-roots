import { useEffect, useState } from 'react'
import type { AuthMethods } from './api'
import { getAuthMethods } from './authApi'

/**
 * What to offer when the server cannot be asked: phone, the way every
 * deployment signed in before the setting existed.
 */
export const FALLBACK_METHODS: AuthMethods = { phone: true, email: false }

// The setting changes only with a server restart, so one answer serves every
// screen that asks, and a screen opened again draws at once.
let known: AuthMethods | null = null

/**
 * Which sign-in methods the server has on. Null while it is being asked; if
 * asking fails, FALLBACK_METHODS. A failure is not remembered, so the next
 * screen to mount asks again.
 */
export function useAuthMethods(): AuthMethods | null {
  const [methods, setMethods] = useState<AuthMethods | null>(known)

  useEffect(() => {
    if (known) return
    let live = true
    getAuthMethods()
      .then((m) => {
        known = m
        if (live) setMethods(m)
      })
      .catch(() => {
        if (live) setMethods(FALLBACK_METHODS)
      })
    return () => {
      live = false
    }
  }, [])

  return methods
}
