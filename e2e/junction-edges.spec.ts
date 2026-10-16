import { test, expect, type Page } from '@playwright/test'

/**
 * Every line that runs through a ♥/◇ marker, against the real <Editor> over the
 * stubbed harness — no server, no Yjs, no tree of the user's anywhere near it.
 *
 * What this pins: React Flow reads `measured` as "this node has been through the
 * DOM", and drops the handle bounds of any node handed to it without one. An edge
 * with no handle bounds at one end is not drawn at all, and every line that says
 * anything about a couple ends on a marker — so a marker rebuilt bare takes all of
 * them off the canvas and leaves only the lines from a lone parent to a child.
 *
 * It is asserted on the *mutations* rather than the settled DOM because the loss
 * is not always permanent. React Flow re-measures a node when it notices the
 * bounds go missing, so against this harness the lines came back a frame later
 * and a settled assertion saw nothing wrong. Against the real stack, where two
 * syncs can land in one tick, the second finds them already missing, asks for
 * nothing, and they stay gone until a reload. One frame without them is the bug.
 */

/** Ann♥Bob and Ann♥Tyler either side of their markers, Cara's trunk, Dan's line. */
const DRAWN = [
  'j:union:u-bob->cara',
  'p-dan-ann',
  'u-bob:a',
  'u-bob:b',
  'u-tyler:a',
  'u-tyler:b',
].sort()

const edgeIds = (page: Page) =>
  page
    .locator('.react-flow__edge')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-id') ?? '').sort())

async function openHarness(page: Page, query = '?family') {
  await page.goto(`/editor-harness.html${query}`)
  await expect(page.locator('.react-flow__node-junction')).toHaveCount(2)
  await expect.poll(() => edgeIds(page)).toEqual(DRAWN)
}

/**
 * Every set of edge ids the canvas passes through from here on.
 *
 * A settled read cannot tell a canvas that never dropped a line from one that
 * dropped every line and put them back, and those are different bugs.
 */
async function recordEdgeSets(page: Page) {
  await page.evaluate(() => {
    const seen: string[][] = []
    ;(window as unknown as { __edgeSets: string[][] }).__edgeSets = seen
    const read = () =>
      [...document.querySelectorAll('.react-flow__edge')].map((e) => e.getAttribute('data-id') ?? '').sort()
    new MutationObserver(() => seen.push(read())).observe(document.querySelector('.react-flow__edges')!, {
      childList: true,
      subtree: true,
    })
  })
}

const edgeSets = (page: Page) =>
  page.evaluate(() => (window as unknown as { __edgeSets: string[][] }).__edgeSets)

const select = async (page: Page, name: string) => {
  await page.locator('.react-flow__node-person', { hasText: name }).first().click()
  await expect(page.locator('.ft-chip--child')).toBeVisible()
}

test('selecting a person never drops the lines through a marker, not even for a frame', async ({ page }) => {
  await openHarness(page)
  await recordEdgeSets(page)

  await select(page, 'Ann')
  await page.waitForTimeout(500)

  for (const set of await edgeSets(page)) {
    expect(set, 'a marker lost its handle bounds: only the lone-parent lines are left').toEqual(DRAWN)
  }
  expect(await edgeIds(page)).toEqual(DRAWN)
})

test('a chip never drops the lines through a marker, not even for a frame', async ({ page }) => {
  // ?apply makes the chip mint the person and edges TreeSession would, so the
  // people and the markers between them both change — which is the real path.
  await openHarness(page, '?family&apply')
  await select(page, 'Ann')
  await recordEdgeSets(page)

  // ＋ child asks whether the child is new before it adds anyone.
  await page.locator('.ft-chip--child').click()
  await page.getByRole('button', { name: 'Add a new person as Ann’s child' }).click()
  await page.waitForTimeout(500)

  // Ann is in two partnerships, so her new child gets no co-parent and hangs off
  // Ann alone: the existing lines are untouched and one straight line is added.
  const expected = [...DRAWN, 'p-n1'].sort()
  for (const set of await edgeSets(page)) {
    expect(set, 'a marker lost its handle bounds when the chip fired').toEqual(expected)
  }
  expect(await edgeIds(page)).toEqual(expected)
})
