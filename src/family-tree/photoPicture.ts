/**
 * The browser's half of adding a photo: opening the file a person chose, and
 * drawing the part of it they cropped into the square JPEG that is sent.
 *
 * The decisions are made elsewhere and tested there: whether a file may be
 * cropped is ./photoCheck's, how big the square is ./photoCrop's. What is left
 * here is the canvas and the image element, which only a browser has.
 *
 * The picture is opened through an <img>, which draws it the right way up by
 * the orientation the file carries (`image-orientation: from-image` is every
 * browser's default), reports its size that way round, and is drawn to the
 * canvas that way round too. So the crop, the size check and the photo sent
 * all agree, and there is no rotate control to need.
 */

import { SIGNATURE_BYTES, checkPicture, type PictureCheckReason } from './photoCheck'
import { outputSide } from './photoCrop'

/** A chosen file, opened and ready to crop. Its `url` is the caller's to release. */
export interface OpenedPicture {
  url: string
  image: HTMLImageElement
  width: number
  height: number
}

export type OpenResult = { ok: true; picture: OpenedPicture } | { ok: false; reason: PictureCheckReason }

/** The part of the picture under the frame, in the picture's own pixels. */
export interface CropArea {
  x: number
  y: number
  width: number
  height: number
}

async function open(url: string): Promise<HTMLImageElement | null> {
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

/**
 * Open a chosen file for the crop, or say why it may not be cropped. Nothing
 * is kept of a refused file.
 */
export async function openChosenPicture(file: File): Promise<OpenResult> {
  const firstBytes = new Uint8Array(await file.slice(0, SIGNATURE_BYTES).arrayBuffer())
  const url = URL.createObjectURL(file)
  const image = await open(url)
  const size = image ? { width: image.naturalWidth, height: image.naturalHeight } : ('would-not-open' as const)
  const check = checkPicture({ declaredType: file.type, firstBytes, size })
  if (!check.ok || !image) {
    URL.revokeObjectURL(url)
    return { ok: false, reason: check.ok ? 'unreadable' : check.reason }
  }
  return { ok: true, picture: { url, image, width: image.naturalWidth, height: image.naturalHeight } }
}

/**
 * The cropped square as the JPEG that is sent: no larger than the crop was in
 * the source, and no larger than 640. Drawn over white first, so a transparent
 * PNG does not turn black. Redrawing it leaves the camera's metadata behind.
 */
export function encodeCrop(image: HTMLImageElement, area: CropArea): Promise<Blob> {
  const side = Math.max(1, outputSide(Math.min(area.width, area.height)))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const ink = canvas.getContext('2d')
  if (!ink) return Promise.reject(new Error('no canvas'))
  ink.fillStyle = '#ffffff'
  ink.fillRect(0, 0, side, side)
  ink.imageSmoothingQuality = 'high'
  ink.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, side, side)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('could not encode'))), 'image/jpeg', 0.9),
  )
}
