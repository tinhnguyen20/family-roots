/**
 * Whether a chosen file may be cropped, and every sentence that refuses a photo.
 *
 * The check runs in the browser before the crop opens (docs/specs/person-photos.md,
 * "Checks before the crop opens"): the file's declared type, its first bytes and,
 * once the browser has tried to open it, its size. A wrong type, a signature that
 * does not match, a picture that will not open and one too small to make a portrait
 * are each refused in place, without opening the crop.
 *
 * It exists to say something useful quickly. It is not the safety check: the
 * server makes every one of these checks again (server/src/photos/intake.ts) and
 * trusts none of them.
 *
 * The sentences for the server's refusals live here too, so that this is the one
 * place that words a refusal of a photo or of "This is me".
 *
 * Plain TypeScript: no React, no fetch.
 */

import { DID_NOT_GO_THROUGH } from '../auth/emailForm'

/** Shorter than this on either side is too small to show a face. The server's MIN_SIDE. */
export const MIN_PHOTO_SIDE = 64

/** The bytes a file must start with to be what it says. The server checks the same ones. */
const SIGNATURES = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
} as const

type PictureType = keyof typeof SIGNATURES

/** How many of a file's first bytes the check needs to be handed. */
export const SIGNATURE_BYTES = Math.max(...Object.values(SIGNATURES).map((s) => s.length))

/** What the browser can say about a chosen file before anything is sent. */
export interface ChosenPicture {
  /** The file's own type (`File.type`), which is only what its name implies. */
  declaredType: string
  /** At least its first SIGNATURE_BYTES bytes, or all of a shorter file. */
  firstBytes: Uint8Array
  /** Its size in pixels once opened, or 'would-not-open' when the browser could not open it. */
  size: { width: number; height: number } | 'would-not-open'
}

/** Why a chosen file is refused before the crop. Spelled as the server spells the same refusals. */
export type PictureCheckReason = Extract<PhotoRefusalCode, 'not-jpeg-or-png' | 'type-mismatch' | 'unreadable' | 'too-small'>

export type PictureCheck = { ok: true } | { ok: false; reason: PictureCheckReason }

function isPictureType(type: string): type is PictureType {
  return Object.hasOwn(SIGNATURES, type)
}

function sniff(bytes: Uint8Array): PictureType | null {
  for (const type of Object.keys(SIGNATURES) as PictureType[]) {
    if (SIGNATURES[type].every((byte, i) => bytes[i] === byte)) return type
  }
  return null
}

/** May this file be cropped? If not, the one reason, checked in the server's order. */
export function checkPicture(picture: ChosenPicture): PictureCheck {
  const declared = picture.declaredType.toLowerCase()
  if (!isPictureType(declared)) return { ok: false, reason: 'not-jpeg-or-png' }
  const actual = sniff(picture.firstBytes)
  if (!actual) return { ok: false, reason: 'not-jpeg-or-png' }
  if (actual !== declared) return { ok: false, reason: 'type-mismatch' }

  const { size } = picture
  if (size === 'would-not-open') return { ok: false, reason: 'unreadable' }
  const shorter = Math.min(size.width, size.height)
  // A size the browser could not measure is a picture it did not really open.
  if (!Number.isFinite(shorter) || shorter <= 0) return { ok: false, reason: 'unreadable' }
  if (shorter < MIN_PHOTO_SIDE) return { ok: false, reason: 'too-small' }
  return { ok: true }
}

/**
 * Every reason a photo is refused, from this check or from the server's intake
 * (`400 { error, code }`). The server spells them the same (IntakeRefusal in
 * server/src/photos/intake.ts): change one, change the other.
 */
export const PHOTO_REFUSAL_CODES = [
  'not-jpeg-or-png',
  'type-mismatch',
  'too-many-bytes',
  'too-many-pixels',
  'too-small',
  'unreadable',
] as const satisfies readonly string[]

export type PhotoRefusalCode = (typeof PHOTO_REFUSAL_CODES)[number]

const REFUSALS: Record<PhotoRefusalCode, string> = {
  'not-jpeg-or-png': "that file isn't a JPEG or PNG picture. choose one that is",
  'type-mismatch': "that file isn't the kind of picture its name says. choose another",
  unreadable: "that picture couldn't be opened. choose another",
  'too-small': `that picture is too small for a photo. choose one at least ${MIN_PHOTO_SIDE} pixels each way`,
  'too-many-bytes': 'that picture is too large to send. choose a smaller one',
  'too-many-pixels': 'that picture has too many pixels. choose a smaller one',
}

/** What a person is told when a picture is refused, by this check or by the server. */
export function refusalSentence(code: PhotoRefusalCode): string {
  return REFUSALS[code]
}

/**
 * What was being tried when the server said no. A 403 means a different thing
 * to each: someone changing a photo because they may edit people has had their
 * role lowered; someone changing their own photo has had their mark cleared.
 * The caller knows which it was relying on (mayChangePhoto in ./permissions).
 */
export type PhotoAttempt = 'photo' | 'own-photo' | 'mark'

const NO_ACCESS = 'you no longer have access to this tree'
/** The 409 on "This is me", in the words the server sends it. */
export const MARK_TAKEN = 'someone else has just said this is them'

/**
 * What a refused "This is me" says under the control it was pressed on: the
 * 409's words when somebody else has just marked the person, or, for any other
 * failure, the words the session gave for it (its `error`), else the plain
 * line. Nothing when it was not refused.
 */
export function markRefusal(refused: 'taken' | 'failed' | null, failure: string | null): string | null {
  if (refused === 'taken') return MARK_TAKEN
  if (refused === 'failed') return failure ?? DID_NOT_GO_THROUGH
  return null
}

function isRefusalCode(code: unknown): code is PhotoRefusalCode {
  return (PHOTO_REFUSAL_CODES as readonly unknown[]).includes(code)
}

/** "in 12 minutes", rounded up so the person never tries again too soon. */
function tryAgain(seconds: unknown): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return 'a little later'
  const minutes = Math.ceil(seconds / 60)
  if (minutes <= 1) return 'in a minute'
  if (minutes <= 60) return `in ${minutes} minutes`
  return `in ${Math.ceil(minutes / 60)} hours`
}

/**
 * What a person is told when an upload, a photo save or "This is me" fails.
 * Takes whatever was thrown: apiFetch throws an ApiError carrying the status
 * and, from the body, a 400's `code` and a 429's `retryAfterSeconds` (the body,
 * not the Retry-After header, which a cross-origin deployment hides from
 * scripts). Read duck-typed, like emailFormFailure, so the tests need no fetch
 * module. A dropped connection, a fault and anything unforeseen read as one line.
 *
 * The server checks an upload in this order: 404, 403, 429, 409 (the tree's
 * ceiling), 415, 413, 503, then 400 with an intake refusal.
 */
export function photoFailureSentence(err: unknown, attempt: PhotoAttempt): string {
  const { status, code, retryAfterSeconds } = (err ?? {}) as {
    status?: unknown
    code?: unknown
    retryAfterSeconds?: unknown
  }
  if (status === 404) return NO_ACCESS
  if (attempt === 'mark') return status === 409 ? MARK_TAKEN : DID_NOT_GO_THROUGH

  switch (status) {
    case 403:
      return attempt === 'own-photo'
        ? "this person is no longer marked as you, so the photo wasn't saved"
        : "you can no longer edit this tree, so the photo wasn't saved"
    case 429:
      return `you've added a lot of photos just now. try again ${tryAgain(retryAfterSeconds)}`
    case 409:
      return 'this tree has as many photos as it can hold'
    case 415:
      return "that picture wasn't sent as a JPEG or PNG. try again"
    case 413:
      return refusalSentence('too-many-bytes')
    // Both intake slots stayed busy for two seconds; they free up in a moment.
    case 503:
      return 'photos are busy just now. try again in a moment'
    case 400:
      if (isRefusalCode(code)) return refusalSentence(code)
  }
  return DID_NOT_GO_THROUGH
}
