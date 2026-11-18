import { test, expect, type Page } from '@playwright/test'
import { GIF, lastPhotoMiddle, pictureBytes } from './fixtures/pictures'

/**
 * Photos where they are drawn, and where they are added: a person's box on the
 * canvas and their entry, the photo control, the crop, and "This is me".
 *
 * `?family&photo` gives Ada, the first person, the photo address
 * /trees/t-harness/photos/seeded; nobody else has one. The photo read is this
 * spec's to answer, with a few bytes of JPEG. `?photo=<value>` gives Ada that
 * value instead, for a field that is not an address.
 *
 * Pictures are drawn by the browser and handed to the file input as bytes
 * (./fixtures/pictures): left half red, right half blue, so the photo sent
 * shows which part was cropped. The harness keeps it as `window.lastPhoto`.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()
const boxSlot = (page: Page, name: string) => node(page, name).locator('.ft-node-portrait')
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

const actions = (page: Page) => page.getByTestId('actions')
const control = (page: Page) => page.getByTestId('photo-control')
const fileInput = (page: Page) => page.getByTestId('photo-file')
const crop = (page: Page) => page.getByTestId('photo-crop')
const frame = (page: Page) => crop(page).locator('.ft-crop-frame')
const shown = (page: Page) => crop(page).locator('.reactEasyCrop_Image')
const zoom = (page: Page) => crop(page).getByRole('slider')
const refusal = (page: Page) => page.locator('.ft-photo-refusal')

/**
 * Every API call this file's pages make is answered here: a photo read with a
 * few bytes of JPEG, anything else refused. Nothing reaches the dev server.
 */
async function answerApi(page: Page) {
  const jpeg = await pictureBytes(page, { width: 8, height: 8 })
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, json: { error: 'not here' } }))
  await page.route('**/api/trees/t-harness/photos/*', (route) =>
    route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }),
  )
}

async function open(page: Page, query: string, name: string) {
  await page.goto(`/editor-harness.html?${query}`)
  await answerApi(page)
  await node(page, name).click()
  await expect(entrySlot(page)).toBeVisible()
}

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer) {
  await fileInput(page).setInputFiles({ name, mimeType, buffer })
}

/** The frame lies wholly on the picture: no strip of nothing down a side. */
async function expectFrameCovered(page: Page) {
  const [f, p] = [(await frame(page).boundingBox())!, (await shown(page).boundingBox())!]
  expect(f.x).toBeGreaterThanOrEqual(p.x - 0.5)
  expect(f.y).toBeGreaterThanOrEqual(p.y - 0.5)
  expect(f.x + f.width).toBeLessThanOrEqual(p.x + p.width + 0.5)
  expect(f.y + f.height).toBeLessThanOrEqual(p.y + p.height + 0.5)
}

const transformOf = (page: Page) => shown(page).evaluate((img) => (img as HTMLElement).style.transform)

/** Drag the picture under the frame with the mouse. */
async function drag(page: Page, dx: number) {
  const box = (await frame(page).boundingBox())!
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx / 2, from.y, { steps: 4 })
  await page.mouse.move(from.x + dx, from.y, { steps: 4 })
  await page.mouse.up()
}

test('an editor adds a photo: a wrong file is refused, then a JPEG is cropped and one square photo is sent', async ({
  page,
}) => {
  await open(page, 'family&apply', 'Ann')
  await expect(control(page)).toHaveAccessibleName('add a photo of Ann')
  await expect(fileInput(page)).toHaveAttribute('accept', 'image/jpeg,image/png')

  // A GIF, and a text file named like a picture: each refused in place, no crop.
  await choose(page, 'party.gif', 'image/gif', GIF)
  await expect(refusal(page)).toHaveText("that file isn't a JPEG or PNG picture. choose one that is")
  await choose(page, 'notes.jpg', 'image/jpeg', Buffer.from('not a picture at all'))
  await expect(refusal(page)).toHaveText("that file isn't a JPEG or PNG picture. choose one that is")
  await expect(crop(page)).toHaveCount(0)
  await expect(actions(page)).toHaveText('none')

  // A JPEG twice as wide as it is tall: the crop opens over it, the frame
  // covered, the focus inside, and the refusal gone.
  await choose(page, 'beach.jpg', 'image/jpeg', await pictureBytes(page, { width: 400, height: 200 }))
  await expect(crop(page)).toBeVisible()
  await expect(crop(page)).toHaveAccessibleName('A photo of Ann')
  await expect(refusal(page)).toHaveCount(0)
  await expect(frame(page)).toBeFocused()
  await expectFrameCovered(page)

  // The keyboard moves it, the mouse drags it, the slider and − zoom it; and
  // none of them can uncover the frame.
  const start = await transformOf(page)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => transformOf(page)).not.toBe(start)
  await drag(page, 400)
  await expectFrameCovered(page)
  // Five times would leave 40 of its 200 pixels: it stops at 64 of them.
  await expect(zoom(page)).toHaveAttribute('max', '3.125')
  await zoom(page).fill('3.125')
  await frame(page).focus()
  await page.keyboard.press('Minus')
  await expect(zoom(page)).toHaveValue('2.5')
  await expectFrameCovered(page)
  await zoom(page).fill('3.125')
  await drag(page, 600)
  await expectFrameCovered(page)

  // One photo sent: a square JPEG of the crop's own size. At the most zoom a
  // 200px-tall picture allows, the frame holds 64 source pixels.
  await page.getByTestId('use-photo').click()
  await expect(crop(page)).toHaveCount(0)
  await expect(actions(page)).toHaveText(/^setPhoto ann image\/jpeg \d+B 64x64$/)
  expect(await lastPhotoMiddle(page)).toBe('red')
  await expect(control(page)).toBeFocused()
  await expect(entrySlot(page)).toHaveAttribute('data-portrait', 'photo')

  // Pressing the photo now offers another or none. Another, cropped from the
  // other half at no zoom, is the full 200 pixels, and blue.
  await expect(control(page)).toHaveAccessibleName("change or remove Ann's photo")
  await control(page).click()
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'choose another' }).click()
  await (await picker).setFiles({
    name: 'beach.jpg',
    mimeType: 'image/jpeg',
    buffer: await pictureBytes(page, { width: 400, height: 200 }),
  })
  await expect(crop(page)).toBeVisible()
  await drag(page, -600)
  await page.getByTestId('use-photo').click()
  await expect(crop(page)).toHaveCount(0)
  await expect(actions(page)).toHaveText(/ \| setPhoto ann image\/jpeg \d+B 200x200$/)
  expect(await lastPhotoMiddle(page)).toBe('blue')

  // And remove takes it away at once.
  await control(page).click()
  await page.getByRole('button', { name: 'remove', exact: true }).click()
  await expect(actions(page)).toHaveText(/ \| removePhoto ann$/)
  await expect(entrySlot(page)).toHaveAttribute('data-portrait', 'initial')
})

test('cancel, Escape and Delete during the crop record nothing; a failed save keeps the crop open', async ({ page }) => {
  await open(page, 'family', 'Ann')
  const picture = await pictureBytes(page, { width: 300, height: 300 })

  // Delete and Backspace, with the frame focused, remove nobody and ask nothing.
  await choose(page, 'ann.jpg', 'image/jpeg', picture)
  await expect(frame(page)).toBeFocused()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Backspace')
  await expect(page.locator('.ft-remove-dialog')).toHaveCount(0)
  await expect(crop(page)).toBeVisible()

  await crop(page).getByRole('button', { name: 'cancel' }).click()
  await expect(crop(page)).toHaveCount(0)
  await expect(control(page)).toBeFocused()

  await choose(page, 'ann.jpg', 'image/jpeg', picture)
  await expect(crop(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(crop(page)).toHaveCount(0)
  await expect(control(page)).toBeFocused()
  // Escape closed the crop and nothing else: Ann is still open.
  await expect(page.locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Ann')
  await expect(actions(page)).toHaveText('none')

  // A save that fails leaves the crop open, saying why, ready to press again.
  await open(page, 'family&photoFail', 'Ann')
  await choose(page, 'ann.jpg', 'image/jpeg', picture)
  await page.getByTestId('use-photo').click()
  await expect(crop(page).getByRole('alert')).toHaveText("that didn't go through. try again in a moment")
  await expect(page.getByTestId('use-photo')).toHaveText('use photo')
  await expect(page.getByTestId('use-photo')).toHaveAttribute('aria-disabled', 'false')
  await expect(actions(page)).toHaveText(/^setPhoto ann image\/jpeg \d+B 300x300$/)
})

test('a viewer marks themselves, then has the photo control on their own entry and nowhere else', async ({ page }) => {
  await open(page, 'family&viewer&apply', 'Ann')
  const mark = page.getByTestId('self-mark')

  // Nothing to change on anyone, but "This is me" on someone nobody has marked.
  await expect(control(page)).toHaveCount(0)
  await mark.getByRole('button', { name: 'This is me' }).click()
  await expect(actions(page)).toHaveText('markSelf ann')

  // Now Ann is them: the entry says so, and her photo is theirs to change.
  await expect(mark).toContainText('this is you')
  await expect(mark.getByRole('button', { name: "This isn't me" })).toBeVisible()
  await expect(control(page)).toHaveAccessibleName('add a photo of Ann')
  // Nothing else in it is: no field, no bin.
  await expect(page.locator('.ft-edit-panel :is(input:not([type="file"]), textarea, select)')).toHaveCount(0)
  await expect(page.locator('.ft-edit-trash')).toHaveCount(0)

  // Bob is not them: no control, and "This is me" to move the mark.
  await node(page, 'Bob').click()
  await expect(control(page)).toHaveCount(0)
  await expect(mark.getByRole('button', { name: 'This is me' })).toBeVisible()

  // Someone another member marked is offered to nobody, and nothing is said.
  await open(page, 'family&viewer&me=ann&taken=bob', 'Bob')
  await expect(mark).toHaveCount(0)
  await expect(control(page)).toHaveCount(0)
  await node(page, 'Ann').click()
  await expect(control(page)).toBeVisible()
  await node(page, 'Cara').click()
  await expect(control(page)).toHaveCount(0)
  await expect(mark.getByRole('button', { name: 'This is me' })).toBeVisible()
})
