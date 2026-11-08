/**
 * Which sign-in methods this server answers: the AUTH_METHODS setting.
 *
 * Pure, and imports no env, so the test suite can run it without a .env file.
 * env.ts calls it at boot, which is what makes a bad value stop the server
 * before it listens.
 */

export type AuthMethod = 'phone' | 'email'

/** Also the body of GET /api/auth/methods. */
export type AuthMethods = Record<AuthMethod, boolean>

const KNOWN: readonly AuthMethod[] = ['phone', 'email']

/**
 * A comma list of `phone` and `email`. Unset is phone only, today's behaviour.
 * Set but empty is refused rather than defaulted: it reads as "switch every
 * method off", and a server nobody can sign in to is a mistake.
 */
export function parseAuthMethods(raw: string | undefined): AuthMethods {
  if (raw === undefined) return { phone: true, email: false }

  const names = raw.split(',').map((s) => s.trim()).filter((s) => s !== '')
  if (names.length === 0) {
    throw new Error(`AUTH_METHODS must name phone, email or both, got: "${raw}"`)
  }
  for (const name of names) {
    if (!KNOWN.includes(name as AuthMethod)) {
      throw new Error(`AUTH_METHODS has an unknown method "${name}": use phone, email or both`)
    }
  }
  return { phone: names.includes('phone'), email: names.includes('email') }
}
