import type { PhotoStore } from '../../src/photos/store.js'

export interface PhotoRecord {
  id: string
  treeId: string
  uploaderId: string
  byteSize: number
  width: number
  height: number
}

export interface MemoryPhotoStore extends PhotoStore {
  /** A kept photo's record, as the Photo table would hold it. */
  record(photoId: string): PhotoRecord | undefined
  /** Every photo a tree has, in the order they were kept. */
  photoIds(treeId: string): string[]
}

/**
 * The in-memory adapter at the photo store's seam, as memoryWal is for the drain.
 * No Postgres. Ids are made here, as the database would make them there.
 */
export function createMemoryPhotoStore(): MemoryPhotoStore {
  const records = new Map<string, PhotoRecord>()
  const bytes = new Map<string, Buffer>()
  let next = 0

  return {
    async put(photo) {
      const id = `photo${++next}`
      records.set(id, {
        id,
        treeId: photo.treeId,
        uploaderId: photo.uploaderId,
        byteSize: photo.jpeg.length,
        width: photo.width,
        height: photo.height,
      })
      bytes.set(id, Buffer.from(photo.jpeg))
      return id
    },

    async get(treeId, photoId) {
      if (records.get(photoId)?.treeId !== treeId) return null
      return bytes.get(photoId) ?? null
    },

    async removeTree(treeId) {
      for (const [id, record] of records) {
        if (record.treeId !== treeId) continue
        records.delete(id)
        bytes.delete(id)
      }
    },

    record: (photoId) => records.get(photoId),
    photoIds: (treeId) => [...records.values()].filter((r) => r.treeId === treeId).map((r) => r.id),
  }
}
