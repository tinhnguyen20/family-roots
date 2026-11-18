import type { Page } from '@playwright/test'

/**
 * Pictures for the photo specs, drawn by the browser under test and handed
 * back as bytes, so nothing is ever read from the disk of whoever runs them.
 *
 * The left half is one colour and the right half another, so a spec can tell
 * from the photo sent which part of the picture was cropped.
 */
export async function pictureBytes(
  page: Page,
  { width, height, type = 'image/jpeg', left = '#d22020', right = '#2040d2' }: PictureSpec,
): Promise<Buffer> {
  const bytes = await page.evaluate(
    async ({ width, height, type, left, right }) => {
      const canvas = new OffscreenCanvas(width, height)
      const ink = canvas.getContext('2d')!
      ink.fillStyle = left
      ink.fillRect(0, 0, width / 2, height)
      ink.fillStyle = right
      ink.fillRect(width / 2, 0, width - width / 2, height)
      const blob = await canvas.convertToBlob({ type, quality: 0.95 })
      return [...new Uint8Array(await blob.arrayBuffer())]
    },
    { width, height, type, left, right },
  )
  return Buffer.from(bytes)
}

export interface PictureSpec {
  width: number
  height: number
  type?: 'image/jpeg' | 'image/png'
  left?: string
  right?: string
}

/** A 1×1 GIF: a real picture, of a kind the photo control does not take. */
export const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64')

/**
 * The colour at the middle of the last photo the harness was handed
 * (`window.lastPhoto`), as 'red', 'blue' or what it was.
 */
export function lastPhotoMiddle(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const photo = (window as unknown as { lastPhoto: Blob }).lastPhoto
    const bitmap = await createImageBitmap(photo)
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ink = canvas.getContext('2d')!
    ink.drawImage(bitmap, 0, 0)
    const [r, g, b] = ink.getImageData(Math.floor(bitmap.width / 2), Math.floor(bitmap.height / 2), 1, 1).data
    if (r > 150 && g < 90 && b < 90) return 'red'
    if (b > 150 && r < 90 && g < 110) return 'blue'
    return `rgb(${r},${g},${b})`
  })
}
