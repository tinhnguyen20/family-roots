import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { validateEmail } from '../auth/email'
import { emailFormFailure } from '../auth/emailForm'
import { pressable } from './pressable'

interface ForgotPasswordProps {
  /** The address from the sign-in form, so it need not be typed twice. */
  initialEmail: string
  /** Back to the sign-in form, carrying the address as it now stands. */
  onBack: (email: string) => void
}

/**
 * "forgot password?": asks for a reset link. The reply is the same whether or
 * not the address has an account, so this page cannot be used to find out who
 * is on the app. Only a malformed address or a limit is ever refused.
 */
export function ForgotPassword({ initialEmail, onBack }: ForgotPasswordProps) {
  const auth = useAuth()
  const [email, setEmail] = useState(initialEmail)
  const [pending, setPending] = useState(false)
  /** The address the link was asked for, as sent; null until then. */
  const [sent, setSent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const address = validateEmail(email)
    if (!address.ok) {
      setError(address.error)
      return
    }
    setError(null)
    setPending(true)
    try {
      await auth.requestPasswordReset(address.email)
      setSent(address.email)
    } catch (err) {
      setError(emailFormFailure(err).message)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 400 }}>
        <div className="ft-back" {...pressable(() => onBack(email))}>
          ← back
        </div>
        <h3 className="ft-title" style={{ margin: '0 0 4px' }}>
          Forgot password?
        </h3>
        {sent ? (
          <>
            <p className="ft-note" role="status" data-testid="forgot-sent" style={{ margin: '14px 0 0' }}>
              if an account uses this address, a link is on its way
            </p>
            <p className="ft-sub" style={{ marginTop: 6 }}>
              {sent}
            </p>
            <div className="ft-link-underline" {...pressable(() => onBack(email))}>
              back to sign in
            </div>
          </>
        ) : (
          <form className="ft-email-form" onSubmit={submit} noValidate>
            <p className="ft-sub" style={{ margin: '0 0 24px' }}>
              we'll email you a link to set a new one
            </p>
            <label className="ft-label" htmlFor="ft-forgot-email">
              EMAIL
            </label>
            <input
              id="ft-forgot-email"
              className="ft-input ft-input--mono ft-auth-input"
              data-testid="forgot-email-input"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error && (
              <p className="ft-error ft-auth-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="ft-button ft-auth-submit" style={{ opacity: pending ? 0.6 : 1 }}>
              {pending ? 'Sending…' : 'Send link →'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
