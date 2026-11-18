import { useState } from 'react'
import { DID_NOT_GO_THROUGH } from '../auth/emailForm'
import { MARK_TAKEN } from './photoCheck'
import { pressable } from './pressable'
import type { SelfMarkOffer } from './selfMark'

interface SelfMarkLineProps {
  /** ./selfMark's answer for this person and this member. */
  offer: SelfMarkOffer
  /** Marks this person as the member (true) or nobody (false). */
  onMark: (mine: boolean) => Promise<'ok' | 'taken' | 'failed'>
  /** Why the last failure happened, as the session words it (state.error). */
  failure: string | null
}

/**
 * "This is me", under the name in a person's entry: a quiet text control, not
 * a button, because saying who you are is not the main thing anyone came to
 * the entry to do. On the member's own person the entry says so, and offers
 * "This isn't me" in its place. On a person someone else has marked there is
 * nothing at all. A press acts at once; a refusal is a sentence here.
 *
 * Keyed on the person by the entry, so a sentence about one is not carried to
 * the next.
 */
export function SelfMarkLine({ offer, onMark, failure }: SelfMarkLineProps) {
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<'taken' | 'failed' | null>(null)

  if (offer === 'nothing') return null

  const press = async (mine: boolean) => {
    if (busy) return
    setBusy(true)
    setRefused(null)
    const result = await onMark(mine)
    setBusy(false)
    setRefused(result === 'ok' ? null : result)
  }
  // Worded at render, so a failure reads the reason the session has just given.
  const said = refused === 'taken' ? MARK_TAKEN : refused === 'failed' ? (failure ?? DID_NOT_GO_THROUGH) : null

  return (
    <div className="ft-entry-self" data-testid="self-mark">
      {offer === 'this-is-you' ? (
        <>
          <span className="ft-entry-self-you">this is you</span>
          <span aria-hidden="true"> · </span>
          <span className="ft-entry-self-press" {...pressable(() => void press(false))}>
            This isn't me
          </span>
        </>
      ) : (
        <span className="ft-entry-self-press" {...pressable(() => void press(true))}>
          This is me
        </span>
      )}
      {/* Said when there is something to say; an alert, so it is announced as it appears. */}
      {said && (
        <div className="ft-entry-self-said" role="alert">
          {said}
        </div>
      )}
    </div>
  )
}
