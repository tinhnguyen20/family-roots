import express, { Router, type Request, type Response } from 'express'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { requireTreeRole } from '../lib/roles.js'
import { mayUploadPhoto } from '../lib/personWritePolicy.js'
import { HttpError } from '../middleware/errorHandler.js'
import type { IntakeLimits, IntakeRefusal } from '../photos/intake.js'
import { keepPhoto, PhotoQuotaRefused, type PhotoQuota } from '../photos/store.js'
import { prismaPhotoStore } from '../photos/prismaPhotoStore.js'
import { createIntakeSlots } from '../photos/intakeSlots.js'
import { uploadAllowance } from '../photos/uploadAllowance.js'
import { PHOTO_HEADERS, PHOTO_REFUSAL_HEADERS } from '../photos/headers.js'

/**
 * A tree's photos: upload one, read one (docs/specs/person-photos.md, "API contracts").
 * Mounted under /api/trees/:id/photos, behind the trees router's requireAuth.
 */
export const photosRouter = Router({ mergeParams: true })

const PICTURE_TYPES = ['image/jpeg', 'image/png']
const ID = /^[A-Za-z0-9_-]{1,64}$/

/** How long an upload waits for an intake slot before it is told to try again. */
const SLOT_WAIT_MS = 2000
const SLOT_RETRY_AFTER_SECONDS = 2

const limits: IntakeLimits = {
  maxBytes: env.photoUploadMaxBytes,
  maxPixels: env.photoMaxPixels,
  storedSide: env.photoStoredSide,
  storedMaxBytes: env.photoStoredMaxBytes,
}

const quota: PhotoQuota = {
  perUploader: { perWindow: env.photoUploadsPerWindow, windowMs: env.photoUploadWindowMs },
  perTree: env.photosPerTree,
}

const TOO_MANY_RECENT = 'You have added a lot of photos just now. Try again a little later'
const TREE_FULL = 'This tree has as many photos as it can hold'

const intakeSlots = createIntakeSlots(env.photoIntakeSlots)

const REFUSAL_MESSAGES: Record<IntakeRefusal, string> = {
  'not-jpeg-or-png': 'That file is not a JPEG or PNG picture',
  'type-mismatch': 'That file is not the kind of picture it says it is',
  'too-many-bytes': 'That picture is too large',
  'too-many-pixels': 'That picture has too many pixels',
  'too-small': 'That picture is too small',
  unreadable: 'That picture could not be read',
}

// Raw bytes, never a form: no filename, no field name, no form parser. The cap is
// enforced while the bytes arrive. Compressed bodies are refused rather than
// inflated, so the cap is on what is actually read.
const rawPicture = express.raw({ type: PICTURE_TYPES, limit: env.photoUploadMaxBytes, inflate: false })

function readPicture(req: Request, res: Response): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    rawPicture(req, res, (err?: unknown) => {
      if (!err) return resolve(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0))
      const type = (err as { type?: string }).type
      if (type === 'entity.too.large') return reject(new HttpError(413, 'That picture is too large'))
      if (type === 'encoding.unsupported') return reject(new HttpError(415, 'Send the picture uncompressed'))
      const status = (err as { status?: number }).status
      if (status && status >= 400 && status < 500) return reject(new HttpError(status, 'The picture did not arrive whole'))
      reject(err)
    })
  })
}

/** The type the upload declared, without parameters, or '' when there is none. */
function declaredType(req: Request): string {
  return (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
}

function tryLater(res: Response, status: 429 | 503, error: string, retryAfterSeconds: number) {
  res.status(status).set('Retry-After', String(retryAfterSeconds)).json({ error, retryAfterSeconds })
}

// In the spec's order of work: who is asking, may they, have they room, and only
// then the body; then intake, the store and the record (keepPhoto does all three).
photosRouter.post('/', async (req: Request<{ id: string }>, res) => {
  const treeId = req.params.id
  const uploaderId = req.user!.sub

  const membership = await requireTreeRole(treeId, uploaderId, 'VIEWER')
  if (!mayUploadPhoto({ role: membership.role, hasPerson: membership.personId !== null })) {
    throw new HttpError(403, 'Say which person you are before adding a photo')
  }

  // Counted from the Photo table, so it holds across instances.
  const now = new Date()
  const recent = await prisma.photo.findMany({
    where: { uploaderId, createdAt: { gt: new Date(now.getTime() - env.photoUploadWindowMs) } },
    orderBy: { createdAt: 'desc' },
    take: env.photoUploadsPerWindow,
    select: { createdAt: true },
  })
  const allowance = uploadAllowance(
    recent.map((r) => r.createdAt),
    { perWindow: env.photoUploadsPerWindow, windowMs: env.photoUploadWindowMs, now },
  )
  if (!allowance.allowed) {
    return tryLater(res, 429, TOO_MANY_RECENT, allowance.retryAfterSeconds)
  }

  if ((await prisma.photo.count({ where: { treeId } })) >= env.photosPerTree) {
    throw new HttpError(409, TREE_FULL)
  }

  const type = declaredType(req)
  if (!PICTURE_TYPES.includes(type)) throw new HttpError(415, 'A photo must be sent as a JPEG or PNG')
  const bytes = await readPicture(req, res)

  const release = await intakeSlots.acquire(SLOT_WAIT_MS)
  if (!release) return tryLater(res, 503, 'Photos are busy. Try again in a moment', SLOT_RETRY_AFTER_SECONDS)
  let kept
  try {
    kept = await keepPhoto(prismaPhotoStore, limits, { treeId, uploaderId, bytes, declaredType: type, quota })
  } catch (err) {
    // The early checks above passed, but a burst filled the room before this one was kept.
    if (err instanceof PhotoQuotaRefused) {
      if (err.reason === 'tree') throw new HttpError(409, TREE_FULL)
      return tryLater(res, 429, TOO_MANY_RECENT, err.retryAfterSeconds)
    }
    throw err
  } finally {
    release()
  }

  if (!kept.ok) return res.status(400).json({ error: REFUSAL_MESSAGES[kept.code], code: kept.code })
  res.status(201).json({ address: kept.address })
})

// One round trip: the bytes, found by photo id and tree together, and only when the
// caller is a member of that tree. Another tree's photo id, a non-member and a photo
// that does not exist all get the same 404, and none of them is ever cached.
photosRouter.get('/:photoId', async (req: Request<{ id: string; photoId: string }>, res) => {
  res.set(PHOTO_REFUSAL_HEADERS)
  const { id: treeId, photoId } = req.params
  const row =
    ID.test(treeId) && ID.test(photoId)
      ? await prisma.photoBytes.findFirst({
          where: { photoId, photo: { treeId, tree: { members: { some: { userId: req.user!.sub } } } } },
          select: { bytes: true },
        })
      : null
  if (!row) return res.status(404).json({ error: 'Photo not found' })

  const bytes = Buffer.from(row.bytes)
  // end(), not send(): send() would add an ETag, and there is nothing to revalidate.
  res.status(200).set(PHOTO_HEADERS).set('Content-Length', String(bytes.length)).end(bytes)
})
