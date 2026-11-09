import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { passwordHint } from '../auth/emailForm'
import { linkPageFailure, type LinkPageFailure } from '../auth/linkPages'
import { checkPasswordLength } from '../auth/password'
import { pressable } from './pressable'

interface ResetPasswordProps {
  /** The token from the `/#reset=` link the app was opened on. */
  token: string
  /** Called once the new password is set and this device is signed in. */
  onSignedIn: () => void
  /** The link is spent: on to "forgot password?" for a new one. */
  onForgot: () => void
  onBack: () => void
}

/**
 * The page a reset link opens: a new password, posted with the token. Nothing
 * happens on the GET that opened it. Once it is set, this device is signed in
 * and carries on as after any sign-in.
 */
export function ResetPassword({ token, onSignedIn, onForgot, onBack }: ResetPasswordProps) {
  const auth = useAuth()
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<LinkPageFailure | null>(null)

  // The rule a new password must meet, while it is not met yet.
  const hint = passwordHint('create', password)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const length = checkPasswordLength(password)
    if (!length.ok) {
      setFailure({ message: length.error, badLink: false })
      return
    }
    setFailure(null)
    setPending(true)
    try {
      await auth.resetPassword(token, password)
      onSignedIn()
    } catch (err) {
      setFailure(linkPageFailure(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 400 }}>
        <div className="ft-back" {...pressable(onBack)}>
          ← back
        </div>
        <h3 className="ft-title" style={{ margin: '0 0 4px' }}>
          New password
        </h3>
        {failure?.badLink ? (
          // A spent link cannot be tried again, so the form goes with it.
          <>
            <p className="ft-error ft-link-page-error" role="alert" data-testid="link-page-error">
              {failure.message}
            </p>
            <p className="ft-sub ft-link-page-how">a reset link works once, for an hour</p>
            <button type="button" className="ft-button ft-auth-submit" onClick={onForgot}>
              Get a new link →
            </button>
          </>
        ) : (
          <form className="ft-email-form" onSubmit={submit} noValidate>
            <p className="ft-sub" style={{ margin: '0 0 24px' }}>
              you'll be signed in once it's set
            </p>
            <label className="ft-label" htmlFor="ft-new-password-input">
              NEW PASSWORD
            </label>
            {/* The frame is on the wrapper, as on the sign-in form, so "show"
                sits inside the box it belongs to. */}
            <div className="ft-password-field">
              <input
                id="ft-new-password-input"
                className="ft-password-input ft-input--mono ft-auth-input"
                data-testid="new-password-input"
                name="new-password"
                type={shown ? 'text' : 'password'}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={hint ? 'ft-new-password-hint' : undefined}
              />
              <div className="ft-password-show" aria-pressed={shown} aria-label="show password" {...pressable(() => setShown(!shown))}>
                show
              </div>
            </div>
            {hint && (
              <p id="ft-new-password-hint" className="ft-sub ft-password-hint">
                {hint}
              </p>
            )}
            {failure && (
              <p className="ft-error ft-auth-error" role="alert" data-testid="link-page-error">
                {failure.message}
              </p>
            )}
            <button type="submit" className="ft-button ft-auth-submit" style={{ opacity: pending ? 0.6 : 1 }}>
              {pending ? 'Saving…' : 'Save password →'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
