import { test, expect, type Page } from '@playwright/test'
import { lastPhotoMiddle, pictureBytes } from './fixtures/pictures'

/**
 * Adding a photo on a phone: the control in the sheet's entry, the crop as the
 * whole screen, a pinch to zoom, and "use photo".
 *
 * The picture is drawn by the browser and handed over as bytes; nothing is
 * read from disk. Every API call is answered here, so nothing reaches a server.
 */

// A real 390px layout with a finger for a pointer, as in mobile-entry.spec.ts:
// under `isMobile` the harness page would be laid out 980px wide and scaled.
test.use({ isMobile: false, hasTouch: true, viewport: { width: 390, height: 664 } })

const crop = (page: Page) => page.getByTestId('photo-crop')

/** Two fingers moving apart over the picture, sent as real touch events. */
async function pinchOut(page: Page) {
  const stage = (await crop(page).locator('.ft-crop-stage').boundingBox())!
  const middle = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 }
  const cdp = await page.context().newCDPSession(page)
  const fingers = (apart: number) => [
    { x: middle.x - apart, y: middle.y, id: 1 },
    { x: middle.x + apart, y: middle.y, id: 2 },
  ]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(30) })
  for (let apart = 40; apart <= 120; apart += 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(apart) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

test('on a phone the photo is added from the sheet, cropped full screen with a pinch, and sent', async ({ page }) => {
  await page.goto('/editor-harness.html?family&mobile&apply')
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, json: { error: 'not here' } }))
  const answer = await pictureBytes(page, { width: 8, height: 8 })
  await page.route('**/api/trees/t-harness/photos/*', (route) =>
    route.fulfill({ status: 200, contentType: 'image/jpeg', body: answer }),
  )

  await page.locator('.react-flow__node-person', { hasText: 'Ann' }).first().tap()
  const control = page.locator('.ft-sheet').getByTestId('photo-control')
  await expect(control).toHaveAccessibleName('add a photo of Ann')

  // The slot opens the phone's own picker.
  const picker = page.waitForEvent('filechooser')
  await control.tap()
  await (await picker).setFiles({
    name: 'IMG_0001.jpg',
    mimeType: 'image/jpeg',
    buffer: await pictureBytes(page, { width: 900, height: 600, right: '#d22020' }),
  })

  // The crop is the whole screen.
  await expect(crop(page)).toBeVisible()
  const sheet = (await crop(page).boundingBox())!
  expect([Math.round(sheet.width), Math.round(sheet.height)]).toEqual([390, 664])

  // Two fingers apart zoom in, and the slider says so.
  const zoom = crop(page).getByRole('slider')
  await expect(zoom).toHaveValue('1')
  await pinchOut(page)
  await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.5)

  await crop(page).getByTestId('use-photo').tap()
  await expect(crop(page)).toHaveCount(0)
  // Zoomed in, the crop holds fewer than the picture's 600 pixels, and the
  // photo sent is that many, square.
  const sent = (await page.getByTestId('actions').textContent()) ?? ''
  const [, side] = /^setPhoto ann image\/jpeg \d+B (\d+)x\1$/.exec(sent) ?? []
  expect(Number(side)).toBeGreaterThanOrEqual(64)
  expect(Number(side)).toBeLessThan(400)
  expect(await lastPhotoMiddle(page)).toBe('red')
  await expect(page.locator('.ft-sheet .ft-edit-photo')).toHaveAttribute('data-portrait', 'photo')
})
