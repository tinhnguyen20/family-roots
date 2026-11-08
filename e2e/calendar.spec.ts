import { test, expect, type Locator, type Page } from '@playwright/test'

/**
 * The Calendar view: the birthdays and death anniversaries in the year ahead,
 * a press away from the tree in the top bar.
 *
 * `?calendar` seeds a person for every kind of date the view has something to
 * say about (see the harness), written against a today of 2026-11-07, a
 * Saturday. The clock is fixed to that day before the page loads, or "today",
 * "tomorrow" and every age would move with the real date.
 *
 * Wording, ordering and every edge case of who is listed belong to
 * calendar.test.ts. This is the walk a person takes through the view, and the
 * one thing that could lose data: a key pressed on the list reaching the
 * person still selected on the canvas underneath.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const TODAY = new Date('2026-11-07T12:00:00')

/** The dove with the emoji presentation selector, so it is drawn as a picture. */
const DOVE = '\u{1F54A}\u{FE0F}'
const CAKE = '🎂'

const view = (page: Page) => page.getByRole('group', { name: 'View' })
const choice = (page: Page, name: 'Tree' | 'Calendar') => view(page).getByRole('button', { name, exact: true })
const calendar = (page: Page) => page.getByRole('region', { name: 'Calendar' })
const filter = (page: Page, name: 'Living' | 'Everyone') =>
  calendar(page).getByRole('group', { name: 'Show' }).getByRole('button', { name, exact: true })
const month = (page: Page, heading: string) => calendar(page).getByRole('list', { name: heading, exact: true })
const rows = (list: Locator) => list.getByRole('listitem')
const noBirthday = (page: Page) => calendar(page).getByRole('button', { name: /with no birthday recorded/ })

const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name })
/** The open entry's name field, which carries no label a locator can use. */
const entryName = (page: Page) => page.locator('.ft-edit-panel [data-entry="name"]')

/** A row as it reads: the day and weekday, the name, then whatever it says after. */
type Row = [date: string, name: string, ...says: string[]]

async function expectMonths(page: Page, months: Array<[heading: string, rows: Row[]]>) {
  await expect(calendar(page).getByRole('heading', { level: 2 })).toHaveText(
    // The months, then the folded list of people with no birthday.
    [...months.map(([heading]) => heading), /with no birthday recorded/],
  )
  for (const [heading, expected] of months) {
    const listed = rows(month(page, heading))
    await expect(listed, heading).toHaveCount(expected.length)
    for (const [i, [date, name, ...says]] of expected.entries()) {
      const row = listed.nth(i)
      await expect(row, `${heading}, row ${i + 1}`).toContainText(date)
      await expect(row, `${heading}, row ${i + 1}`).toContainText(name)
      for (const words of says) await expect(row, `${heading}, row ${i + 1}`).toContainText(words)
    }
  }
}

/**
 * Where the canvas stands and where a person is drawn on it, once nothing is
 * moving: the sidebar slides as it opens, and the canvas glides.
 */
async function canvasAt(page: Page, name: string) {
  const read = () =>
    page.evaluate((who) => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')!).transform)
      const box = [...document.querySelectorAll('.react-flow__node')]
        .find((el) => el.textContent?.includes(who))!
        .getBoundingClientRect()
      return {
        viewport: { x: Math.round(m.e), y: Math.round(m.f), zoom: Number(m.a.toFixed(3)) },
        person: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) },
      }
    }, name)
  let last = await read()
  for (let tries = 0; tries < 20; tries++) {
    await page.waitForTimeout(150)
    const next = await read()
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the canvas never stopped moving')
}

const NOVEMBER: Row[] = [
  ['7 Sat', 'Hana', 'today', 'turns 74'],
  ['8 Sun', 'Theo', 'tomorrow', 'turns 41'],
  ['20 Fri', 'Lucy', 'turns 25'],
]
const DECEMBER: Row[] = [['3 Thu', 'Omar', 'turns 66']]
const JANUARY: Row[] = [['15 Fri', 'Ines', 'turns 49']]
const FEBRUARY: Row[] = [['28 Sun', 'Pip', 'turns 31', 'leap day']]
const JULY: Row[] = [['4 Sun', 'Rosa']]

test('the Calendar view lists the year ahead, and keeps the tree as it was', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  await page.goto('/editor-harness.html?calendar')

  // A tree opens on the canvas.
  await expect(choice(page, 'Tree')).toHaveAttribute('aria-pressed', 'true')
  await expect(calendar(page)).toHaveCount(0)

  // Somebody open and the canvas moved from where it opened: what has to be
  // there again after a look at the list. Dragged on empty paper, clear of
  // the people and of everything floating over the canvas.
  await page.mouse.move(1000, 520)
  await page.mouse.down()
  await page.mouse.move(940, 480, { steps: 6 })
  await page.mouse.up()
  await node(page, 'Ezra').click()
  await expect(entryName(page)).toHaveValue('Ezra')
  const left = await canvasAt(page, 'Ezra')
  expect(left.viewport).not.toEqual({ x: 0, y: 0, zoom: 1 })

  await choice(page, 'Calendar').click()
  await expect(choice(page, 'Calendar')).toHaveAttribute('aria-pressed', 'true')
  await expect(choice(page, 'Tree')).toHaveAttribute('aria-pressed', 'false')

  // Living is the first choice: the birthdays of the living, from today.
  await expect(filter(page, 'Living')).toHaveAttribute('aria-pressed', 'true')
  await expectMonths(page, [
    ['November', NOVEMBER],
    ['December', DECEMBER],
    ['January 2027', JANUARY],
    ['February 2027', FEBRUARY],
    ['July 2027', JULY],
  ])
  // Rosa's year of birth is not recorded, so no age is guessed.
  await expect(rows(month(page, 'July 2027')).first()).not.toContainText('turns')
  // Today's row is the one pointed at.
  await expect(calendar(page).locator('[aria-current="date"]')).toHaveCount(1)
  await expect(calendar(page).locator('[aria-current="date"]')).toContainText('Hana')
  // Nobody who has died, nor Agnes, born too long ago to be living.
  for (const name of ['Bao', 'Duc', 'Kim', 'Agnes']) await expect(calendar(page)).not.toContainText(name)
  await expect(noBirthday(page)).toHaveAccessibleName('3 people with no birthday recorded')

  // Everyone adds those who have died: Bao's birthday, and the anniversary of
  // his death, which is recorded whole. Kim's death has no year, so it gives
  // no day to mark; Duc has a year of each and joins those with no birthday.
  await filter(page, 'Everyone').click()
  await expect(filter(page, 'Everyone')).toHaveAttribute('aria-pressed', 'true')
  await expect(filter(page, 'Living')).toHaveAttribute('aria-pressed', 'false')
  await expectMonths(page, [
    ['November', [...NOVEMBER, ['23 Mon', 'Bao', 'died 2011 · 15 years']]],
    ['December', DECEMBER],
    ['January 2027', JANUARY],
    ['February 2027', FEBRUARY],
    ['March 2027', [['12 Fri', 'Bao', 'born 1940']]],
    ['June 2027', [['15 Tue', 'Agnes', 'born 1880']]],
    ['July 2027', JULY],
    ['September 2027', [['10 Fri', 'Kim', 'born 1931']]],
  ])
  await expect(rows(month(page, 'November')).nth(3)).toContainText(DOVE)
  await expect(rows(month(page, 'March 2027')).first()).toContainText(CAKE)
  await expect(rows(calendar(page)).filter({ hasText: DOVE })).toHaveCount(1)
  await expect(noBirthday(page)).toHaveAccessibleName('4 people with no birthday recorded')

  // Folded until it is opened.
  await expect(noBirthday(page)).toHaveAttribute('aria-expanded', 'false')
  await noBirthday(page).click()
  await expect(rows(calendar(page).getByRole('list', { name: /with no birthday recorded/ }))).toHaveText([
    'Duc',
    'Ezra',
    'Sam',
    'Vy',
  ])

  // Ezra is still selected on the canvas under the list, and the keys that
  // would remove him there remove nobody here.
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Delete')
  await expect(page.getByTestId('actions')).toHaveText('none')

  // Back to the tree: the canvas where it was left, Ezra still open.
  await choice(page, 'Tree').click()
  await expect(calendar(page)).toHaveCount(0)
  await expect(entryName(page)).toHaveValue('Ezra')
  expect(await canvasAt(page, 'Ezra')).toEqual(left)

  // The view opens again on the choice made, and folded again. A name pressed
  // there opens that person on the tree, the way a search answer does.
  await choice(page, 'Calendar').click()
  await expect(filter(page, 'Everyone')).toHaveAttribute('aria-pressed', 'true')
  await expect(noBirthday(page)).toHaveAttribute('aria-expanded', 'false')
  await rows(month(page, 'December')).first().click()
  await expect(calendar(page)).toHaveCount(0)
  await expect(choice(page, 'Tree')).toHaveAttribute('aria-pressed', 'true')
  await expect(entryName(page)).toHaveValue('Omar')
  await expect(node(page, 'Omar')).toBeInViewport()

  // The choice is kept for this tree on this device; the view is not.
  await page.reload()
  await expect(choice(page, 'Tree')).toHaveAttribute('aria-pressed', 'true')
  await choice(page, 'Calendar').click()
  await expect(filter(page, 'Everyone')).toHaveAttribute('aria-pressed', 'true')
})

/**
 * At a phone's width, in the desktop project with the harness's phone-shell
 * flag: the touch project lays the harness out at 980px, which is not the bar
 * or the list a phone gets. `?present` puts three relatives in the bar and
 * gives the tree a name too long for it, so the bar is as full as it gets.
 */
test('on a phone the switch fits the bar, and the list takes a thumb', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await page.clock.setFixedTime(TODAY)
  await page.goto('/editor-harness.html?calendar&mobile&present')

  // The name trails off; nothing else in the bar is pushed out of it.
  const bar = page.getByRole('banner')
  const barBox = (await bar.boundingBox())!
  for (const control of [
    choice(page, 'Tree'),
    choice(page, 'Calendar'),
    bar.getByTitle('Mai'),
    bar.getByTitle('Long'),
    bar.getByTitle('Thu'),
    bar.getByText('Share', { exact: true }),
  ]) {
    const box = (await control.boundingBox())!
    expect(box.x, `${control}: left edge`).toBeGreaterThanOrEqual(barBox.x)
    expect(box.x + box.width, `${control}: right edge`).toBeLessThanOrEqual(barBox.x + barBox.width)
  }

  await choice(page, 'Calendar').click()
  for (const name of ['Living', 'Everyone'] as const) {
    expect((await filter(page, name).boundingBox())!.height, name).toBeGreaterThanOrEqual(44)
  }
  const listed = rows(calendar(page))
  await expect(listed).toHaveCount(7)
  for (const row of await listed.all()) {
    expect((await row.boundingBox())!.height, await row.innerText()).toBeGreaterThanOrEqual(44)
  }

  // A name opens the sheet on that person's entry.
  await rows(month(page, 'November')).first().click()
  await expect(calendar(page)).toHaveCount(0)
  await expect(page.locator('.ft-sheet .ft-edit-panel [data-entry="name"]')).toHaveValue('Hana')
})
