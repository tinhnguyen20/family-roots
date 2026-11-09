import { useCallback, useRef, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { LINK_SENT, resendFailure, type NoteAnswer } from '../auth/unconfirmedNote'

/**
 * "send it again", wherever an unconfirmed account is asked to confirm: the
 * dashboard note and the share screen. One request at a time, and the last
 * thing it said, which `tell` lets the note use for its correction as well.
 */
export function useSendItAgain() {
  const { resendConfirmation, refreshUser } = useAuth()
  const [sending, setSending] = useState(false)
  const [answer, setAnswer] = useState<NoteAnswer | null>(null)
  // A second press before the first has re-rendered finds this set.
  const inFlight = useRef(false)

  const send = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setSending(true)
    setAnswer(null)
    try {
      await resendConfirmation()
      setAnswer({ message: LINK_SENT, failed: false, confirmed: false })
    } catch (err) {
      const said = resendFailure(err)
      setAnswer(said)
      // Confirmed on another device: reloading the account takes the note away.
      if (said.confirmed) void refreshUser()
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }, [resendConfirmation, refreshUser])

  return { send, sending, answer, tell: setAnswer }
}
