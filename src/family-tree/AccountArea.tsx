import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { useAuthMethods } from '../auth/useAuthMethods'
import {
  EMAIL_ADDED,
  PASSWORD_CHANGED,
  PHONE_ADDED,
  accountOffers,
  addEmailFailure,
  addPhoneFailure,
  changePasswordFailure,
  checkChangePassword,
  codeRequestFailure,
  emailStatus,
  type AccountOffers,
} from '../auth/accountArea'
import { checkEmailForm, passwordHint } from '../auth/emailForm'
import { US, formatNational, validatePhone } from '../auth/phoneNumber'
import { CodeEntry } from './CodeEntry'
import { PasswordField } from './PasswordField'
import { PhoneField } from './PhoneField'
import { pressable } from './pressable'

type Change = 'add-email' | 'add-phone' | 'change-password'

/** The offer each form answers to: a form whose offer has gone goes with it. */
const OFFER: Record<Change, keyof AccountOffers> = {
  'add-email': 'addEmail',
  'add-phone': 'addPhone',
  'change-password': 'changePassword',
}

/** Closes a form, with what to say under the area, or nothing (cancel). */
type Close = (answer: string | null) => void

/**
 * Under the name on the dashboard: what this account signs in with, and the
 * changes to that it can make. Each change is a text link that opens its own
 * small form in place, one at a time; what a change says once made stays under
 * the area until another is opened.
 *
 * Only ever the signed-in account's own email: no member's is ever sent here.
 */
export function AccountArea() {
  const auth = useAuth()
  const methods = useAuthMethods()
  const [opened, setOpened] = useState<Change | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)

  const user = auth.user
  if (!user) return null
  const offers = accountOffers(user, methods)
  // Adding the method, here or on another device, takes its offer away.
  const open = opened && offers[OFFER[opened]] ? opened : null
  const status = emailStatus(user)

  const openForm = (change: Change) => {
    setAnswer(null)
    setOpened(change)
  }
  const close: Close = (said) => {
    setOpened(null)
    setAnswer(said)
  }

  const link = (change: Change, words: string) =>
    offers[OFFER[change]] && (
      <div className="ft-link-underline" data-testid={change} {...pressable(() => openForm(change))}>
        {words}
      </div>
    )

  return (
    <div className="ft-account" data-testid="account-area">
      {user.phone && (
        <p className="ft-sub" data-testid="account-phone">
          {user.phone}
        </p>
      )}
      {user.email && (
        <p className="ft-sub">
          <span className="ft-account-email" data-testid="account-email">
            {user.email}
          </span>
          {' · '}
          <span data-testid="account-email-status">{status}</span>
        </p>
      )}

      {open === null && (offers.addEmail || offers.addPhone || offers.changePassword) && (
        <div className="ft-account-offers">
          {link('add-email', 'add email and password')}
          {link('add-phone', 'add phone number')}
          {link('change-password', 'change password')}
        </div>
      )}

      {open === 'add-email' && <AddEmailForm close={close} />}
      {open === 'add-phone' && <AddPhoneForm close={close} />}
      {open === 'change-password' && <ChangePasswordForm username={user.email ?? ''} close={close} />}

      {answer && (
        <p className="ft-sub ft-account-answer" role="status" data-testid="account-answer">
          {answer}
        </p>
      )}
    </div>
  )
}

/**
 * The frame every change shares: a real <form>, so Enter submits and a password
 * manager knows what it is looking at; Escape backs out; the error line; and a
 * submit that reads as a text link beside "cancel", since the dashboard's one
 * gold button is "New family tree".
 */
function ChangeForm({
  submit,
  action = null,
  close,
  error,
  children,
}: {
  /**
   * The submit, its words and what it does. Null for the code step, which
   * sends itself at the sixth digit and is no <form>: the code boxes bring
   * their own, and forms do not nest.
   */
  submit: { words: string; testId: string; onSubmit: (event: FormEvent) => void } | null
  /** With no submit, what stands beside "cancel" in its place. */
  action?: ReactNode
  close: Close
  error: string | null
  children: ReactNode
}) {
  const escape = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      close(null)
    }
  }
  const inside = (
    <>
      {children}
      {error && (
        <p className="ft-error ft-auth-error" role="alert" data-testid="account-form-error">
          {error}
        </p>
      )}
      <div className="ft-account-actions">
        {submit ? (
          <button type="submit" className="ft-link-underline ft-link-button" data-testid={submit.testId}>
            {submit.words}
          </button>
        ) : (
          action
        )}
        <div className="ft-link-underline" data-testid="account-cancel" {...pressable(() => close(null))}>
          cancel
        </div>
      </div>
    </>
  )
  return submit ? (
    <form className="ft-account-form" noValidate onSubmit={submit.onSubmit} onKeyDown={escape}>
      {inside}
    </form>
  ) : (
    <div className="ft-account-form" onKeyDown={escape}>
      {inside}
    </div>
  )
}

/** "add email and password": a phone account takes on email sign-in. */
function AddEmailForm({ close }: { close: Close }) {
  const auth = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    // The same checks as creating an account: it is a new password.
    const check = checkEmailForm('create', email, password)
    if (!check.ok) {
      setError(check.error)
      return
    }
    setError(null)
    setPending(true)
    try {
      await auth.addEmail(check.email, check.password)
      close(EMAIL_ADDED)
    } catch (err) {
      const said = addEmailFailure(err)
      if (said.reload) {
        void auth.refreshUser()
        close(said.message)
      } else {
        setError(said.message)
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <ChangeForm
      close={close}
      error={error}
      submit={{ words: pending ? 'adding…' : 'add them', testId: 'add-email-submit', onSubmit: submit }}
    >
      <label className="ft-label" htmlFor="ft-add-email-input">
        EMAIL
      </label>
      <input
        id="ft-add-email-input"
        className="ft-input ft-input--mono ft-auth-input"
        data-testid="add-email-input"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label className="ft-label" htmlFor="ft-add-password-input">
        PASSWORD
      </label>
      <PasswordField
        id="ft-add-password-input"
        testId="add-email-password-input"
        name="new-password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        hint={passwordHint('create', password)}
      />
    </ChangeForm>
  )
}

/**
 * "add phone number": an email account takes on phone sign-in, proved by a
 * texted code, the same number field and code boxes as signing in.
 */
function AddPhoneForm({ close }: { close: Close }) {
  const auth = useAuth()
  const [step, setStep] = useState<'number' | 'code'>('number')
  const [country, setCountry] = useState(US)
  const [digits, setDigits] = useState('')
  // Bumped to empty the code boxes: after a wrong code, or a new one sent.
  const [codeRound, setCodeRound] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // One request at a time. A ref as well as the state: the code boxes report
  // the sixth digit twice, the second time before a re-render.
  const inFlight = useRef(false)

  /** Runs one request at a time, with `pending` drawn while it is out. */
  const once = async (request: () => Promise<void>) => {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    try {
      await request()
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  const sendCode = () => {
    const number = validatePhone(digits, country)
    if (!number.ok) {
      setError(number.error)
      return
    }
    setError(null)
    void once(async () => {
      try {
        await auth.requestOtp(number.e164)
        setCodeRound((round) => round + 1)
        setStep('code')
      } catch (err) {
        setError(codeRequestFailure(err))
      }
    })
  }

  const checkCode = (code: string) => {
    const number = validatePhone(digits, country)
    if (code.length !== 6 || !number.ok) return
    setError(null)
    void once(async () => {
      try {
        await auth.addPhone(number.e164, code)
        close(PHONE_ADDED)
      } catch (err) {
        const said = addPhoneFailure(err)
        if (said.reload) {
          void auth.refreshUser()
          close(said.message)
          return
        }
        setError(said.message)
        setCodeRound((round) => round + 1)
        // Another account has the number: back to it, the thing to change.
        if (said.taken) setStep('number')
      }
    })
  }

  if (step === 'number') {
    return (
      <ChangeForm
        close={close}
        error={error}
        submit={{
          words: pending ? 'sending…' : 'send a code',
          testId: 'add-phone-send',
          onSubmit: (e) => {
            e.preventDefault()
            sendCode()
          },
        }}
      >
        <label className="ft-label" htmlFor="ft-add-phone-input">
          PHONE NUMBER
        </label>
        <PhoneField
          id="ft-add-phone-input"
          testId="add-phone-input"
          country={country}
          digits={digits}
          onCountry={(next) => {
            setCountry(next)
            setError(null)
          }}
          onDigits={setDigits}
          onEnter={sendCode}
          pending={pending}
        />
      </ChangeForm>
    )
  }

  return (
    <ChangeForm
      close={close}
      error={error}
      submit={null}
      action={
        // A real button: sendCode writes a ref, so it may not be handed to
        // pressable() during render.
        <button type="button" className="ft-link-underline ft-link-button" data-testid="add-phone-resend" onClick={sendCode}>
          {pending ? 'sending…' : 'send another code'}
        </button>
      }
    >
      <p className="ft-label">ENTER THE CODE</p>
      <p className="ft-sub ft-account-sent">
        sent to +{country.dialCode} {formatNational(digits, country)}
      </p>
      <div className="ft-account-code" data-testid="add-phone-code">
        <CodeEntry round={codeRound} onChange={checkCode} />
      </div>
    </ChangeForm>
  )
}

/**
 * "change password": the current one, so someone at an unlocked laptop cannot
 * change it, then the new one. This device stays signed in; every other one is
 * signed out.
 */
function ChangePasswordForm({ username, close }: { username: string; close: Close }) {
  const auth = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const check = checkChangePassword(current, next)
    if (!check.ok) {
      setError(check.error)
      return
    }
    setError(null)
    setPending(true)
    try {
      await auth.changePassword(check.currentPassword, check.newPassword)
      close(PASSWORD_CHANGED)
    } catch (err) {
      setError(changePasswordFailure(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <ChangeForm
      close={close}
      error={error}
      submit={{ words: pending ? 'saving…' : 'save new password', testId: 'change-password-submit', onSubmit: submit }}
    >
      {/* Unseen, for a password manager: whose password is changing, so it
          updates the saved one rather than filing a new login. */}
      <input type="email" name="username" autoComplete="username" value={username} readOnly hidden />
      <label className="ft-label" htmlFor="ft-current-password-input">
        CURRENT PASSWORD
      </label>
      <PasswordField
        id="ft-current-password-input"
        testId="current-password-input"
        name="current-password"
        autoComplete="current-password"
        showLabel="show current password"
        autoFocus
        value={current}
        onChange={setCurrent}
      />
      <label className="ft-label" htmlFor="ft-change-password-input">
        NEW PASSWORD
      </label>
      <PasswordField
        id="ft-change-password-input"
        testId="change-password-input"
        name="new-password"
        autoComplete="new-password"
        showLabel="show new password"
        value={next}
        onChange={setNext}
        hint={passwordHint('create', next)}
      />
    </ChangeForm>
  )
}
