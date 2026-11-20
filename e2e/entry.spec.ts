import { test, expect, type Page } from '@playwright/test'

/**
 * A person's entry: the details panel, written as a few sentences and changed
 * where it stands.
 *
 * The clauses each have a spec of their own (parents, partners, descendants,
 * nicknames) for what they record. This one is about the entry as a whole: what
 * it says and leaves unsaid, the blanks, that one clause is open at a time, the
 * siblings clause, and where the keyboard is left afterwards.
 *
 * `?family`: Ann is with Bob and was with Tyler; Cara is hers and Bob's, Dan is
 * hers alone, and Ada is related to nobody. `?apply` makes an edit land, which
 * a spec that types into a blank needs — without it the harness only records.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node', { hasText: name }).first()
const panel = (page: Page) => page.locator('.ft-edit-panel')
const blank = (page: Page, entry: string) => panel(page).locator(`[data-entry="${entry}"]`)

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expect(panel(page)).toBeVisible()
  // The sidebar slides open over 0.18s, and a line measured on the way wraps early.
  await expect(page.locator('.ft-sidebar')).toHaveCSS('width', '320px')
}

test.describe('blanks', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&apply'))

  test('the name is changed where it stands, and Enter leaves it', async ({ page }) => {
    await select(page, 'Ada')

    await blank(page, 'name').fill('Adelaide')
    await blank(page, 'name').press('Enter')

    await expect(blank(page, 'name')).toHaveValue('Adelaide')
    await expect(blank(page, 'name')).not.toBeFocused()
    await expect(page.locator('.react-flow__node', { hasText: 'Adelaide' })).toHaveCount(1)
  })

  test('Backspace in a blank edits it, and removes nobody', async ({ page }) => {
    await select(page, 'Ada')
    const year = panel(page).getByLabel('Year of birth', { exact: true })

    // End first: a click lands the caret wherever in the year the pointer was.
    // The year blank holds what is typed as a draft until it is a whole year,
    // so it is read before the caret leaves it.
    await year.click()
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await expect(year).toHaveValue('190')
    await blank(page, 'notes').click()
    await page.keyboard.press('Backspace')

    await expect(page.locator('.react-flow__node', { hasText: 'Ada' })).toHaveCount(1)
    await expect(actions(page)).toHaveText('none')
  })
})

test.describe('the panel follows the selection', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  /** A point on the bare paper: nobody's box and none of the controls floating over it. */
  async function paperPoint(page: Page) {
    const point = await page.evaluate(() => {
      const pane = document.querySelector('.react-flow__pane')!.getBoundingClientRect()
      for (let y = pane.top + 40; y < pane.bottom - 40; y += 30) {
        for (let x = pane.right - 40; x > pane.left + 40; x -= 30) {
          if (document.elementFromPoint(x, y)?.classList.contains('react-flow__pane')) return { x, y }
        }
      }
      return null
    })
    expect(point).not.toBeNull()
    return point!
  }

  test('another person swaps the entry, a click away folds it, and nobody moves on screen', async ({ page }) => {
    const sidebar = page.locator('.ft-sidebar')
    const name = blank(page, 'name')
    const bystander = async () => (await node(page, 'Ada').boundingBox())!.x

    // The first opening may make room for the people it would cover; nothing
    // after it moves anyone.
    await select(page, 'Ann')
    await expect(name).toHaveValue(/Ann/)
    const settled = await bystander()

    // Someone else: the panel stays open and is about them now.
    await node(page, 'Cara').click()
    await expect(name).toHaveValue(/Cara/)
    await expect(sidebar).toHaveCSS('width', '320px')
    expect(Math.abs((await bystander()) - settled)).toBeLessThan(1.5)

    // The paper: the entry goes, the sidebar folds, and the tree stays where it was.
    const { x, y } = await paperPoint(page)
    await page.mouse.click(x, y)
    await expect(panel(page)).toHaveCount(0)
    await expect(sidebar).toHaveCSS('width', '28px')
    expect(Math.abs((await bystander()) - settled)).toBeLessThan(1.5)

    // And opening it again on someone finds the room already made.
    await select(page, 'Dan')
    expect(Math.abs((await bystander()) - settled)).toBeLessThan(1.5)
  })

  test('the keyboard reaches each person on the canvas by name, and Enter or Space opens them', async ({ page }) => {
    const name = blank(page, 'name')
    const person = (who: string) => page.getByRole('button', { name: `${who}, born 1900`, exact: true })

    /** Tab, as a keyboard would, until `who` has the focus: no line or marker is a stop on the way. */
    async function tabTo(who: string) {
      for (let stops = 0; stops < 20; stops++) {
        if (await person(who).evaluate((el) => el === document.activeElement)) return
        await page.keyboard.press('Tab')
      }
      throw new Error(`Tab never reached ${who}`)
    }

    await tabTo('Ann')
    await page.keyboard.press('Enter')
    await expect(name).toHaveValue(/Ann/)
    await expect(person('Ann')).toHaveAttribute('aria-current', 'true')

    await tabTo('Cara')
    await page.keyboard.press(' ')
    await expect(name).toHaveValue(/Cara/)
    await expect(person('Cara')).toHaveAttribute('aria-current', 'true')
    await expect(person('Ann')).not.toHaveAttribute('aria-current')
  })
})
