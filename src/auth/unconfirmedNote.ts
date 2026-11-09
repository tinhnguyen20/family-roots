/**
 * What the app says to an account that has not confirmed its email: the note on
 * the dashboard, and the prompt that stands in for an invite link.
 *
 * Pure, so it can be tested without rendering anything. The date's words come
 * from ./confirmBy; this module puts them in a sentence.
 */

import { confirmByInWords } from './confirmBy'
import { validateEmail } from './email'
import { DID_NOT_GO_THROUGH, EMAIL_TAKEN } from './emailForm'

/**
 * Whether this account must confirm its email before it may invite anyone. A
 * confirm-by date is the one test, on the server and here: nothing works it out
 * from `emailConfirmed`, which is false for a phone account that has added an
 * email and risks nothing.
 */
export function isUnconfirmed(user: { confirmBy: string | null } | null): boolean {
  return user !== null && user.confirmBy !== null
}

/**
 * The note's sentence in three parts, so the date can be typed while the words
 * around it are handwritten (DESIGN.md, the Two Hands Rule). Read in order,
 * `before + date + after` is the whole sentence.
 */
export interface NoteSentence {
  before: string
  date: string
  after: string
}

const SHARING_WAITS = "until your email is confirmed you can't share a tree."

export function noteSentence(confirmBy: string, now: Date): NoteSentence {
  const { date, daysAway, soon } = confirmByInWords(confirmBy, now)
  // A day already gone: the purge is off, in dry-run, or has not reached this
  // account yet. Nothing is "to come" on a day in the past.
  if (daysAway < 0) {
    return {
      before: `${SHARING_WAITS} it was due by `,
      date,
      after: ', so this account and the trees you started can be deleted at any time.',
    }
  }
  return {
    before: `${SHARING_WAITS} if it isn't confirmed by `,
    date,
    after: `${soon ? ` (${soon})` : ''}, this account and the trees you started will be deleted after that day.`,
  }
}

// ── what the note's controls say back ───────────────────────────────

/** Answered to "send it again" once the link has gone. */
export const LINK_SENT = 'a new link is on its way'

/**
 * The resend limit. Written here as well as in the server's route on purpose,
 * like the other refusals in ./emailForm: change one, change the other.
 */
export const ASK_AGAIN_SOON = 'you can ask again in a minute'

export const ALREADY_CONFIRMED = 'your email is already confirmed'

export interface NoteAnswer {
  message: string
  /** Something went wrong, said in red. A refusal that only asks for patience is not a failure. */
  failed: boolean
  /** The server found the email confirmed already: reload the account, and the note goes. */
  confirmed: boolean
}

/** What "send it again" says when the request is refused or fails. */
export function resendFailure(err: unknown): NoteAnswer {
  const status = statusOf(err)
  if (status === 429) return { message: ASK_AGAIN_SOON, failed: false, confirmed: false }
  if (status === 409) return { message: ALREADY_CONFIRMED, failed: false, confirmed: true }
  return { message: DID_NOT_GO_THROUGH, failed: true, confirmed: false }
}

export type CorrectionCheck = { ok: true; email: string } | { ok: false; error: string }

/**
 * What the correction field checks before it sends anything. On success the
 * address is the normalised one, which is what must be sent. `current` is the
 * address the link went to.
 */
export function checkCorrection(raw: string, current: string | null): CorrectionCheck {
  const address = validateEmail(raw)
  if (!address.ok) return address
  // The server takes the same address as no change and sends nothing, so
  // saying a link went would be untrue.
  if (address.email === current) {
    return { ok: false, error: 'the link already went there. press “send it again” for a new one' }
  }
  return address
}

/**
 * The server's 409 for an account that confirmed while the field was open.
 * Its other 409 is an address with an account of its own.
 */
const CONFIRMED_CANNOT_CHANGE = 'a confirmed email address cannot be changed'

/** What the correction field says when the request is refused or fails. */
export function correctionFailure(err: unknown): NoteAnswer {
  const status = statusOf(err)
  if (status === 409) {
    return err instanceof Error && err.message === CONFIRMED_CANNOT_CHANGE
      ? { message: ALREADY_CONFIRMED, failed: false, confirmed: true }
      : { message: EMAIL_TAKEN, failed: true, confirmed: false }
  }
  // A malformed address (400) and the limit on corrections (429) are both
  // interface copy from the server.
  if ((status === 400 || status === 429) && err instanceof Error && err.message) {
    return { message: err.message, failed: true, confirmed: false }
  }
  return { message: DID_NOT_GO_THROUGH, failed: true, confirmed: false }
}

/**
 * Duck-typed rather than `instanceof ApiError`, which would load the fetch
 * module and its `import.meta.env` into the unit tests.
 */
function statusOf(err: unknown): number | null {
  const status = (err as { status?: unknown } | null)?.status
  return typeof status === 'number' ? status : null
}
