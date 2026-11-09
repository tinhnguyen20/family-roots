import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { confirmPageNext, linkPageFailure, newConfirmLinkHow, type LinkPageFailure } from '../auth/linkPages'
import { pressable } from './pressable'

interface ConfirmEmailProps {
  /** The token from the `/#confirm=` link the app was opened on. */
  token: string
  /** Signed in on this device: on to the list of trees. */
  onTrees: () => void
  /** Not signed in on this device: on to the sign-in screen. */
  onSignIn: () => void
}

/**
 * The page a confirmation link opens. It posts the token as soon as it is
 * drawn: the server confirms only on that POST, never on the GET that opened
 * the page, so a mail scanner that follows links cannot use one up.
 *
 * Confirming signs nobody in. A device that is signed in reloads its account,
 * so the dashboard note goes and invite links work without signing out and in.
 */
export function ConfirmEmail({ token, onTrees, onSignIn }: ConfirmEmailProps) {
  const { status, confirmEmail, refreshUser } = useAuth()
  const [outcome, setOutcome] = useState<'confirming' | 'confirmed' | LinkPageFailure>('confirming')
  /** Bumped by "try again" after a fault, to post the token once more. */
  const [attempt, setAttempt] = useState(0)
  const posted = useRef<number | null>(null)
  const refreshed = useRef(false)

  useEffect(() => {
    // Once per attempt: strict mode runs this twice, and a second post of the
    // same token would come back "already used". Nothing cancels on cleanup
    // for the same reason: the first post's answer is the one there will be.
    if (posted.current === attempt) return
    posted.current = attempt
    confirmEmail(token).then(
      () => setOutcome('confirmed'),
      (err: unknown) => setOutcome(linkPageFailure(err)),
    )
  }, [attempt, token, confirmEmail])

  // Waits for the session check at start, which may still be out, so the
  // account read back is the confirmed one.
  useEffect(() => {
    if (outcome !== 'confirmed' || status !== 'authenticated' || refreshed.current) return
    refreshed.current = true
    void refreshUser()
  }, [outcome, status, refreshUser])

  const next = confirmPageNext(status)
  const failure = typeof outcome === 'object' ? outcome : null

  const onward =
    next &&
    (next === 'trees' ? (
      <button type="button" className="ft-button ft-auth-submit" onClick={onTrees}>
        Go to your trees →
      </button>
    ) : (
      <button type="button" className="ft-button ft-auth-submit" onClick={onSignIn}>
        Sign in →
      </button>
    ))

  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 400 }}>
        <h3 className="ft-title" style={{ margin: '0 0 4px' }}>
          Confirm your email
        </h3>
        {outcome === 'confirming' && (
          <p className="ft-sub" role="status">
            confirming…
          </p>
        )}
        {outcome === 'confirmed' && (
          <>
            <p className="ft-note ft-link-page-note" role="status" data-testid="email-confirmed">
              your email is confirmed
            </p>
            {onward}
          </>
        )}
        {failure && (
          <>
            <p className="ft-error ft-link-page-error" role="alert" data-testid="link-page-error">
              {failure.message}
            </p>
            {failure.badLink ? (
              <>
                <p className="ft-sub ft-link-page-how">{newConfirmLinkHow(next)}</p>
                {onward}
              </>
            ) : (
              <div
                className="ft-link-underline"
                {...pressable(() => {
                  setOutcome('confirming')
                  setAttempt((n) => n + 1)
                })}
              >
                try again
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
