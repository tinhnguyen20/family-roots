import { createContext } from 'react'
import type { AuthUser, SessionEndReason } from './api'

export interface AuthContextValue {
  status: 'loading' | 'authenticated' | 'unauthenticated'
  user: AuthUser | null
  /**
   * Why the last session ended on its own: 'expired' once its 72 hours ran
   * out. Null otherwise, including after signing out yourself; the next
   * sign-in clears it.
   */
  endReason: SessionEndReason | null
  requestOtp: (phone: string) => Promise<void>
  confirmOtp: (phone: string, code: string) => Promise<AuthUser>
  /** Creates an email account and signs in to it, unconfirmed. */
  signUpWithEmail: (email: string, password: string) => Promise<AuthUser>
  signInWithEmail: (email: string, password: string) => Promise<AuthUser>
  /** Resolves the same whether or not the address has an account. */
  requestPasswordReset: (email: string) => Promise<void>
  /** Spends a confirmation link. Signs nobody in; refreshUser picks up the change. */
  confirmEmail: (token: string) => Promise<void>
  /** Spends a reset link on a new password and signs in to that account. */
  resetPassword: (token: string, password: string) => Promise<AuthUser>
  /** Mails the unconfirmed account a fresh confirmation link. */
  resendConfirmation: () => Promise<void>
  /** Corrects an unconfirmed address, mails a link there, and takes on the account it returns. */
  correctEmail: (email: string) => Promise<AuthUser>
  /** Adds an email and password to an account without one, and takes on the account it returns. */
  addEmail: (email: string, password: string) => Promise<AuthUser>
  /** Adds the number a code was sent to, to an account without one, and takes on the account it returns. */
  addPhone: (phone: string, code: string) => Promise<AuthUser>
  /** Changes the password. Every other device is signed out; this one stays. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  /**
   * The one way into "signed in", with the user a session route answered
   * (authApi's startSession hands it back). Every method ends here.
   */
  adopt: (user: AuthUser) => void
  /**
   * Reloads the signed-in account from the server, e.g. after its email was
   * confirmed on this or another device. Resolves with null, and signs out,
   * when there is no session to reload.
   */
  refreshUser: () => Promise<AuthUser | null>
  logout: () => Promise<void>
  /** Renames the signed-in account. Resolves with the stored (trimmed) name. */
  updateDisplayName: (name: string) => Promise<AuthUser>
  /** DEV only: signs in as the test user with this key from test-users.json. */
  devLogin: ((key: string) => Promise<AuthUser>) | undefined
}

export const AuthContext = createContext<AuthContextValue | null>(null)
