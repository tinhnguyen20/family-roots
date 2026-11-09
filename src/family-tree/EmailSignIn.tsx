import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { checkEmailForm, emailFormFailure, passwordHint, type EmailFormFailure, type EmailFormMode } from '../auth/emailForm'
import { pressable } from './pressable'

interface EmailSignInProps {
  /** The address to start with, e.g. the one typed before going to "forgot password?". */
  initialEmail: string
  onSignedIn: () => void
  /** Opens the forgot page with the address as it stands. */
  onForgot: (email: string) => void
}

/**
 * The email method on the sign-in screen: one form that either signs in to an
 * account or creates one. A real <form>, so Enter submits and a password
 * manager knows what it is looking at: it offers to fill on "sign in" and to
 * generate and save on "create account".
 */
export function EmailSignIn({ initialEmail, onSignedIn, onForgot }: EmailSignInProps) {
  const auth = useAuth()
  const [mode, setMode] = useState<EmailFormMode>('sign-in')
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<EmailFormFailure | null>(null)

  const creating = mode === 'create'
  const hint = passwordHint(mode, password)

  // The address and the password stay: someone told their address is taken
  // most likely typed the password that goes with it.
  const switchTo = (next: EmailFormMode) => {
    setMode(next)
    setFailure(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const check = checkEmailForm(mode, email, password)
    if (!check.ok) {
      setFailure({ message: check.error, offerSignIn: false })
      return
    }
    setFailure(null)
    setPending(true)
    try {
      await (creating ? auth.signUpWithEmail : auth.signInWithEmail)(check.email, check.password)
      onSignedIn()
    } catch (err) {
      setFailure(emailFormFailure(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="ft-email-form" onSubmit={submit} noValidate>
      <h3 className="ft-title" style={{ margin: '0 0 4px' }}>
        {creating ? 'Create account' : 'Sign in'}
      </h3>
      <p className="ft-sub" style={{ margin: '0 0 24px' }}>
        {creating ? 'with your email and a new password' : 'with your email and password'}
      </p>

      <label className="ft-label" htmlFor="ft-email-input">
        EMAIL
      </label>
      <input
        id="ft-email-input"
        className="ft-input ft-input--mono ft-auth-input"
        data-testid="email-input"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <label className="ft-label" htmlFor="ft-password-input">
        PASSWORD
      </label>
      {/* The frame is on the wrapper, like the phone number's, so "show" sits
          inside the box it belongs to and the two turn gold together. */}
      <div className="ft-password-field">
        <input
          id="ft-password-input"
          className="ft-password-input ft-input--mono ft-auth-input"
          data-testid="password-input"
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete={creating ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={hint ? 'ft-password-hint' : undefined}
        />
        {/* A toggle, so its name stays put and aria-pressed says which way it is. */}
        <div className="ft-password-show" aria-pressed={shown} aria-label="show password" {...pressable(() => setShown(!shown))}>
          show
        </div>
      </div>
      {hint && (
        <p id="ft-password-hint" className="ft-sub ft-password-hint">
          {hint}
        </p>
      )}

      {failure && (
        <p className="ft-error ft-auth-error" role="alert" data-testid="email-form-error">
          {failure.message}
        </p>
      )}
      {failure?.offerSignIn && (
        <div className="ft-auth-offers">
          <div className="ft-link-underline" {...pressable(() => switchTo('sign-in'))}>
            sign in
          </div>
          <div className="ft-link-underline" {...pressable(() => onForgot(email))}>
            forgot password?
          </div>
        </div>
      )}

      <button type="submit" className="ft-button ft-auth-submit" style={{ opacity: pending ? 0.6 : 1 }}>
        {pending ? (creating ? 'Creating…' : 'Signing in…') : creating ? 'Create account →' : 'Sign in →'}
      </button>

      {!creating && (
        <div className="ft-link-underline" {...pressable(() => onForgot(email))}>
          forgot password?
        </div>
      )}
      <div className="ft-link-underline" {...pressable(() => switchTo(creating ? 'sign-in' : 'create'))}>
        {creating ? 'have an account? sign in' : 'new here? create account'}
      </div>
    </form>
  )
}
