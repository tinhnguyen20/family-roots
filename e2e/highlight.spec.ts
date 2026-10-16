import { test, expect, type Page } from '@playwright/test'

/**
 * Highlighting relatives, against the real <Editor> and the real canvas.
 *
 * The `?sides` harness seeds three generations either side of Kim — Maya══Miguel
 * over Alice══Uwe and Mona, Pia══Paul over Dave — so every reading has something
 * to include and something to leave out.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const nodeFor = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()

/** The toolbar, by what a screen reader is told it is: there is no title to read. */
const toolbar = (page: Page, name: string) => page.getByRole('group', { name: `Highlight around ${name}` })
const anyToolbar = (page: Page) => page.getByRole('group', { name: /^Highlight around / })
/** The note that says how to use the canvas, by its words. */
const hint = (page: Page) => page.getByText('click a person → add relatives around them · drag to move')
const option = (page: Page, id: string) => page.locator(`[data-highlight="${id}"]`)
const dimmed = (page: Page) => page.locator('.ft-node--dimmed')

/** The names of the people currently faded back. */
async function dimmedNames(page: Page): Promise<string[]> {
  const names = await dimmed(page).locator('.ft-node-name').allInnerTexts()
  return names.sort()
}

/** The tree changing underneath, the way a collaborator's edit arrives; see the harness. */
const collaborator = (page: Page, change: 'link' | 'unlink', parentId: string, childId: string) =>
  page.evaluate(
    ([how, parent, child]) =>
      (window as unknown as { collaborator: Record<string, (p: string, c: string) => void> }).collaborator[how](parent, child),
    [change, parentId, childId],
  )

/**
 * Whether an option's words are wider than the room it has been given, which
 * is what being cut short means. Read off the text itself and the option's own
 * edges, so it does not matter how the cut is made.
 */
const cutShort = (page: Page, id: string) =>
  option(page, id).evaluate((el) => {
    const words = document.createRange()
    words.selectNodeContents(el)
    return words.getBoundingClientRect().width > el.getBoundingClientRect().width
  })

interface Box {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

/**
 * Where the toolbar, its options, the search field and the canvas are standing,
 * read in one go so nothing can move between two measurements. The specs below
 * compare these with each other and never with a number of pixels.
 */
function layout(page: Page) {
  return page.evaluate(() => {
    const box = (el: Element | null | undefined) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    }
    const bar = document.querySelector('[role="group"][aria-label^="Highlight around "]')
    return {
      toolbar: box(bar),
      options: [...(bar?.querySelectorAll('[data-highlight]') ?? [])].map((el) => box(el)!),
      search: box(document.querySelector('.ft-search-field')),
      canvas: box(document.querySelector('.ft-canvas'))!,
    }
  })
}

/**
 * The same, once it has stopped moving: selecting someone slides the sidebar
 * open, and the canvas narrows under everything on it for as long as that takes.
 */
async function settledLayout(page: Page) {
  let last = await layout(page)
  for (let tries = 0; tries < 30; tries++) {
    // Apart in time, not just in order: two readings inside one frame agree
    // whether or not anything is moving.
    await page.waitForTimeout(100)
    const next = await layout(page)
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the canvas never stopped moving')
}

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * One row: every option starts where the one before it ended, and none of them
 * is on a line below another. Said as bands that overlap rather than edges that
 * match, because the option under the pointer lifts a pixel off the paper.
 */
function expectOneRow(options: Box[]) {
  expect(options.length).toBeGreaterThan(0)
  for (const [i, o] of options.entries()) {
    const middle = (o.top + o.bottom) / 2
    expect(middle, 'no option is on a line of its own').toBeGreaterThan(options[0].top)
    expect(middle, 'no option is on a line of its own').toBeLessThan(options[0].bottom)
    if (i > 0) expect(o.left, 'options run left to right').toBeGreaterThanOrEqual(options[i - 1].right)
  }
}

/** Inside the canvas, with nothing hanging over an edge. */
function expectInside(inner: Box, outer: Box) {
  expect(inner.left).toBeGreaterThanOrEqual(outer.left)
  expect(inner.right).toBeLessThanOrEqual(outer.right)
  expect(inner.top).toBeGreaterThanOrEqual(outer.top)
  expect(inner.bottom).toBeLessThanOrEqual(outer.bottom)
}

test.describe('highlighting a person\'s relatives', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('the hint gives its corner to the toolbar once someone is selected', async ({ page }) => {
    await expect(hint(page)).toBeVisible()
    await expect(anyToolbar(page)).toHaveCount(0)

    await nodeFor(page, 'Kim').click()

    await expect(toolbar(page, 'Kim')).toBeVisible()
    await expect(hint(page)).toHaveCount(0)
  })

  test('the two sides are named off the parents\' sex', async ({ page }) => {
    await nodeFor(page, 'Kim').click()

    await expect(option(page, 'immediate')).toHaveText('Immediate family')
    await expect(option(page, 'side:mona')).toHaveText("Mom's side")
    await expect(option(page, 'side:dave')).toHaveText("Dad's side")
  })

  test('nothing is dimmed until a reading is picked', async ({ page }) => {
    await nodeFor(page, 'Kim').click()

    await expect(dimmed(page)).toHaveCount(0)
  })

  test('immediate family lights the household and dims everyone else', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'immediate').click()

    // Kim, Mona, Dave and Sara stay; the grandparents, the aunt, her husband and
    // the cousin fade.
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe'])
  })

  test("Mom's side leaves out the other side, and nobody else", async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()

    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
  })

  test("Dad's side leaves out Mom's line but keeps Mom, who is his partner", async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:dave').click()

    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Uwe'])
  })

  test('the lines between dimmed people fade with them', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(page.locator('.react-flow__edge.ft-edge--dimmed')).toHaveCount(0)

    await option(page, 'side:mona').click()

    // Pia and Paul's marriage, and their line down to Dave.
    await expect(page.locator('.react-flow__edge.ft-edge--dimmed')).not.toHaveCount(0)
  })

  test('a marker between a lit person and a dimmed one fades too', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:dave').click()

    // Mona is lit as Dave's partner, but her parents are not: the mark that means
    // the two of them cannot stay full-strength on half a couple.
    await expect(page.locator('.ft-junction--dimmed')).toHaveCount(2)
  })

  test('pressing the reading that is already on puts the whole tree back', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()
    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'true')

    await option(page, 'side:mona').click()

    await expect(dimmed(page)).toHaveCount(0)
    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'false')
  })

  test('pressing another reading switches to it in one press', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()

    await option(page, 'side:dave').click()

    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'false')
    await expect(option(page, 'side:dave')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Uwe'])
  })

  test('the row is its options and nothing else: no title, no "show everyone"', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    // With a reading on, which is when the old note grew its second line.
    await option(page, 'immediate').click()

    await expect(toolbar(page, 'Kim').getByRole('button')).toHaveText(['Immediate family', "Mom's side", "Dad's side"])
    await expect(toolbar(page, 'Kim')).toHaveText("Immediate familyMom's sideDad's side")
    await expect(page.getByText('show everyone')).toHaveCount(0)
  })

  test('selecting someone else clears the reading rather than carrying it over', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()

    await nodeFor(page, 'Cleo').click()

    await expect(dimmed(page)).toHaveCount(0)
    await expect(toolbar(page, 'Cleo')).toBeVisible()
    await expect(toolbar(page, 'Kim')).toHaveCount(0)
    await expect(toolbar(page, 'Cleo').getByRole('button', { pressed: true })).toHaveCount(0)
  })

  test('clicking the paper lets go of the person, the reading and the toolbar', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'immediate').click()

    // Low on the paper: the top of it is where the search box and the toolbar are.
    await page.locator('.react-flow__pane').click({ position: { x: 5, y: 300 } })

    await expect(dimmed(page)).toHaveCount(0)
    await expect(anyToolbar(page)).toHaveCount(0)
    await expect(hint(page)).toBeVisible()
  })

  test('a person with no recorded parents is offered immediate family alone', async ({ page }) => {
    await nodeFor(page, 'Maya').click()

    await expect(toolbar(page, 'Maya').getByRole('button')).toHaveText(['Immediate family'])
  })

  test('clicking a highlight option does not pan the canvas underneath it', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    const before = await page.getByTestId('viewports').innerText()

    await option(page, 'side:mona').click()

    await expect(page.getByTestId('viewports')).toHaveText(before)
  })
})

test.describe('the toolbar without a mouse', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('Tab reaches each option, and Enter and Space press it', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'immediate').focus()

    await page.keyboard.press('Enter')
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe'])

    await page.keyboard.press('Tab')
    await expect(option(page, 'side:mona')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(option(page, 'side:mona')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])

    await page.keyboard.press('Tab')
    await expect(option(page, 'side:dave')).toBeFocused()

    // And the key that turned a reading on turns it off.
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Space')
    await expect(dimmed(page)).toHaveCount(0)
  })
})

test.describe('the toolbar while somebody else is editing', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('a parent a collaborator records becomes a side to press', async ({ page }) => {
    await nodeFor(page, 'Maya').click()
    await expect(toolbar(page, 'Maya').getByRole('button')).toHaveText(['Immediate family'])

    await collaborator(page, 'link', 'pia', 'maya')

    await expect(toolbar(page, 'Maya').getByRole('button')).toHaveText(['Immediate family', "Mom's side"])
  })

  test('unrecording the parent whose side is on ends the reading rather than fading everyone', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])

    await collaborator(page, 'unlink', 'mona', 'kim')

    await expect(toolbar(page, 'Kim').getByRole('button')).toHaveText(['Immediate family', "Dad's side"])
    await expect(toolbar(page, 'Kim').getByRole('button', { pressed: true })).toHaveCount(0)
    await expect(dimmed(page)).toHaveCount(0)
  })
})

test.describe('the toolbar for someone nobody has named', () => {
  test('they are selected like anyone else, so they get it like anyone else', async ({ page }) => {
    await page.goto('/editor-harness.html?crowd')

    await page.locator('.react-flow__node[data-id="unnamed"]').click()

    await expect(toolbar(page, 'this person').getByRole('button')).toHaveText(['Immediate family'])
  })
})

test.describe('a side named off a long name', () => {
  const KHAI = "Nguyễn Thị Minh Khai's side"
  const BART = "Bartholomew Cunningham's side"

  test('is cut short on screen and still says all of it', async ({ page }) => {
    await page.goto('/editor-harness.html?namedsides')
    await nodeFor(page, 'Lan').click()

    // Found by the whole label: that is what a screen reader is read.
    await expect(toolbar(page, 'Lan').getByRole('button', { name: KHAI, exact: true })).toBeVisible()
    await expect(toolbar(page, 'Lan').getByRole('button', { name: BART, exact: true })).toBeVisible()
    await expect(option(page, 'side:khai')).toHaveAttribute('title', KHAI)
    await expect(option(page, 'side:bart')).toHaveAttribute('title', BART)

    expect(await cutShort(page, 'side:khai')).toBe(true)
    expect(await cutShort(page, 'side:bart')).toBe(true)
    expect(await cutShort(page, 'immediate')).toBe(false)

    const { toolbar: bar, options, search, canvas } = await settledLayout(page)
    expectOneRow(options)
    expectInside(bar!, canvas)
    // Long names do not cost the row its place beside the search field.
    expect(bar!.top).toBeLessThan(search!.bottom)
    expect(overlap(bar!, search!)).toBe(false)
  })

  test('on a phone the names give way and "Immediate family" does not', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?namedsides&mobile')
    await nodeFor(page, 'Lan').click()
    await expect(toolbar(page, 'Lan')).toBeVisible()

    const { toolbar: bar, options, canvas } = await settledLayout(page)

    expectOneRow(options)
    expectInside(bar!, canvas)
    expect(await cutShort(page, 'immediate')).toBe(false)
    expect(await cutShort(page, 'side:khai')).toBe(true)
    expect(await cutShort(page, 'side:bart')).toBe(true)
  })

  test('a short name is not cut at all', async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await nodeFor(page, 'Kim').click()

    for (const id of ['immediate', 'side:mona', 'side:dave']) expect(await cutShort(page, id)).toBe(false)
  })
})

test.describe('the room the toolbar takes on a wide screen', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('the options stand in one row, with or without a reading on', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(toolbar(page, 'Kim')).toBeVisible()
    const plain = await settledLayout(page)
    expectOneRow(plain.options)

    await option(page, 'immediate').click()
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')
    const lit = await settledLayout(page)

    expectOneRow(lit.options)
    // The old note grew a line when a reading went on. The row does not.
    expect(lit.toolbar!.height).toBe(plain.toolbar!.height)
  })

  test('it shares the top of the canvas with search: same line, no taller, not touching', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(toolbar(page, 'Kim')).toBeVisible()

    const { toolbar: bar, search, canvas } = await settledLayout(page)

    expect(bar!.height).toBeLessThanOrEqual(search!.height)
    expect(bar!.top).toBeGreaterThanOrEqual(search!.top)
    expect(bar!.bottom).toBeLessThanOrEqual(search!.bottom)
    expect(overlap(bar!, search!)).toBe(false)
    expectInside(bar!, canvas)
    // Against the right edge, where the hint was: nearer to it than to the search field.
    expect(canvas.right - bar!.right).toBeLessThan(bar!.left - search!.right)
  })

  test('where the two cannot share a line, the toolbar drops under the search field', async ({ page }) => {
    // The narrowest canvas the wide layout has: its smallest window, sidebar open.
    await page.setViewportSize({ width: 780, height: 720 })
    await nodeFor(page, 'Kim').click()
    await expect(toolbar(page, 'Kim')).toBeVisible()

    const { toolbar: bar, options, search, canvas } = await settledLayout(page)

    expect(bar!.top).toBeGreaterThanOrEqual(search!.bottom)
    // Directly under it, not somewhere down the canvas.
    expect(bar!.top - search!.bottom).toBeLessThan(search!.height)
    expect(canvas.right - bar!.right).toBeLessThan(bar!.left - canvas.left)
    expectInside(bar!, canvas)
    expectOneRow(options)
  })

  test('the search field stays where it is when the toolbar comes and goes', async ({ page }) => {
    await page.setViewportSize({ width: 780, height: 720 })
    await nodeFor(page, 'Kim').click()
    await expect(toolbar(page, 'Kim')).toBeVisible()
    const withToolbar = (await settledLayout(page)).search

    // Letting go of Kim takes the toolbar away and leaves the sidebar open, so
    // the canvas is the same size for both measurements.
    await page.locator('.react-flow__pane').click({ position: { x: 5, y: 300 } })
    await expect(anyToolbar(page)).toHaveCount(0)

    expect((await settledLayout(page)).search).toEqual(withToolbar)
  })

  test('at every width in between, the two never overlap and the row stays whole', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(toolbar(page, 'Kim')).toBeVisible()

    for (const width of [780, 840, 900, 960, 1020, 1080, 1140, 1280]) {
      await page.setViewportSize({ width, height: 720 })
      const { toolbar: bar, options, search, canvas } = await settledLayout(page)

      expect(overlap(bar!, search!), `toolbar over the search field at ${width}px`).toBe(false)
      expectInside(bar!, canvas)
      expectOneRow(options)
    }
  })
})

test.describe('highlighting as a reader', () => {
  // Highlighting reads nothing a viewer may not see and changes nothing, so it is
  // offered in full — unlike the ＋ chips beside a selected node.
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides&viewer'))

  test('a viewer gets the toolbar in full and no edit chips', async ({ page }) => {
    await expect(page.getByText('read-only · click a person to see their details')).toBeVisible()

    await nodeFor(page, 'Kim').click()

    await expect(toolbar(page, 'Kim').getByRole('button')).toHaveText(['Immediate family', "Mom's side", "Dad's side"])
    await expect(page.locator('.ft-chip')).toHaveCount(0)

    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
  })
})

test.describe('highlighting in the phone shell', () => {
  // The narrow layout at the size of a phone, in the desktop project on purpose:
  // the touch project lays this page out 980px wide and scales it down, so what
  // fits a phone is only true to size here. Fingers are mobile-highlight.spec.ts.
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?sides&mobile')
  })

  const canvas = (page: Page) => page.locator('.ft-canvas')
  const sheet = (page: Page) => page.locator('.ft-sheet')
  const sheetHandle = (page: Page) => sheet(page).locator('.ft-sheet-handle')
  const ring = (page: Page, name: string) => nodeFor(page, name).locator('.ft-node-selected-ring')

  /** Selects someone and waits for the sheet to have risen over them. */
  async function select(page: Page, name: string) {
    await nodeFor(page, name).click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
  }

  test('nothing stands in the corner until someone is selected', async ({ page }) => {
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await expect(anyToolbar(page)).toHaveCount(0)
  })

  test('the toolbar is on the canvas, and the sheet carries no highlight options', async ({ page }) => {
    await select(page, 'Kim')

    await expect(canvas(page).getByRole('group', { name: 'Highlight around Kim' })).toBeVisible()
    await expect(sheet(page).locator('[data-highlight]')).toHaveCount(0)
    await expect(sheet(page).getByText('Immediate family')).toHaveCount(0)

    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
  })

  test('putting the sheet away keeps the person, the reading and the toolbar', async ({ page }) => {
    await select(page, 'Kim')
    await option(page, 'immediate').click()
    const reading = ['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe']
    expect(await dimmedNames(page)).toEqual(reading)

    await sheetHandle(page).click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')

    await expect(ring(page, 'Kim')).toBeVisible()
    await expect(toolbar(page, 'Kim')).toBeVisible()
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')
    expect(await dimmedNames(page)).toEqual(reading)

    // And it is still a control with the sheet out of the way, which is the point.
    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('the row fits across a phone held upright', async ({ page }) => {
    await select(page, 'Kim')

    const { toolbar: bar, options, canvas } = await settledLayout(page)

    expectOneRow(options)
    expectInside(bar!, canvas)
    for (const id of ['immediate', 'side:mona', 'side:dave']) expect(await cutShort(page, id)).toBe(false)
  })

  test('the sheet rising and falling does not move the toolbar', async ({ page }) => {
    await select(page, 'Kim')
    const up = (await settledLayout(page)).toolbar

    await sheetHandle(page).click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')

    expect((await settledLayout(page)).toolbar).toEqual(up)
  })

  test('while a relative is being picked the toolbar is away, and back with its reading afterwards', async ({ page }) => {
    await select(page, 'Kim')
    await option(page, 'immediate').click()

    await page.locator('.react-flow__node-person').getByText('＋ child', { exact: true }).click()
    await page.getByRole('button', { name: 'Choose someone already in the tree as Kim’s child' }).click()
    await expect(page.locator('[data-picking]')).toBeVisible()
    await expect(anyToolbar(page)).toHaveCount(0)

    await page.locator('[data-picking]').getByText('✕ cancel').click()

    await expect(page.locator('[data-picking]')).toHaveCount(0)
    await expect(toolbar(page, 'Kim')).toBeVisible()
    await expect(option(page, 'immediate')).toHaveAttribute('aria-pressed', 'true')
  })

  test('closing the entry lets go of the person, the reading and the toolbar', async ({ page }) => {
    await select(page, 'Kim')
    await option(page, 'immediate').click()

    await sheet(page).getByRole('button', { name: 'Close', exact: true }).click()

    await expect(anyToolbar(page)).toHaveCount(0)
    await expect(dimmed(page)).toHaveCount(0)
  })
})

test.describe('highlighting as a reader, in the phone shell', () => {
  test('a viewer gets the toolbar in full there too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?sides&viewer&mobile')

    await nodeFor(page, 'Kim').click()

    await expect(toolbar(page, 'Kim').getByRole('button')).toHaveText(['Immediate family', "Mom's side", "Dad's side"])
    await expect(page.locator('.ft-chip')).toHaveCount(0)
    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])
  })
})
