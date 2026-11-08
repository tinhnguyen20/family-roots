import { test, expect, type Locator, type Page } from '@playwright/test'

/**
 * A person's dates of birth and death, recorded in their entry: the month and
 * the day picked from lists, the year typed, each saved as it is made.
 *
 * `?calendar` seeds a person for every kind of date (see the harness), written
 * against a today of 2026-11-07, so the clock is fixed to that day before the
 * page loads. `?apply` makes an edit land, and the harness's `dates` readout
 * shows what the selected person has stored, which is the string a choice
 * saves and not the words the entry shows it as.
 *
 * Wording and every edge case of the rules belong to personDates.test.ts. This
 * is the flow an editor walks through, and the one thing that could lose data:
 * a date written before the fields existed.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const TODAY = new Date('2026-11-07T12:00:00')

const panel = (page: Page) => page.locator('.ft-edit-panel')
const field = (page: Page, name: string) => panel(page).getByLabel(name, { exact: true })
/** What a select-backed blank shows: the choice it holds. */
const shown = (select: Locator) => select.locator('option:checked')
const stored = (page: Page) => page.getByTestId('dates')
const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expect(panel(page)).toBeVisible()
}

test('an editor records a date of birth and a date of death', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  await page.goto('/editor-harness.html?calendar&apply')

  // Ezra has nothing recorded. A month first, then its day, then the year typed.
  await select(page, 'Ezra')
  await field(page, 'Month of birth').selectOption({ label: 'March' })
  await field(page, 'Day of birth').selectOption({ label: '14' })
  await field(page, 'Year of birth').pressSequentially('1952')

  await expect(stored(page)).toHaveText('{"birth":"1952-03-14","death":""}')
  await expect(shown(field(page, 'Month of birth'))).toHaveText('March')
  await expect(shown(field(page, 'Day of birth'))).toHaveText('14')
  await expect(field(page, 'Year of birth')).toHaveValue('1952')
  await expect(node(page, 'Ezra')).toContainText('1952')

  // A whole date of death, the kind that gives an anniversary.
  await field(page, 'Month of death').selectOption({ label: 'June' })
  await field(page, 'Day of death').selectOption({ label: '3' })
  await field(page, 'Year of death').pressSequentially('2011')

  await expect(stored(page)).toHaveText('{"birth":"1952-03-14","death":"2011-06-03"}')
  await expect(node(page, 'Ezra')).toContainText('1952–2011')

  // A year of death before the year of birth is refused, and said to be. Typed
  // over the year rather than after emptying it: an empty year is a choice too,
  // and would be saved.
  const deathYear = field(page, 'Year of death')
  await deathYear.selectText()
  await deathYear.pressSequentially('1950')

  await expect(deathYear).toHaveAttribute('aria-invalid', 'true')
  await expect(panel(page).getByRole('status')).toHaveText('That is before the date of birth.')
  await expect(stored(page)).toHaveText('{"birth":"1952-03-14","death":"2011-06-03"}')

  // Leaving it puts the saved year back, and with it nothing is refused.
  await deathYear.press('Tab')
  await expect(deathYear).toHaveValue('2011')
  await expect(deathYear).not.toHaveAttribute('aria-invalid', 'true')
  await expect(panel(page).getByRole('status')).toHaveText('')

  // So does leaving a year half-typed.
  const birthYear = field(page, 'Year of birth')
  await birthYear.selectText()
  await birthYear.pressSequentially('19')
  await birthYear.press('Tab')
  await expect(birthYear).toHaveValue('1952')
  await expect(stored(page)).toHaveText('{"birth":"1952-03-14","death":"2011-06-03"}')

  // Vy's date of birth was written before dates had fields. Opening her leaves
  // it alone: it is shown beside the empty fields, and stored as it was.
  await select(page, 'Vy')
  await expect(panel(page)).toContainText('3:4:1980')
  await expect(field(page, 'Year of birth')).toHaveValue('')
  await expect(stored(page)).toHaveText('{"birth":"3:4:1980","death":""}')

  // The first thing entered over it replaces it.
  await field(page, 'Month of birth').selectOption({ label: 'April' })
  await expect(stored(page)).toHaveText('{"birth":"--04","death":""}')
  await expect(panel(page)).not.toContainText('3:4:1980')
})

test('a reader is told the dates in words, and only what is recorded', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  await page.goto('/editor-harness.html?calendar&viewer')

  await select(page, 'Bao')
  await expect(panel(page).getByText(/^Born /)).toHaveText('Born March 12, 1940, died November 23, 2011.')

  await select(page, 'Rosa')
  await expect(panel(page).getByText(/^Born /)).toHaveText('Born July 4.')

  // Written before dates had fields, and said as it was written.
  await select(page, 'Vy')
  await expect(panel(page).getByText(/^Born /)).toHaveText('Born 3:4:1980.')
})
