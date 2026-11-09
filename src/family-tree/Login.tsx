import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { ApiError } from '../auth/api'
import { testUsers } from '../auth/testUsers'
import { useAuthMethods } from '../auth/useAuthMethods'
import { signInView, type SignInMethod } from '../auth/signInView'
import { CodeEntry } from './CodeEntry'
import { EmailSignIn } from './EmailSignIn'
import { PhoneField } from './PhoneField'
import { pressable } from './pressable'
import { US, formatNational, validatePhone } from '../auth/phoneNumber'

interface LoginProps {
  onBack: () => void
  onLoggedIn: () => void
  /**
   * Set when coming back from the forgot page: the email form opens again with
   * this address in it. Null opens on the first method, as usual.
   */
  returningEmail: string | null
  /** Opens the forgot page with the address typed so far. */
  onForgot: (email: string) => void
}

export function Login({ onBack, onLoggedIn, returningEmail, onForgot }: LoginProps) {
  const auth = useAuth()
  // Draws only what the server has on; the choice counts only when both are.
  const [chosen, setChosen] = useState<SignInMethod>(returningEmail === null ? 'phone' : 'email')
  const view = signInView(useAuthMethods(), chosen)
  const [step, setStep] = useState<'phone' | 'otp'>('phone')

  // The number is held as the country plus its bare national digits, never as
  // the string on screen: what is displayed carries brackets and dashes, and
  // what the server takes is E.164. validatePhone owns the conversion.
  const [country, setCountry] = useState(US)
  const [digits, setDigits] = useState('')
  // Bumped to empty the code boxes after a wrong code.
  const [codeRound, setCodeRound] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sendCode = async () => {
    const number = validatePhone(digits, country)
    if (!number.ok) {
      setError(number.error)
      return
    }
    setError(null)
    setPending(true)
    try {
      await auth.requestOtp(number.e164)
      setStep('otp')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the code. Check the number and try again.')
    } finally {
      setPending(false)
    }
  }

  const verifyCode = async (code: string) => {
    if (code.length !== 6 || pending) return
    const number = validatePhone(digits, country)
    if (!number.ok) return
    setError(null)
    setPending(true)
    try {
      await auth.confirmOtp(number.e164, code)
      onLoggedIn()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Incorrect or expired code')
      setCodeRound((round) => round + 1)
    } finally {
      setPending(false)
    }
  }

  const coding = view.show === 'phone' && step === 'otp'

  // One press to the other method, under the button of the one drawn.
  const switchLink = (to: SignInMethod) => (
    <div
      className="ft-link-underline"
      data-testid={`use-${to}`}
      {...pressable(() => {
        setError(null)
        setChosen(to)
      })}
    >
      {to === 'email' ? 'use email and password instead' : 'use a phone number instead'}
    </div>
  )

  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 400 }}>
        <div className="ft-back" {...pressable(coding ? () => setStep('phone') : onBack)}>
          ← back
        </div>

        {/* Only the heading until the server says which methods are on, so a
            method that is off never flashes up and vanishes. */}
        {view.show === null && (
          <h3 className="ft-title" style={{ margin: '0 0 24px' }}>
            Sign in
          </h3>
        )}

        {view.show === 'email' && (
          <>
            <EmailSignIn initialEmail={returningEmail ?? ''} onSignedIn={onLoggedIn} onForgot={onForgot} />
            {view.other && switchLink(view.other)}
          </>
        )}

        {view.show === 'phone' && step === 'phone' && (
          <>
            <h3 className="ft-title" style={{ margin: '0 0 4px' }}>
              Sign in
            </h3>
            <p className="ft-sub" style={{ margin: '0 0 24px' }}>
              we'll text you a one-time code
            </p>
            <label className="ft-label" htmlFor="ft-phone-input">
              PHONE NUMBER
            </label>
            <PhoneField
              id="ft-phone-input"
              testId="phone-input"
              country={country}
              digits={digits}
              onCountry={(next) => {
                setCountry(next)
                setError(null)
              }}
              onDigits={setDigits}
              onEnter={() => void sendCode()}
              pending={pending}
            />
            {error && <p style={{ color: '#a23b3b', fontSize: 12, fontFamily: 'var(--ft-mono)' }}>{error}</p>}
            <div className="ft-button" onClick={sendCode} style={{ opacity: pending ? 0.6 : 1 }}>
              {pending ? 'Sending…' : 'Send code →'}
            </div>
            {view.other && switchLink(view.other)}
          </>
        )}

        {coding && (
          <>
            <h3 style={{ margin: '0 0 4px', fontFamily: 'var(--ft-script)', fontSize: 26, color: '#2b2b2b' }}>Enter the code</h3>
            <p style={{ margin: '0 0 24px', fontFamily: 'var(--ft-mono)', fontSize: 11, color: 'var(--ft-ink-soft)' }}>
              sent to +{country.dialCode} {formatNational(digits, country)}
            </p>
            <CodeEntry round={codeRound} onChange={(value) => void verifyCode(value)} />
            {error && (
              <p style={{ color: '#a23b3b', fontSize: 12, fontFamily: 'var(--ft-mono)', marginTop: 10 }}>
                {error}
              </p>
            )}
            <div className="ft-link-underline" onClick={sendCode}>
              Didn't get it? Resend code
            </div>
          </>
        )}

        {/* DEV only, and there whatever methods are on, so local testing never
            waits on a text or an inbox. */}
        {import.meta.env.DEV && !coding && <DevSignIn onSignedIn={onLoggedIn} />}
      </div>
    </div>
  )
}

/** The test-user buttons, one per entry in test-users.json. */
function DevSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const auth = useAuth()
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const signIn = async (key: string) => {
    if (!auth.devLogin) return
    setError(null)
    setPendingKey(key)
    try {
      await auth.devLogin(key)
      onSignedIn()
    } catch (err) {
      // Usually an unseeded database or a missing test-users.json; say so
      // rather than just resetting the button.
      setError(err instanceof ApiError ? err.message : 'Dev sign-in failed. Is the server running and seeded?')
    } finally {
      setPendingKey(null)
    }
  }

  return (
    <>
      {error && (
        <p className="ft-error" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
      {testUsers.map((testUser) => (
        <div
          key={testUser.key}
          className="ft-button"
          data-testid={`dev-login-btn-${testUser.key}`}
          onClick={() => signIn(testUser.key)}
          style={{ opacity: pendingKey === testUser.key ? 0.6 : 1, marginTop: 10, background: '#5a5a5a' }}
        >
          {pendingKey === testUser.key ? 'Signing in…' : `Dev sign-in (${testUser.label})`}
        </div>
      ))}
    </>
  )
}
