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
const previous = (page: Page) => page.getByRole('button', { name: 'Previous family' })
const next = (page: Page) => page.getByRole('button', { name: 'Next family' })
/** The note above the bar, by what a screen reader is told it is. */
const note = (page: Page) => page.getByRole('group', { name: 'Whose children the parents are' })
const noteLines = (page: Page) => note(page).getByRole('paragraph')
/** A name in the note that goes up to that person's family. */
const grandparent = (page: Page, name: string) => note(page).getByRole('button', { name: new RegExp(`^${name}`) })
/** The position between the arrows, once it is something to press. */
const position = (page: Page, words: string) => bar(page).getByRole('button', { name: new RegExp(`^${words}`) })

const nodeFor = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()
const ring = (page: Page, name: string) => nodeFor(page, name).locator('.ft-node-selected-ring')
const anyRing = (page: Page) => page.locator('.ft-node-selected-ring')
const dimmed = (page: Page) => page.locator('.ft-node--dimmed')
const addPerson = (page: Page) => page.getByText('＋ Person')
const searchBox = (page: Page) => page.getByLabel('Search people in this tree')
const sheetHandle = (page: Page) => page.locator('.ft-sheet .ft-sheet-handle')
/** Where a step landed, as a screen reader is told it. */
const announced = (page: Page) => page.getByRole('status')
/** Low on the paper's left edge, clear of everything that floats over the canvas. */
const clickPaper = (page: Page) => page.locator('.react-flow__pane').click({ position: { x: 5, y: 300 } })

/** The tree changing underneath, the way a collaborator's edit arrives; see the harness. */
const collaborator = (page: Page, change: 'link' | 'unlink', parentId: string, childId: string) =>
  page.evaluate(
    ([how, parent, child]) =>
      (window as unknown as { collaborator: Record<string, (p: string, c: string) => void> }).collaborator[how](parent, child),
    [change, parentId, childId],
  )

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
      viewport: { x: Math.round(transform.e), y: Math.round(transform.f), zoom: Number(transform.a.toFixed(3)) },
    }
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

/**
 * Where a name in the note was drawn: on how many lines, and whether all of it
 * is inside the note. Read off the words themselves, so it does not matter how
 * the note keeps a name whole.
 */
const drawn = (page: Page, name: string) =>
  note(page)
    .getByText(name, { exact: true })
    .evaluate((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      const rects = [...words.getClientRects()]
      const paper = el.closest('[role="group"]')!.getBoundingClientRect()
      return {
        lines: new Set(rects.map((r) => Math.round(r.top))).size,
        inside: rects.every((r) => r.left >= paper.left && r.right <= paper.right),
      }
    })

test.describe('the family bar', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('says how many families there are before anything is pressed', async ({ page }) => {
    await expect(bar(page)).toContainText('2 families')
    await expect(dimmed(page)).toHaveCount(0)
    await expect(note(page)).toHaveCount(0)
  })

  test('both arrows are free before a step has been taken', async ({ page }) => {
    await expect(previous(page)).toBeEnabled()
    await expect(next(page)).toBeEnabled()
  })

  test('previous before any step lands on the rightmost family', async ({ page }) => {
    await previous(page).click()

    await expect(bar(page)).toContainText('2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
  })

  test('next lights the leftmost family and fades everyone else', async ({ page }) => {
    await next(page).click()

    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
  })

  test('the lines and couple markers between faded people fade with them', async ({ page }) => {
    await expect(page.locator('.react-flow__edge.ft-edge--dimmed')).toHaveCount(0)

    await next(page).click()

    await expect(page.locator('.react-flow__edge.ft-edge--dimmed')).not.toHaveCount(0)
    // Every couple but Alice and Uwe: the grandparents on both sides, and Mona and Dave.
    await expect(page.locator('.ft-junction--dimmed')).toHaveCount(3)
  })

  test('next again moves one family along, and wraps from the last to the first', async ({ page }) => {
    await next(page).click()
    await next(page).click()

    await expect(bar(page)).toContainText('2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
    await expect(next(page)).toBeEnabled()

    await next(page).click()
    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
  })

  test('previous goes back, and wraps from the first to the last', async ({ page }) => {
    await next(page).click()
    await next(page).click()

    await previous(page).click()

    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
    await expect(previous(page)).toBeEnabled()

    await previous(page).click()
    await expect(bar(page)).toContainText('2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
  })

  test('each step is announced with the position and the family', async ({ page }) => {
    await next(page).click()
    await expect(announced(page)).toHaveText('1 of 2. Alice and Uwe, parents of Cleo')

    await next(page).click()
    await expect(announced(page)).toHaveText('2 of 2. Mona and Dave, parents of Kim and Sara')
  })

  test('a faded person can still be clicked', async ({ page }) => {
    await next(page).click()

    await nodeFor(page, 'Pia').click()

    await expect(ring(page, 'Pia')).toBeVisible()
  })

  test('pressing an arrow never counts as a click on the paper under it', async ({ page }) => {
    await next(page).click()
    await next(page).click()
    await previous(page).click()

    // Three presses, and the family is still lit: none of them ended the browsing.
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
  })
})

test.describe('the parents note', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('says whose child each parent is, with no line for a parent nobody is recorded above', async ({ page }) => {
    await next(page).click()

    // Uwe married in.
    await expect(noteLines(page)).toHaveText(['Alice, child of Maya and Miguel'])
  })

  test('has one line per parent, in the order they stand', async ({ page }) => {
    await next(page).click()
    await next(page).click()

    await expect(noteLines(page)).toHaveText(['Mona, child of Maya and Miguel', 'Dave, child of Pia and Paul'])
  })

  test('only the names after "child of" can be pressed', async ({ page }) => {
    await next(page).click()

    await expect(note(page).getByRole('button')).toHaveText(['Maya', 'Miguel'])
  })

  test('stands directly above the bar', async ({ page }) => {
    await next(page).click()
    await expect(note(page)).toBeVisible()

    const seen = await settledLayout(page)

    expect(seen.note!.bottom).toBeLessThanOrEqual(seen.bar!.top)
    expect(seen.bar!.top - seen.note!.bottom).toBeLessThan(seen.bar!.height)
    expectInside(seen.note!, seen.canvas, 'the note')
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

  test('a small family is not zoomed in past its natural size', async ({ page }) => {
    await page.locator('.react-flow__controls-zoomin').click()
    await page.locator('.react-flow__controls-zoomin').click()
    expect((await settledLayout(page)).viewport.zoom).toBeGreaterThan(1)

    await next(page).click()

    const seen = await settledLayout(page, LEFT)
    expect(seen.viewport.zoom).toBeLessThanOrEqual(1)
    expectWhole(seen, LEFT)
  })

  test('pressing the position frames the family again after the canvas was dragged away', async ({ page }) => {
    await next(page).click()
    const framed = await settledLayout(page, LEFT)

    // A drag of the paper, by hand.
    await page.mouse.move(framed.canvas.left + 20, framed.canvas.top + 320)
    await page.mouse.down()
    await page.mouse.move(framed.canvas.left + 420, framed.canvas.top + 520, { steps: 8 })
    await page.mouse.up()
    expect((await settledLayout(page)).viewport).not.toEqual(framed.viewport)

    await position(page, '1 of 2').click()

    const again = await settledLayout(page, LEFT)
    expect(again.viewport).toEqual(framed.viewport)
    expectWhole(again, LEFT)
  })

  test('the family is framed again when the canvas changes size', async ({ page }) => {
    await next(page).click()
    await next(page).click()
    const wide = await settledLayout(page, RIGHT)

    await page.setViewportSize({ width: 820, height: 560 })

    const narrow = await settledLayout(page, RIGHT)
    expect(narrow.viewport).not.toEqual(wide.viewport)
    expectWhole(narrow, RIGHT)
  })

  test('and is not, once the canvas has been moved by hand', async ({ page }) => {
    await next(page).click()
    const framed = await settledLayout(page)
    await page.mouse.move(framed.canvas.left + 20, framed.canvas.top + 320)
    await page.mouse.down()
    await page.mouse.move(framed.canvas.left + 220, framed.canvas.top + 420, { steps: 8 })
    await page.mouse.up()
    const dragged = (await settledLayout(page)).viewport

    await page.setViewportSize({ width: 820, height: 560 })

    expect((await settledLayout(page)).viewport).toEqual(dragged)
  })

  test('nor once the canvas has been sent somewhere else from a button', async ({ page }) => {
    await next(page).click()
    await settledLayout(page)
    // The whole tree at once, from the zoom controls.
    await page.locator('.react-flow__controls-fitview').click()
    const fitted = (await settledLayout(page)).viewport

    await page.setViewportSize({ width: 820, height: 560 })

    expect((await settledLayout(page)).viewport).toEqual(fitted)
  })

  test('a person found by search is not left behind when the sidebar opens on them', async ({ page }) => {
    await page.goto('/editor-harness.html?clan')
    await next(page).click()
    await settledLayout(page)

    // Rita stands at the far end of the tree from the family in focus.
    await searchBox(page).click()
    await searchBox(page).fill('rita')
    await page.locator('[data-search-result="rita"]').click()
    await expect(page.locator('.ft-edit-panel')).toBeVisible()

    const seen = await settledLayout(page, ['Rita'])
    expectInside(seen.people[0], seen.canvas, 'Rita in the canvas')
  })

  test('with less motion asked for, the canvas jumps instead of gliding', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const before = (await layout(page)).viewport

    await next(page).click()
    await expect(bar(page)).toContainText('1 of 2')
    // Two frames on: a glide has barely left by then, and a jump has arrived.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    const atOnce = (await layout(page)).viewport

    expect(atOnce).not.toEqual(before)
    expect((await settledLayout(page)).viewport).toEqual(atOnce)
  })

  test('a family wider than the canvas is zoomed out until it fits', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 640 })
    await page.goto('/editor-harness.html?clan')
    const seven = ['Mark', 'Mia', 'Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil']

    await next(page).click()
    await next(page).click()

    const seen = await settledLayout(page, seven)
    expect(seen.viewport.zoom).toBeLessThan(1)
    expectWhole(seen, seven)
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
    const seen = await settledLayout(page, HANAS)
    expectWhole(seen, HANAS)
  })

  test('both names in a line lead to the same family', async ({ page }) => {
    await grandparent(page, 'Hugo').click()

    await expectLit(page, HANAS)
  })

  test('the position says the canvas is above the place, and the note names the generation above', async ({ page }) => {
    await grandparent(page, 'Hana').click()

    await expect(bar(page)).toContainText('above 1 of 3')
    await expect(noteLines(page)).toHaveText(['Hana, child of Gus and Greta'])
    await expect(announced(page)).toHaveText('above 1 of 3. Hana and Hugo, parents of Lena, Mark, Nora and Quinn')
  })

  test('climbing again reaches the top, where there is no note left', async ({ page }) => {
    await grandparent(page, 'Hana').click()
    await grandparent(page, 'Gus').click()

    await expectLit(page, ['Gus', 'Greta', 'Ivan', 'Hana'])
    await expect(note(page)).toHaveCount(0)
    await expect(bar(page)).toContainText('above 1 of 3')
  })

  test('the arrows carry on from the place that was left', async ({ page }) => {
    await grandparent(page, 'Hana').click()

    await next(page).click()

    await expect(bar(page)).toContainText('2 of 3')
    await expect(bar(page)).not.toContainText('above')
    await expectLit(page, ['Mark', 'Mia', 'Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil'])
  })

  test('pressing the position goes back down to the family that was left', async ({ page }) => {
    await grandparent(page, 'Hana').click()
    await grandparent(page, 'Gus').click()

    await position(page, 'above 1 of 3').click()

    await expect(bar(page)).toContainText('1 of 3')
    await expect(bar(page)).not.toContainText('above')
    await expectLit(page, ['Leo', 'Lena', 'Olga'])
  })

  test('someone with no children beside a sister who has them is lit only from above', async ({ page }) => {
    // Nora is in no family the arrows stop at.
    for (const stop of ['1 of 3', '2 of 3', '3 of 3']) {
      await expect(bar(page)).toContainText(stop)
      expect(await dimmedNames(page)).toContain('Nora')
      if (stop !== '3 of 3') await next(page).click()
    }

    await position(page, '3 of 3').click()
    await grandparent(page, 'Hana').click()

    await expectLit(page, HANAS)
  })
})

test.describe('selecting people while browsing', () => {
  const option = (page: Page, id: string) => page.locator(`[data-highlight="${id}"]`)

  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await next(page).click()
    await next(page).click()
    await expect(note(page)).toBeVisible()
  })

  test('a member can be opened with the family still lit, and the note is put away', async ({ page }) => {
    await nodeFor(page, 'Kim').click()

    await expect(ring(page, 'Kim')).toBeVisible()
    await expect(page.locator('.ft-edit-panel')).toBeVisible()
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
    await expect(note(page)).toHaveCount(0)
    // The bar still says where the arrows stand.
    await expect(bar(page)).toContainText('2 of 2')
  })

  test('whoever is selected is never faded, even from outside the family', async ({ page }) => {
    await nodeFor(page, 'Cleo').click()

    await expect(ring(page, 'Cleo')).toBeVisible()
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT, 'Cleo'))
  })

  test('a reading takes the fade over, and gives it back when it is turned off', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await settledLayout(page)

    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(['Paul', 'Pia'])

    await option(page, 'side:mona').click()
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
  })

  test('an arrow lets go of the selected person and moves on', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(ring(page, 'Kim')).toBeVisible()
    // The sidebar slides open on a selection and the bar slides along with the
    // canvas: wait for it to stand still before pressing something in it.
    await settledLayout(page)

    await previous(page).click()

    await expect(anyRing(page)).toHaveCount(0)
    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
    await expect(noteLines(page)).toHaveText(['Alice, child of Maya and Miguel'])
  })
})

test.describe('ending it', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await next(page).click()
    await expect(bar(page)).toContainText('1 of 2')
  })

  test('a click on the empty canvas puts everyone back and keeps the place', async ({ page }) => {
    await clickPaper(page)

    await expect(dimmed(page)).toHaveCount(0)
    await expect(note(page)).toHaveCount(0)
    await expect(bar(page)).toContainText('1 of 2')

    await next(page).click()
    await expect(bar(page)).toContainText('2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
  })

  test('one thing per click: the open question, then the person, then the family', async ({ page }) => {
    await nodeFor(page, 'Cleo').click()
    await settledLayout(page)
    await page.locator('.react-flow__node-person').getByText('＋ child', { exact: true }).click()
    const answers = page.getByRole('button', { name: 'Add a new person as Cleo’s child' })
    await expect(answers).toBeVisible()

    await clickPaper(page)
    await expect(answers).toHaveCount(0)
    await expect(ring(page, 'Cleo')).toBeVisible()
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))

    await clickPaper(page)
    await expect(anyRing(page)).toHaveCount(0)
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))

    await clickPaper(page)
    await expect(dimmed(page)).toHaveCount(0)
  })

  test('Escape puts everyone back, keeps the place and leaves the selection alone', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await expect(ring(page, 'Kim')).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(dimmed(page)).toHaveCount(0)
    await expect(ring(page, 'Kim')).toBeVisible()
    await expect(bar(page)).toContainText('1 of 2')
  })

  test('Escape in the search box is the search box\'s, and the family stays lit', async ({ page }) => {
    await searchBox(page).click()
    await searchBox(page).fill('kim')

    await page.keyboard.press('Escape')

    await expect(searchBox(page)).toHaveValue('')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
  })
})

test.describe('browsing from the keyboard', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('Right is next and Left is previous, and both wrap round', async ({ page }) => {
    // The editor has to be listening before the first key goes down.
    await expect(bar(page)).toContainText('2 families')
    await page.keyboard.press('ArrowLeft')
    await expect(bar(page)).toContainText('2 of 2')

    await page.keyboard.press('ArrowRight')
    await expect(bar(page)).toContainText('1 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))

    await page.keyboard.press('ArrowRight')
    await expect(bar(page)).toContainText('2 of 2')
    await page.keyboard.press('ArrowRight')
    await expect(bar(page)).toContainText('1 of 2')

    await page.keyboard.press('ArrowLeft')
    await expect(bar(page)).toContainText('2 of 2')
  })

  test('inside the search box the keys move the caret and nothing else', async ({ page }) => {
    await searchBox(page).click()
    await searchBox(page).fill('kim')

    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowRight')

    await expect(bar(page)).toContainText('2 families')
    await expect(dimmed(page)).toHaveCount(0)
  })

  test('inside a field of a person\'s entry they do the same', async ({ page }) => {
    await nodeFor(page, 'Kim').click()
    await page.locator('.ft-edit-panel [data-entry="name"]').click()

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowLeft')

    await expect(bar(page)).toContainText('2 families')
    await expect(ring(page, 'Kim')).toBeVisible()
  })

  test('with a modifier held they are left to the browser', async ({ page }) => {
    for (const chord of ['Shift+ArrowRight', 'Alt+ArrowRight', 'Control+ArrowRight', 'Meta+ArrowRight']) {
      await page.keyboard.press(chord)
    }

    await expect(bar(page)).toContainText('2 families')
    await expect(dimmed(page)).toHaveCount(0)
  })

  test('no arrow key nudges a clicked person\'s box', async ({ page }) => {
    const box = page.locator('.react-flow__node[data-id="kim"]')
    await box.click()
    await expect(ring(page, 'Kim')).toBeVisible()
    const committed = await page.getByTestId('committed').innerText()
    // Where the box stands on the paper, which no step and no pan changes.
    const standing = () => box.evaluate((el) => (el as HTMLElement).style.transform)
    const before = await standing()

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowDown']) {
      await page.keyboard.press(key)
    }
    await page.waitForTimeout(200)

    expect(await standing()).toBe(before)
    await expect(page.getByTestId('committed')).toHaveText(committed)
    await expect(page.getByTestId('commits')).toHaveText('none')
  })

  test('Tab reaches the arrows and the position, and Enter and Space press them', async ({ page }) => {
    await next(page).focus()
    await page.keyboard.press('Enter')
    await expect(bar(page)).toContainText('1 of 2')

    await expect(next(page)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(bar(page)).toContainText('2 of 2')

    await page.keyboard.press('Shift+Tab')
    await expect(position(page, '2 of 2')).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(previous(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(bar(page)).toContainText('1 of 2')
  })

  test('Tab reaches the names in the note, and Enter and Space go up', async ({ page }) => {
    await page.goto('/editor-harness.html?clan')
    await next(page).click()

    await grandparent(page, 'Hana').focus()
    await page.keyboard.press('Tab')
    await expect(grandparent(page, 'Hugo')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(bar(page)).toContainText('above 1 of 3')

    await grandparent(page, 'Gus').focus()
    await page.keyboard.press('Space')
    await expect(note(page)).toHaveCount(0)
    expect(await dimmedNames(page)).not.toContain('Gus')
  })
})

test.describe('while a relative is being picked', () => {
  test('the arrows and the note are away, and the family is lit again afterwards', async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await next(page).click()
    await next(page).click()
    await nodeFor(page, 'Kim').click()
    await settledLayout(page)

    await page.locator('.react-flow__node-person').getByText('＋ child', { exact: true }).click()
    await page.getByRole('button', { name: 'Choose someone already in the tree as Kim’s child' }).click()
    await expect(page.locator('[data-picking]')).toBeVisible()

    await expect(bar(page)).toHaveCount(0)
    await expect(note(page)).toHaveCount(0)
    await expect(addPerson(page)).toBeVisible()

    // The keyboard is the search box's for as long as this lasts, wherever the focus is.
    await page.locator('[data-picking]').click()
    await page.keyboard.press('ArrowLeft')

    await page.locator('[data-picking]').getByText('✕ cancel').click()

    await expect(page.locator('[data-picking]')).toHaveCount(0)
    await expect(bar(page)).toContainText('2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
  })
})

test.describe('browsing while somebody else is editing', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides'))

  test('a grandchild recorded under the family changes the count, and moves nothing', async ({ page }) => {
    await next(page).click()
    await next(page).click()
    await expect(bar(page)).toContainText('2 of 2')
    const before = (await settledLayout(page)).viewport

    // Kim has a child now, so her parents' family is no longer at the bottom.
    await collaborator(page, 'link', 'kim', 'uwe')

    await expect(bar(page)).toContainText('1 family')
    await expect(previous(page)).toBeEnabled()
    await expect(next(page)).toBeEnabled()
    // Still a family, so still in focus; and somebody else's edit never moves the view.
    expect(await dimmedNames(page)).toEqual(allBut(...RIGHT))
    expect((await settledLayout(page)).viewport).toEqual(before)
  })

  test('a child a collaborator adds to the family lights up with the rest', async ({ page }) => {
    await next(page).click()
    await next(page).click()
    expect(await dimmedNames(page)).toContain('Uwe')

    await collaborator(page, 'link', 'mona', 'uwe')
    await collaborator(page, 'link', 'dave', 'uwe')

    await expect.poll(() => dimmedNames(page)).not.toContain('Uwe')
  })

  test('the family\'s only child unlinked ends the focus and puts everyone back', async ({ page }) => {
    await next(page).click()
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))

    await collaborator(page, 'unlink', 'alice', 'cleo')
    await collaborator(page, 'unlink', 'uwe', 'cleo')

    await expect(dimmed(page)).toHaveCount(0)
    await expect(note(page)).toHaveCount(0)
    await expect(bar(page)).toContainText('1 family')
  })
})

test.describe('browsing as a reader', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?sides&viewer'))

  test('a viewer gets the arrows, the note and the keys in full, and no ＋ Person', async ({ page }) => {
    await expect(bar(page)).toContainText('2 families')
    await expect(addPerson(page)).toHaveCount(0)

    await next(page).click()
    expect(await dimmedNames(page)).toEqual(allBut(...LEFT))
    await expect(noteLines(page)).toHaveText(['Alice, child of Maya and Miguel'])

    await page.keyboard.press('ArrowRight')
    await expect(bar(page)).toContainText('2 of 2')

    await grandparent(page, 'Pia').click()
    await expect(bar(page)).toContainText('above 2 of 2')
    expect(await dimmedNames(page)).toEqual(allBut('Pia', 'Paul', 'Dave'))

    await page.keyboard.press('Escape')
    await expect(dimmed(page)).toHaveCount(0)
  })

  test('a viewer of a tree with no family in it has no bar at all', async ({ page }) => {
    await page.goto('/editor-harness.html?viewer')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await expect(bar(page)).toHaveCount(0)
    await expect(previous(page)).toHaveCount(0)
    await expect(addPerson(page)).toHaveCount(0)
  })
})

test.describe('what the bar holds', () => {
  test('a tree with no family in it has ＋ Person alone, and no arrows', async ({ page }) => {
    await page.goto('/editor-harness.html')

    await expect(addPerson(page)).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
    await expect(previous(page)).toHaveCount(0)
    await expect(next(page)).toHaveCount(0)
  })

  test('fit and undo have left it', async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await expect(bar(page)).toBeVisible()

    await expect(page.getByText('⤢')).toHaveCount(0)
    await expect(page.getByText('↺')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
    // The whole tree at once is still a press away, in the zoom controls.
    await expect(page.locator('.react-flow__controls-fitview')).toBeVisible()
  })

  test('a couple with no children and a person joined to nobody are not stops', async ({ page }) => {
    // `?family`: Ann and Tyler were married and have no children; Ada is related to nobody.
    await page.goto('/editor-harness.html?family')

    await expect(bar(page)).toContainText('2 families')
  })

  test('someone with a child alone and a child with a partner heads two families', async ({ page }) => {
    await page.goto('/editor-harness.html?family')

    await next(page).click()
    // Dan has Ann as his only recorded parent.
    expect(await dimmedNames(page)).toEqual(['Ada', 'Bob', 'Cara', 'Tyler'])
    await expect(announced(page)).toHaveText('1 of 2. Ann, parent of Dan')

    await next(page).click()
    expect(await dimmedNames(page)).toEqual(['Ada', 'Dan', 'Tyler'])
  })
})

test.describe('browsing in the phone shell', () => {
  // The narrow layout at the size of a phone, in the desktop project on purpose:
  // the touch project lays this page out 980px wide and scales it down, so what
  // fits a phone is only true to size here. Fingers are mobile-family-browser.spec.ts.
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/editor-harness.html?clan&mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  })

  const GUTTER = 16
  const lessGutters = (canvas: Box): Box => ({ ...canvas, left: canvas.left + GUTTER, right: canvas.right - GUTTER })

  test('the bar is on the canvas with the arrows, and without ＋ Person', async ({ page }) => {
    await expect(page.locator('.ft-canvas').getByRole('group', { name: 'Browse families' })).toBeVisible()
    await expect(bar(page)).toContainText('3 families')
    await expect(page.locator('.ft-canvas').getByText('＋ Person')).toHaveCount(0)
  })

  test('the bar and the note fit a phone held upright, clear of the zoom controls', async ({ page }) => {
    await next(page).click()
    await expect(note(page)).toBeVisible()

    const seen = await settledLayout(page)

    for (const [what, box] of Object.entries({ bar: seen.bar!, note: seen.note! })) {
      expectInside(box, lessGutters(seen.canvas), `the ${what}`)
      expect(overlap(box, seen.zoomControls), `the ${what} over the zoom controls`).toBe(false)
    }
    expect(overlap(seen.bar!, seen.note!)).toBe(false)
  })

  test('the bar clears the zoom controls at its widest, above the place', async ({ page }) => {
    await next(page).click()
    await grandparent(page, 'Hana').click()
    await expect(bar(page)).toContainText('above 1 of 3')

    const seen = await settledLayout(page)

    expectInside(seen.bar!, lessGutters(seen.canvas), 'the bar')
    expect(overlap(seen.bar!, seen.zoomControls)).toBe(false)
  })

  test('the arrows stand still whatever the position reads', async ({ page }) => {
    const arrows = async () => [await previous(page).boundingBox(), await next(page).boundingBox()]
    const counting = await arrows()

    await next(page).click()
    await expect(bar(page)).toContainText('1 of 3')
    expect(await arrows()).toEqual(counting)

    await grandparent(page, 'Hana').click()
    await expect(bar(page)).toContainText('above 1 of 3')
    expect(await arrows()).toEqual(counting)
  })

  test('a long name in the note is never cut short: the sentence takes another line', async ({ page }) => {
    await next(page).click()

    await expect(grandparent(page, 'Nguyễn Thị Minh Khai')).toBeVisible()
    await expect(grandparent(page, 'Bartholomew Cunningham')).toBeVisible()
    await expect(noteLines(page).first()).toHaveText('Leo, child of Nguyễn Thị Minh Khai and Bartholomew Cunningham')

    // Too long for one line on a phone, so it runs on to another.
    const leo = (await noteLines(page).first().boundingBox())!
    const lena = (await noteLines(page).nth(1).boundingBox())!
    expect(leo.height).toBeGreaterThan(lena.height)

    // Every name whole, on one line, and inside the paper.
    for (const name of ['Leo', 'Nguyễn Thị Minh Khai', 'Bartholomew Cunningham', 'Lena', 'Hana', 'Hugo']) {
      expect(await drawn(page, name), name).toEqual({ lines: 1, inside: true })
    }
  })

  test('the whole family is on screen, under nothing', async ({ page }) => {
    const first = ['Leo', 'Lena', 'Olga']

    await next(page).click()

    const seen = await settledLayout(page, first)
    expect(seen.viewport.zoom).toBeLessThanOrEqual(1)
    expectWhole(seen, first)
  })

  test('a family wider than a phone is zoomed out further than a pinch goes', async ({ page }) => {
    const seven = ['Mark', 'Mia', 'Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil']

    await next(page).click()
    await next(page).click()

    const seen = await settledLayout(page, seven)
    // The floor a hand-zoom stops at.
    expect(seen.viewport.zoom).toBeLessThan(0.4)
    expectWhole(seen, seven)
  })

  test('an arrow leaves the sheet as it was, put away or open', async ({ page }) => {
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
    await next(page).click()
    await expect(bar(page)).toContainText('1 of 3')
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(anyRing(page)).toHaveCount(0)

    await sheetHandle(page).click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
    await next(page).click()
    await expect(bar(page)).toContainText('2 of 3')
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('the family is framed again in the canvas left above the sheet', async ({ page }) => {
    const first = ['Leo', 'Lena', 'Olga']
    await next(page).click()
    const tall = await settledLayout(page, first)

    await sheetHandle(page).click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')

    const short = await settledLayout(page, first)
    expect(short.canvas.height).toBeLessThan(tall.canvas.height)
    expectWhole(short, first)
  })

  test('with a member selected the canvas follows the person, and the family stays lit', async ({ page }) => {
    await next(page).click()
    await settledLayout(page)

    await nodeFor(page, 'Olga').click()

    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(ring(page, 'Olga')).toBeVisible()
    await expect(note(page)).toHaveCount(0)
    const seen = await settledLayout(page, ['Olga'])
    expectInside(seen.people[0], seen.canvas, 'Olga in the canvas above the sheet')
    expect(await dimmedNames(page)).not.toContain('Leo')
    expect(await dimmedNames(page)).toContain('Mark')
  })

  test('with a member\'s entry open, the bar leaves their ＋ child chip free to press', async ({ page }) => {
    await next(page).click()
    await settledLayout(page)
    await nodeFor(page, 'Olga').click()
    await expect(sheetHandle(page)).toHaveAttribute('aria-expanded', 'true')
    await settledLayout(page)
    const chip = page.locator('.react-flow__node-person').getByText('＋ child', { exact: true })

    // The sheet has taken most of the canvas, and the bar is still on what is left.
    await expect(bar(page)).toContainText('1 of 3')
    const [chipBox, barBox] = [await chip.boundingBox(), await bar(page).boundingBox()]
    expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(barBox!.y)

    await chip.click()
    await expect(page.getByRole('button', { name: 'Add a new person as Olga’s child' })).toBeVisible()
  })

  test('a tap on the empty canvas ends it there too, one thing at a time', async ({ page }) => {
    await next(page).click()
    const seen = await settledLayout(page)
    // The paper's left edge, level with the bar: clear of every box on it.
    const paper = { x: 4, y: seen.bar!.top - seen.canvas.top }

    await page.locator('.react-flow__pane').click({ position: paper })

    await expect(dimmed(page)).toHaveCount(0)
    await expect(bar(page)).toContainText('1 of 3')
  })

  test('a viewer gets the arrows and the note there too', async ({ page }) => {
    await page.goto('/editor-harness.html?clan&mobile&viewer')

    await next(page).click()

    await expect(bar(page)).toContainText('1 of 3')
    await expect(noteLines(page)).toHaveCount(2)
  })

  test('a tree with no family in it has no bar on a phone', async ({ page }) => {
    await page.goto('/editor-harness.html?mobile')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    await expect(bar(page)).toHaveCount(0)
    await expect(previous(page)).toHaveCount(0)
  })
})
