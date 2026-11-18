import { prisma } from '../prisma.js'
import type { PhotoStore } from './store.js'

/**
 * The production adapter at the photo store's seam, and the only code that touches the
 * PhotoBytes table. The record and its bytes are written together, so a photo is never
 * half kept. Tests supply their own store.
 */
export const prismaPhotoStore: PhotoStore = {
  async put(photo) {
    const { id } = await prisma.photo.create({
      data: {
        treeId: photo.treeId,
        uploaderId: photo.uploaderId,
        byteSize: photo.jpeg.length,
        width: photo.width,
        height: photo.height,
        bytes: { create: { bytes: new Uint8Array(photo.jpeg) } },
      },
      select: { id: true },
    })
    return id
  },

  async get(treeId, photoId) {
    // Through the record, so a photo id from another tree finds nothing.
    const row = await prisma.photoBytes.findFirst({
      where: { photoId, photo: { treeId } },
      select: { bytes: true },
    })
    return row ? Buffer.from(row.bytes) : null
  },

  // The tree's delete cascades to Photo and from there to PhotoBytes, so by the time
  // this is called there is nothing left. It is here for an adapter whose bytes live
  // somewhere the cascade cannot reach.
  async removeTree() {},
}
