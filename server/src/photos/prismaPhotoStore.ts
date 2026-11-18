import { prisma } from '../prisma.js'
import type { PhotoStore } from './store.js'
import { PhotoQuotaRefused } from './store.js'
import { uploadAllowance } from './uploadAllowance.js'

/** Lock namespaces for pg_advisory_xact_lock's two-key form. */
const UPLOADER_LOCK = 7101
const TREE_LOCK = 7102

/**
 * The production adapter at the photo store's seam, and the only code that touches the
 * PhotoBytes table. The record and its bytes are written together, so a photo is never
 * half kept. Tests supply their own store.
 */
export const prismaPhotoStore: PhotoStore = {
  async put(photo) {
    const data = {
        treeId: photo.treeId,
        uploaderId: photo.uploaderId,
        byteSize: photo.jpeg.length,
        width: photo.width,
        height: photo.height,
        bytes: { create: { bytes: new Uint8Array(photo.jpeg) } },
    }
    if (!photo.quota) return (await prisma.photo.create({ data, select: { id: true } })).id
    const quota = photo.quota
    // Under per-uploader and per-tree advisory locks (always taken in this order), the
    // limits are counted again and the rows written, so a burst cannot all pass the count.
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${UPLOADER_LOCK}, hashtext(${photo.uploaderId}))`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${TREE_LOCK}, hashtext(${photo.treeId}))`
      const now = new Date()
      const recent = await tx.photo.findMany({
        where: { uploaderId: photo.uploaderId, createdAt: { gt: new Date(now.getTime() - quota.perUploader.windowMs) } },
        orderBy: { createdAt: 'desc' },
        take: quota.perUploader.perWindow,
        select: { createdAt: true },
      })
      const allowance = uploadAllowance(
        recent.map((r) => r.createdAt),
        { ...quota.perUploader, now },
      )
      if (!allowance.allowed) throw new PhotoQuotaRefused('uploader', allowance.retryAfterSeconds)
      if ((await tx.photo.count({ where: { treeId: photo.treeId } })) >= quota.perTree) {
        throw new PhotoQuotaRefused('tree', 0)
      }
      return (await tx.photo.create({ data, select: { id: true } })).id
    }, { timeout: 15000 })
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
