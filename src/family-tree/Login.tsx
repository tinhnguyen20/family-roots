import { useLayoutEffect, useRef, useState } from 'react'
import { OtpKit } from 'react-otp-kit'
import 'react-otp-kit/dist/index.css'
import { useAuth } from '../auth/useAuth'
import { ApiError } from '../auth/api'
import { testUsers } from '../auth/testUsers'
import { useAuthMethods } from '../auth/useAuthMethods'
import { signInView, type SignInMethod } from '../auth/signInView'
import { EmailSignIn } from './EmailSignIn'
import { pressable } from './pressable'
import {
  COUNTRIES,
  US,
  caretAfterDigits,
  countryFor,
  digitCount,
  formatNational,
  placeholderFor,
  takeNationalDigits,
  validatePhone,
} from '../auth/phoneNumber'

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
  const [otp, setOtp] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The number field rewrites its own value on every keystroke — that is what
  // formatting as you type means — and a rewritten value drops the caret at the
  // end. These two carry the caret across the rewrite, measured in digits,
  // which is the only coordinate the separators cannot shift.
  const phoneRef = useRef<HTMLInputElement>(null)
  const caretDigitsRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const wanted = caretDigitsRef.current
    caretDigitsRef.current = null
    const input = phoneRef.current
    if (wanted === null || !input) return
    const at = caretAfterDigits(input.value, wanted)
    input.setSelectionRange(at, at)
  })

  const phoneChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const caret = input.selectionStart ?? input.value.length
    caretDigitsRef.current = digitCount(input.value.slice(0, caret))
    setDigits(takeNationalDigits(input.value, country, digits))
  }

  /**
   * Backspace and Delete over a separator.
   *
   * The browser would take out the bracket or the dash, which formatNational
   * puts straight back — the value never changes, so React never re-renders,
   * and the caret is left stranded on the wrong side of the punctuation. Taking
   * out the digit the separator is attached to is what the keypress meant.
   */
  const phoneKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      sendCode()
      return
    }
    const back = event.key === 'Backspace'
    if ((!back && event.key !== 'Delete') || pending) return

    const input = event.currentTarget
    const from = input.selectionStart
    const to = input.selectionEnd
    // A selection deletes exactly what is highlighted; only a bare caret has to
    // guess which digit was meant.
    if (from === null || to === null || from !== to) return

    const side = back ? input.value.slice(0, from) : input.value.slice(from)
    if (side.length === 0 || /\d/.test(back ? side.slice(-1) : side.slice(0, 1))) return

    event.preventDefault()
    const before = digitCount(input.value.slice(0, from))
    const cut = back ? before - 1 : before
    if (cut < 0 || cut >= digits.length) return
    caretDigitsRef.current = cut
    setDigits(digits.slice(0, cut) + digits.slice(cut + 1))
  }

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
      setOtp('')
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
            {/* The frame is on the wrapper, like .ft-search-field, so the country
                button and the digits sit inside one box instead of reading as
                two unrelated fields. */}
            <div className="ft-phone-field">
              <div className="ft-phone-country">
                {/* A real <select>, made transparent and laid over the compact
                    flag-and-code label. That keeps the native dropdown — the
                    iOS/Android wheel, type-ahead, arrow keys, `disabled` — while
                    the closed state stays two glyphs wide instead of showing
                    "United States" inside the number field. */}
                <select
                  className="ft-phone-select"
                  aria-label="Country calling code"
                  value={country.iso}
                  onChange={(e) => {
                    const next = countryFor(e.target.value)
                    setCountry(next)
                    // Re-clip rather than keep: the new country's plan may be
                    // shorter, and carrying extra digits over would leave the
                    // field holding a number it will not accept.
                    setDigits(takeNationalDigits(digits, next))
                    setError(null)
                  }}
                >
                  {COUNTRIES.map((option) => (
                    <option key={option.iso} value={option.iso} disabled={!option.selectable}>
                      {option.flag} {option.name} +{option.dialCode}
                    </option>
                  ))}
                </select>
                <span className="ft-phone-code" aria-hidden="true">
                  {country.flag} +{country.dialCode}
                </span>
                <span className="ft-phone-caret" aria-hidden="true">
                  ▾
                </span>
              </div>
              <input
                id="ft-phone-input"
                className="ft-phone-input ft-input--mono"
                data-testid="phone-input"
                placeholder={placeholderFor(country)}
                type="tel"
                // numeric, not tel: the phone keypad without the * and # keys
                // that cannot survive takeNationalDigits anyway.
                inputMode="numeric"
                autoComplete="tel-national"
                ref={phoneRef}
                value={formatNational(digits, country)}
                onChange={phoneChange}
                onKeyDown={phoneKeyDown}
              />
            </div>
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
            <OtpKit
              value={otp}
              onChange={(value) => {
                setOtp(value)
                verifyCode(value)
              }}
              type="number"
              numOfInputs={6}
              autoFocus
              autoSubmit
              submitOtpButton={{ show: false }}
              clearOtpButton={{ show: true, text: 'Clear' }}
            />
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
