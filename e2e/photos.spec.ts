import { test, expect, type Page } from '@playwright/test'

/**
 * Photos where they are drawn: a person's box on the canvas and their entry.
 *
 * `?family&photo` gives Ada, the first person, the photo address
 * /trees/t-harness/photos/seeded; nobody else has one. The photo read is this
 * spec's to answer, with a few bytes of JPEG. `?photo=<value>` gives Ada that
 * value instead, for a field that is not an address.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()
const boxSlot = (page: Page, name: string) => node(page, name).locator('.ft-node-avatar')
const entrySlot = (page: Page) => page.locator('.ft-edit-panel .ft-edit-photo')

/** An 8×8 JPEG, made by the browser itself so nothing is read from disk. */
async function jpegBytes(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 8
    const ink = canvas.getContext('2d')!
    ink.fillStyle = '#3c78c8'
    ink.fillRect(0, 0, 8, 8)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg'))
    return [...new Uint8Array(await blob.arrayBuffer())]
  })
  return Buffer.from(bytes)
}

test('a person with a photo shows it on their box and in their entry; one without keeps the initial', async ({
  page,
}) => {
  const jpeg = await jpegBytes(page)
  let reads = 0
  await page.route('**/api/trees/t-harness/photos/seeded', (route) => {
    reads++
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg })
  })
  await page.goto('/editor-harness.html?family&photo')

  // On the canvas: Ada's face, in the same 30px square Ann keeps her initial in.
  const ada = boxSlot(page, 'Ada')
  await expect(ada).toHaveAttribute('data-portrait', 'photo')
  await expect(ada.locator('img')).toHaveAttribute('src', /^blob:/)
  await expect(ada.locator('img')).toHaveAttribute('alt', '')
  const ann = boxSlot(page, 'Ann')
  await expect(ann).toHaveAttribute('data-portrait', 'initial')
  await expect(ann).toHaveText('A')
  await expect(ann.locator('img')).toHaveCount(0)
  const [withPhoto, without] = [await ada.boundingBox(), await ann.boundingBox()]
  expect([withPhoto?.width, withPhoto?.height]).toEqual([without?.width, without?.height])

  // In her entry: the same photo, named, and still only the one read.
  await node(page, 'Ada').click()
  await expect(entrySlot(page)).toHaveAttribute('data-portrait', 'photo')
  await expect(entrySlot(page).getByRole('img', { name: 'Ada' })).toBeVisible()
  expect(reads).toBe(1)

  await node(page, 'Ann').click()
  await expect(entrySlot(page)).toHaveAttribute('data-portrait', 'initial')
  await expect(entrySlot(page)).toHaveText('A')
})

test('a photo field that is not an address shows the initial and is never fetched', async ({ page }) => {
  const elsewhere = 'https://photos.example.test/ada.jpg'
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.route('https://photos.example.test/**', (route) => route.abort())

  await page.goto(`/editor-harness.html?family&photo=${encodeURIComponent(elsewhere)}`)
  await node(page, 'Ada').click()

  await expect(entrySlot(page)).toHaveAttribute('data-portrait', 'initial')
  await expect(entrySlot(page)).toHaveText('A')
  await expect(page.locator('.ft-portrait img')).toHaveCount(0)
  // Not that address, and not the API with it tacked on either.
  expect(asked.filter((url) => url.startsWith('https://photos.example.test') || url.includes('/api/'))).toEqual([])
})
