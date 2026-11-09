import { useRef, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import {
  LINK_SENT,
  checkCorrection,
  correctionFailure,
  noteSentence,
  type NoteAnswer,
} from '../auth/unconfirmedNote'
import { pressable } from './pressable'
import { useSendItAgain } from './useSendItAgain'

/**
 * The dashboard's note to an account that has not confirmed its email: by when,
 * what waits until then, and what goes if it never is. Drawn while the account
 * has a confirm-by date and gone as soon as it reloads without one.
 *
 * Ink, not red: it warns of a deletion but reports no failure, and nothing in
 * it removes anything (DESIGN.md, the Red Pen Rule). Not gold either: the one
 * gold thing on the dashboard is still "New family tree".
 */
export function UnconfirmedNote() {
  const auth = useAuth()
  const resend = useSendItAgain()
  // The note's today, read once: it names a day, not a moment.
  const [now] = useState(() => new Date())

  // The correction field. `draft === null` is "not open".
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const committing = useRef(false)

  const user = auth.user
  // isUnconfirmed's one test, spelled out so the date is known to be there.
  if (!user || user.confirmBy === null) return null
  const { before, date, after } = noteSentence(user.confirmBy, now)
  /** Where the link went, which a correction must differ from. */
  const sentTo = user.email

  function openCorrection() {
    resend.tell(null)
    setDraftError(null)
    setDraft('')
  }

  function closeCorrection() {
    setDraft(null)
    setDraftError(null)
  }

  async function correct(raw: string) {
    if (committing.current) return
    const check = checkCorrection(raw, sentTo)
    if (!check.ok) {
      setDraftError(check.error)
      return
    }
    committing.current = true
    setSaving(true)
    setDraftError(null)
    try {
      await auth.correctEmail(check.email)
      setDraft(null)
      resend.tell({ message: LINK_SENT, failed: false, confirmed: false })
    } catch (err) {
      const said = correctionFailure(err)
      if (said.confirmed) {
        // Nothing left to correct: reloading the account takes the note away.
        setDraft(null)
        resend.tell(said)
        void auth.refreshUser()
      } else {
        setDraftError(said.message)
      }
    } finally {
      committing.current = false
      setSaving(false)
    }
  }

  return (
    <section className="ft-unconfirmed" data-testid="unconfirmed-note" aria-labelledby="ft-unconfirmed-title">
      <h2 className="ft-unconfirmed-title" id="ft-unconfirmed-title">
        confirm your email
      </h2>
      {sentTo && (
        <p className="ft-unconfirmed-words">
          we sent a link to{' '}
          <span className="ft-unconfirmed-value" data-testid="unconfirmed-email">
            {sentTo}
          </span>
        </p>
      )}
      <p className="ft-unconfirmed-words" data-testid="unconfirmed-sentence">
        {before}
        <span className="ft-unconfirmed-value ft-unconfirmed-date" data-testid="confirm-by-date">
          {date}
        </span>
        {after}
      </p>

      {draft === null ? (
        <div className="ft-unconfirmed-actions">
          <div className="ft-link-underline" data-testid="send-it-again" {...pressable(() => void resend.send())}>
            {resend.sending ? 'sending…' : 'send it again'}
          </div>
          <div className="ft-link-underline" data-testid="correct-email" {...pressable(openCorrection)}>
            wrong address? change it
          </div>
        </div>
      ) : (
        <form
          className="ft-unconfirmed-correct"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void correct(draft)
          }}
        >
          <label className="ft-label" htmlFor="ft-correct-email">
            THE RIGHT ADDRESS
          </label>
          <input
            id="ft-correct-email"
            className="ft-input ft-input--mono ft-auth-input"
            data-testid="correct-email-input"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            disabled={saving}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                closeCorrection()
              }
            }}
          />
          {draftError && (
            <p className="ft-error ft-auth-error" role="alert" data-testid="correct-email-error">
              {draftError}
            </p>
          )}
          <div className="ft-unconfirmed-actions">
            <button type="submit" className="ft-link-underline ft-link-button" data-testid="correct-email-send">
              {saving ? 'sending…' : 'send the link there'}
            </button>
            <div className="ft-link-underline" {...pressable(closeCorrection)}>
              cancel
            </div>
          </div>
        </form>
      )}

      <Answer answer={resend.answer} />
    </section>
  )
}

/**
 * What stands in for the invite link on the share screen while the account is
 * unconfirmed: the server would refuse to make one (403), so none is asked for.
 */
export function ConfirmToInvite() {
  const resend = useSendItAgain()
  return (
    <div className="ft-confirm-to-invite" data-testid="confirm-to-invite">
      <p className="ft-confirm-to-invite-words">confirm your email to invite people</p>
      <p className="ft-sub">press the link we emailed you, and invite links work at once</p>
      <div className="ft-link-underline" data-testid="send-it-again" {...pressable(() => void resend.send())}>
        {resend.sending ? 'sending…' : 'send it again'}
      </div>
      <Answer answer={resend.answer} />
    </div>
  )
}

/** The line under the controls: news in grey, a failure in red. */
function Answer({ answer }: { answer: NoteAnswer | null }) {
  if (!answer) return null
  return (
    <p
      className={`ft-unconfirmed-answer ${answer.failed ? 'ft-error' : 'ft-sub'}`}
      role={answer.failed ? 'alert' : 'status'}
      data-testid="send-it-again-answer"
    >
      {answer.message}
    </p>
  )
}
