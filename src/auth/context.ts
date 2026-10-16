import { createContext } from 'react'
import type { AuthUser } from './api'

export interface AuthContextValue {
  status: 'loading' | 'authenticated' | 'unauthenticated'
  user: AuthUser | null
  requestOtp: (phone: string) => Promise<void>
  confirmOtp: (phone: string, code: string) => Promise<AuthUser>
  logout: () => Promise<void>
  /** Renames the signed-in account. Resolves with the stored (trimmed) name. */
  updateDisplayName: (name: string) => Promise<AuthUser>
  /** DEV only: signs in as the test user with this key from test-users.json. */
  devLogin: ((key: string) => Promise<AuthUser>) | undefined
}

export const AuthContext = createContext<AuthContextValue | null>(null)
