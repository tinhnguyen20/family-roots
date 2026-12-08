import sharp, { type OutputInfo } from 'sharp'

/**
 * Photo intake: the bytes someone uploaded in, the one picture the server keeps out.
 *
 * Plain bytes and the type they were declared as go in; a normalized square JPEG with
 * its dimensions comes out, or one named refusal. No request, no response, no
 * database, no disk, no command, and no name from the request: that is what makes it
 * testable as a table (tests/photoIntake.test.ts). The upload route joins it to the
 * photo store through keepPhoto in ./store.ts.
 *
 * Every stored photo is one this module encoded. The uploaded file is never kept, so
 * whatever else it carried (metadata, a script after its end, markup in a text chunk)
 * is gone.
 */

/** Why a picture was refused. The client turns each into a sentence, so the spelling is fixed. */
export type IntakeRefusal =
  | 'not-jpeg-or-png'
  | 'type-mismatch'
  | 'too-many-bytes'
  | 'too-many-pixels'
  | 'too-small'
  | 'unreadable'

export type IntakeResult =
  | { ok: true; jpeg: Buffer; width: number; height: number }
  | { ok: false; code: IntakeRefusal }

/** The capacity knobs intake obeys. The server passes env's; tests pass their own. */
export interface IntakeLimits {
  /** Largest upload, in bytes. */
  maxBytes: number
  /** Most pixels a picture may declare. Checked from the header, before decoding. */
  maxPixels: number
  /** Longest side of the stored square. Smaller pictures keep their own size. */
  storedSide: number
  /** Largest stored JPEG, in bytes. Nothing over it is ever returned. */
  storedMaxBytes: number
}

/** A shorter side than this is refused: too small to show a face at the sizes photos are drawn. */
const MIN_SIDE = 64
/** How long the decoder may spend on one picture before it counts as unreadable. */
const DECODE_SECONDS = 5
/** The usual encode, and the one retry for a picture that comes out over the cap. */
const QUALITY = 80
const RETRY_QUALITY = 60

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff]
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

// The library's own settings, once per process:
// - only the JPEG and PNG loaders may run, a second barrier behind the signature check,
//   so the SVG, GIF, TIFF, WebP, HEIF and PDF decoders are never reachable;
// - no cache of decoded images, so memory after an intake is what it was before;
// - one thread per image, since the route bounds how many intakes run at once and the
//   thread pool is shared with password hashing.
sharp.block({ operation: ['VipsForeignLoad'] })
sharp.unblock({ operation: ['VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer'] })
sharp.cache(false)
sharp.concurrency(1)

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return bytes.length >= signature.length && signature.every((b, i) => bytes[i] === b)
}

/** What the first bytes say the picture is, or null for anything but a JPEG or a PNG. */
function sniff(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (startsWith(bytes, JPEG_SIGNATURE)) return 'image/jpeg'
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png'
  return null
}

const refuse = (code: IntakeRefusal): IntakeResult => ({ ok: false, code })

/**
 * The header's width and height, or null when there is no readable header. Reads the
 * header only, so the library's own pixel limit is off here (it would throw, and the
 * picture would be called unreadable instead of too big); the decode carries it.
 */
async function readHeader(bytes: Uint8Array) {
  try {
    const { width, height } = await sharp(bytes, { limitInputPixels: false }).metadata()
    return width > 0 && height > 0 ? { width, height } : null
  } catch {
    return null
  }
}

/**
 * Decode the whole picture and bring it to what is stored, as raw sRGB pixels: upright,
 * flattened onto white, cropped to a centred square of `side`, which is never more than
 * its shorter side. Null when it does not decode cleanly in time.
 */
async function normalize(bytes: Uint8Array, side: number, limits: IntakeLimits) {
  try {
    return await sharp(bytes, { limitInputPixels: limits.maxPixels, failOn: 'error' })
      .timeout({ seconds: DECODE_SECONDS })
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({ width: side, height: side, fit: 'cover', position: 'centre' })
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })
  } catch {
    return null
  }
}

/** Encode raw pixels as a JPEG with no metadata at all. */
function encode(pixels: Buffer, info: OutputInfo, quality: number): Promise<Buffer> {
  return sharp(pixels, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer()
}

export async function intakePhoto(
  bytes: Uint8Array,
  declaredType: string,
  limits: IntakeLimits,
): Promise<IntakeResult> {
  // 1. Length. The route's body reader enforces the same cap as the bytes arrive.
  if (bytes.length > limits.maxBytes) return refuse('too-many-bytes')

  // 2. Signature, decided here before the library sees a byte.
  const actualType = sniff(bytes)
  if (!actualType) return refuse('not-jpeg-or-png')

  // 3. Agreement with what the upload said it was.
  if (declaredType !== actualType) return refuse('type-mismatch')

  // 4. Dimensions, from the header alone.
  const header = await readHeader(bytes)
  if (!header) return refuse('unreadable')
  if (header.width * header.height > limits.maxPixels) return refuse('too-many-pixels')
  const shorter = Math.min(header.width, header.height)
  if (shorter < MIN_SIDE) return refuse('too-small')

  // 5 and 6. Decode all of it and normalize. Never upscaled.
  const normalized = await normalize(bytes, Math.min(shorter, limits.storedSide), limits)
  if (!normalized) return refuse('unreadable')
  const { data: pixels, info } = normalized

  // 7. Size: enforced, with one retry at a lower quality. Nothing over the cap comes out.
  for (const quality of [QUALITY, RETRY_QUALITY]) {
    const jpeg = await encode(pixels, info, quality)
    if (jpeg.length <= limits.storedMaxBytes) return { ok: true, jpeg, width: info.width, height: info.height }
  }
  return refuse('unreadable')
}
