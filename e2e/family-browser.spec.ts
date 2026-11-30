import { test, expect, type Page } from '@playwright/test'

/**
 * Stepping through a tree one family at a time, against the real <Editor> and
 * the real canvas.
 *
 * `?sides` seeds two families at the bottom of the tree with grandparents on
 * both sides: Alice and Uwe with Cleo on the left, Mona and Dave with Kim and
 * Sara on the right. Maya and Miguel are over Alice and Mona, Pia and Paul over
 * Dave, and nobody is recorded over Uwe. `?clan` has three bottom families, a
 * generation to climb through, and one family too wide for a phone.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const bar = (page: Page) => page.getByRole('group', { name: 'Browse families' })
const next = (page: Page) => page.getByRole('button', { name: 'Next family' })
/** The note above the bar, by what a screen reader is told it is. */
const note = (page: Page) => page.getByRole('group', { name: 'Whose children the parents are' })
const noteLines = (page: Page) => note(page).getByRole('paragraph')
/** A name in the note that goes up to that person's family. */
const grandparent = (page: Page, name: string) => note(page).getByRole('button', { name: new RegExp(`^${name}`) })

/** The names of the people currently faded back. */
async function dimmedNames(page: Page): Promise<string[]> {
  const names = await page.locator('.ft-node--dimmed .ft-node-name').allInnerTexts()
  return names.sort()
}

/** Everyone in `?sides` but these, which is how a lit family is read off the canvas. */
const SIDES = ['Alice', 'Cleo', 'Dave', 'Kim', 'Maya', 'Miguel', 'Mona', 'Paul', 'Pia', 'Sara', 'Uwe']
const allBut = (...lit: string[]) => SIDES.filter((name) => !lit.includes(name))

const LEFT = ['Alice', 'Uwe', 'Cleo']
const RIGHT = ['Mona', 'Dave', 'Kim', 'Sara']

interface Box {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

/**
 * Where the canvas, everything floating over it and the named people are
 * standing, and how far in the canvas is zoomed — read in one go, so nothing
 * can move between two measurements. The specs below compare these with each
 * other and never with a number of pixels.
 */
function layout(page: Page, names: string[] = []) {
  return page.evaluate((people) => {
    const box = (el: Element | null | undefined) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    }
    const tags = [...document.querySelectorAll('.ft-node-name')]
    const transform = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')!).transform)
    const group = (name: string) => document.querySelector(`[role="group"][aria-label="${name}"]`)
    return {
      canvas: box(document.querySelector('.ft-canvas'))!,
      // The bar as it is drawn: the arrows' group, and whatever stands in the bar beside it.
      bar: box(group('Browse families')?.parentElement),
      note: box(group('Whose children the parents are')),
      search: box(document.querySelector('.ft-search-field')),
      zoomControls: box(document.querySelector('.react-flow__controls'))!,
      people: people.map((name) => box(tags.find((el) => el.getAttribute('title') === name)?.closest('.react-flow__node'))!),
      viewport: { x: Math.round(transform.e), y: Math.round(transform.f), zoom: Number(transform.a.toFixed(3)) } }
  }, names)
}

/** The same, once it has stopped moving: a step glides, and a sidebar slides. */
async function settledLayout(page: Page, names: string[] = []) {
  let last = await layout(page, names)
  for (let tries = 0; tries < 40; tries++) {
    // Apart in time, not just in order: two readings inside one frame agree
    // whether or not anything is moving. Longer than the canvas waits before
    // framing a family again after a resize.
    await page.waitForTimeout(200)
    const next = await layout(page, names)
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the canvas never stopped moving')
}

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

function expectInside(inner: Box, outer: Box, what: string) {
  expect(inner.left, `${what}: left edge`).toBeGreaterThanOrEqual(outer.left)
  expect(inner.right, `${what}: right edge`).toBeLessThanOrEqual(outer.right)
  expect(inner.top, `${what}: top edge`).toBeGreaterThanOrEqual(outer.top)
  expect(inner.bottom, `${what}: bottom edge`).toBeLessThanOrEqual(outer.bottom)
}

/** Whole really means whole: inside the canvas, and under nothing that floats over it. */
function expectWhole(seen: Awaited<ReturnType<typeof layout>>, names: string[]) {
  for (const [i, person] of seen.people.entries()) {
    expectInside(person, seen.canvas, `${names[i]} in the canvas`)
    for (const [what, cover] of Object.entries({ bar: seen.bar, note: seen.note, search: seen.search, 'zoom controls': seen.zoomControls })) {
      if (cover) expect(overlap(person, cover), `${names[i]} under the ${what}`).toBe(false)
    }
  }
}

test.describe('the family bar', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('next lights the leftmost family and fades everyone else', async ({ page }) => {
    await next(page).click()

    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
  })
})

test.describe('opening on your family', () => {
  const lit = (page: Page) =>
    page
      .locator('.ft-node:not(.ft-node--dimmed) .ft-node-name')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('title') ?? '').sort())
  const MARKS = ['Mark', 'Mia', 'Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil']

  // Mark has marked himself as Mark. He is Hana and Hugo's son and the father
  // of seven, so the tree opens on the seven: the family he heads, which is
  // the second of the three at the bottom.
  test('a member who has marked themselves opens the tree on their family, lit and framed', async ({ page }) => {
    await page.goto('/editor-harness.html?clan&me=mark')

    await expect.poll(() => lit(page)).toEqual([...MARKS].sort())
    await expect(bar(page)).toContainText('2 of 3')
    await expect(page.getByRole('status')).toHaveText(
      'Your family. Mark and Mia, parents of Abe, Bea, Cal, Dot, Eli, Fay and Gil',
    )
    expectWhole(await settledLayout(page, MARKS), MARKS)
  })
})

test.describe('framing a family', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('a step moves the canvas so the whole family is on screen, under nothing', async ({ page }) => {
    const before = (await settledLayout(page)).viewport

    await next(page).click()
    await next(page).click()
    await expect(bar(page)).toContainText('2 of 2')
    const seen = await settledLayout(page, RIGHT)

    expect(seen.viewport).not.toEqual(before)
    expectWhole(seen, RIGHT)
  })
})

test.describe('framing a family on a phone', () => {
  const MARKS = ['Mark', 'Mia', 'Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil']

  test.beforeEach(async ({ page }) => {
    // A phone's own width. The mobile project lays the page out 980px wide and
    // scales it down, which is room enough for seven.
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?clan&mobile')
  })

  // Seven children are framed further out than a pinch or the wheel goes, and
  // the first one used to jump the canvas back in to where they stop, past the
  // edges of the family.
  test('a family wider than the screen is shown whole, and stays whole when the wheel turns out', async ({ page }) => {
    await next(page).click()
    await next(page).click()
    await expect(bar(page)).toContainText('2 of 3')
    expectWhole(await settledLayout(page, MARKS), MARKS)

    await page.locator('.ft-canvas').hover()
    await page.mouse.wheel(0, 300)

    expectWhole(await settledLayout(page, MARKS), MARKS)
  })
})

test.describe('going up', () => {
  const HANAS = ['Hana', 'Hugo', 'Lena', 'Mark', 'Nora', 'Quinn']
  const lit = (page: Page) => page.locator('.ft-node:not(.ft-node--dimmed) .ft-node-name').allInnerTexts()
  const expectLit = async (page: Page, names: string[]) =>
    expect.poll(async () => (await lit(page)).sort()).toEqual([...names].sort())

  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?clan')
    await next(page).click()
    await expect(bar(page)).toContainText('1 of 3')
  })

  test('pressing a name in the note lights the family that parent is a child of', async ({ page }) => {
    await expect(noteLines(page)).toHaveText([
      'Leo, child of Nguyễn Thị Minh Khai and Bartholomew Cunningham',
      'Lena, child of Hana and Hugo',
    ])

    await grandparent(page, 'Hana').click()

    await expectLit(page, HANAS)
    // Lena to Quinn is 2000px of paper, wider than the canvas at full size:
    // the canvas goes out until every one of them is on screen.
    const seen = await settledLayout(page, HANAS)
    expectWhole(seen, HANAS)
  })
})

test.describe('grandparents and partners with the family', () => {
  // By the name each lit box carries in full: a long name is broken over two
  // lines on the box itself.
  const lit = (page: Page) =>
    page
      .locator('.ft-node:not(.ft-node--dimmed) .ft-node-name')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('title') ?? '').sort())
  const expectLit = async (page: Page, names: string[]) => expect.poll(() => lit(page)).toEqual([...names].sort())
  const toggle = (page: Page, name: string) => page.getByRole('button', { name })

  const KHAI = 'Nguyễn Thị Minh Khai'
  const BART = 'Bartholomew Cunningham'

  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?clan')
    await next(page).click()
    await expect(bar(page)).toContainText('1 of 3')
  })

  // Lena's parents, Hana and Hugo, stand 900px to the right over their other
  // children. Drawn above her for as long as the toggle is on, and saved
  // nowhere: the tree is the same afterwards as before.
  test('grandparents are drawn above the family and partners lit, and nothing is saved', async ({ page }) => {
    const saved = await page.getByTestId('committed').innerText()

    await toggle(page, 'Show grandparents').click()
    await expect(toggle(page, 'Show grandparents')).toHaveAttribute('aria-pressed', 'true')

    const family = ['Leo', 'Lena', 'Olga', KHAI, BART, 'Hana', 'Hugo']
    await expectLit(page, family)
    const seen = await settledLayout(page, family)
    expectWhole(seen, family)
    const [leo, lena, , khai, bart, hana, hugo] = seen.people
    for (const grandparent of [khai, bart, hana, hugo]) expect(grandparent.bottom).toBeLessThan(Math.min(leo.top, lena.top))
    // Over Lena, not five boxes off to the right where Hana is saved.
    const centre = (box: Box) => (box.left + box.right) / 2
    expect(Math.abs(centre(hana) - centre(lena))).toBeLessThan(lena.width)

    // Up to Hana's family: the toggle stays on, and partners bring in the
    // people Lena and Mark are married to.
    await grandparent(page, 'Hana').click()
    await toggle(page, 'Show partners').click()
    const hanas = ['Hana', 'Hugo', 'Lena', 'Mark', 'Nora', 'Quinn', 'Gus', 'Greta', 'Leo', 'Mia']
    await expectLit(page, hanas)
    expectWhole(await settledLayout(page, hanas), hanas)

    await toggle(page, 'Show grandparents').click()
    await toggle(page, 'Show partners').click()
    await expectLit(page, ['Hana', 'Hugo', 'Lena', 'Mark', 'Nora', 'Quinn'])

    await expect(page.getByTestId('commits')).toHaveText('none')
    await expect(page.getByTestId('committed')).toHaveText(saved)
  })
})
