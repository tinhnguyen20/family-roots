import { intakePhoto, type IntakeLimits, type IntakeRefusal } from './intake.js'

/**
 * The photo store: where the pictures intake made are kept. The production adapter
 * (./prismaPhotoStore.ts) keeps the bytes in Postgres; tests use an in-memory one
 * (tests/fakes/memoryPhotoStore.ts). Moving the bytes to object storage later is a
 * third adapter, and nothing that calls this interface changes.
 */

/** A picture intake accepted, with who sent it and where it belongs. */
export interface NewPhoto {
  treeId: string
  uploaderId: string
  jpeg: Buffer
  width: number
  height: number
}

export interface PhotoStore {
  /** Keep a photo. Resolves to its new id, which only this tree's address uses. */
  put(photo: NewPhoto): Promise<string>
  /** A tree's photo, or null when that tree has no photo with this id. */
  get(treeId: string, photoId: string): Promise<Buffer | null>
  /**
   * Remove every photo a tree has. Called when the tree is deleted, so that an adapter
   * whose bytes do not go with the tree's rows needs no change to the route that
   * deletes it.
   */
  removeTree(treeId: string): Promise<void>
}

/** Where a photo is read from, relative to the API root. */
export function photoAddress(treeId: string, photoId: string): string {
  return `/trees/${treeId}/photos/${photoId}`
}

export interface PhotoUpload {
  treeId: string
  uploaderId: string
  bytes: Uint8Array
  declaredType: string
}

export type KeepResult =
  | { ok: true; photoId: string; address: string }
  | { ok: false; code: IntakeRefusal }

/** Intake, then the store: a refused picture stores nothing. */
export async function keepPhoto(
  store: PhotoStore,
  limits: IntakeLimits,
  upload: PhotoUpload,
): Promise<KeepResult> {
  const made = await intakePhoto(upload.bytes, upload.declaredType, limits)
  if (!made.ok) return made
  const photoId = await store.put({
    treeId: upload.treeId,
    uploaderId: upload.uploaderId,
    jpeg: made.jpeg,
    width: made.width,
    height: made.height,
  })
  return { ok: true, photoId, address: photoAddress(upload.treeId, photoId) }
}
