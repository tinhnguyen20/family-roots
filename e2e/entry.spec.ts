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
const hints = (page: Page) => panel(page).locator('.ft-entry-hint')
const hint = (page: Page, clause: string) => panel(page).locator(`.ft-entry-hint[data-clause="${clause}"]`)
const lead = (page: Page, clause: string) => panel(page).locator(`.ft-entry-handle[data-clause="${clause}"]`)
const done = (page: Page) => panel(page).getByText('done', { exact: true })

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expect(panel(page)).toBeVisible()
}

test.describe('what the entry says', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('a person is a few sentences, in the order a life is told', async ({ page }) => {
    await select(page, 'Cara')

    const said = await panel(page).locator('.ft-entry-body').innerText()
    const order = ['Born', 'Child of Ann and Bob.', 'Sibling of Dan.', 'add a partner']
    const found = order.map((words) => said.indexOf(words))

    expect(found.every((at) => at >= 0)).toBe(true)
    expect([...found].sort((a, b) => a - b)).toEqual(found)
  })

  test('what nobody has recorded is gathered into hints, not given a line each', async ({ page }) => {
    await select(page, 'Ada')

    await expect(hints(page)).toHaveText(['add parents', 'add a sibling', 'add a partner', 'add a child'])
    await expect(panel(page).locator('.ft-entry-clause')).toHaveCount(0)

    // They run on like words in a sentence: four hints, and in the sidebar two
    // lines of them. Polled, because the sidebar is still sliding open.
    const lines = () =>
      hints(page).evaluateAll((all) => new Set(all.map((el) => Math.round(el.getBoundingClientRect().top))).size)
    await expect.poll(lines).toBeLessThanOrEqual(2)
  })

  test('a hint goes once its clause has somebody in it', async ({ page }) => {
    await select(page, 'Ann')

    // Ann has partners and children, and neither parents nor siblings.
    await expect(hints(page)).toHaveText(['add parents', 'add a sibling'])
  })

  test('the form it replaced is gone', async ({ page }) => {
    await select(page, 'Ann')

    await expect(panel(page).locator('.ft-label')).toHaveCount(0)
    await expect(panel(page).getByText('EDIT MEMBER')).toHaveCount(0)
  })
})

test.describe('blanks', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&apply'))

  test('a date is changed where it stands', async ({ page }) => {
    await select(page, 'Ada')

    await blank(page, 'birth').fill('circa 1952')

    await expect(blank(page, 'birth')).toHaveValue('circa 1952')
    await expect(node(page, 'Ada').locator('.ft-node-dates')).toContainText('circa 1952')
  })

  test('a date of death is the blank at the end of the same line', async ({ page }) => {
    await select(page, 'Ada')
    const [born, died] = [await blank(page, 'birth').boundingBox(), await blank(page, 'death').boundingBox()]
    expect(Math.abs(born!.y + born!.height - (died!.y + died!.height))).toBeLessThanOrEqual(2)

    await blank(page, 'death').fill('2001')

    await expect(node(page, 'Ada').locator('.ft-node-dates')).toContainText('2001')
  })

  test('a blank is as wide as what is in it', async ({ page }) => {
    await select(page, 'Ada')
    const short = await blank(page, 'birth').boundingBox()

    await blank(page, 'birth').fill('some time in the spring of 1952')
    const long = await blank(page, 'birth').boundingBox()

    expect(short!.width).toBeLessThan(60)
    expect(long!.width).toBeGreaterThan(short!.width * 3)
  })

  test('the name is changed where it stands, and Enter leaves it', async ({ page }) => {
    await select(page, 'Ada')

    await blank(page, 'name').fill('Adelaide')
    await blank(page, 'name').press('Enter')

    await expect(blank(page, 'name')).toHaveValue('Adelaide')
    await expect(blank(page, 'name')).not.toBeFocused()
    await expect(page.locator('.react-flow__node', { hasText: 'Adelaide' })).toHaveCount(1)
  })

  test('notes keep their line breaks and grow to hold them', async ({ page }) => {
    await select(page, 'Ada')
    const empty = await blank(page, 'notes').boundingBox()

    await blank(page, 'notes').fill('Born in Huế.\nMoved south in 1954.\nTaught school for thirty years.')
    const written = await blank(page, 'notes').boundingBox()

    await expect(blank(page, 'notes')).toHaveValue(/Huế\.\nMoved/)
    expect(written!.height).toBeGreaterThan(empty!.height * 2)
  })

  test('sex is picked from the sign beside the name', async ({ page }) => {
    await select(page, 'Ada')
    await expect(panel(page).locator('.ft-entry-sex--unset')).toBeVisible()

    await panel(page).getByLabel('Sex').selectOption('female')

    await expect(panel(page).locator('.ft-entry-sex')).toContainText('♀')
    await expect(panel(page).locator('.ft-entry-sex--unset')).toHaveCount(0)
  })

  test('Backspace in a blank edits it, and removes nobody', async ({ page }) => {
    await select(page, 'Ada')

    // End first: a click lands the caret wherever in the date the pointer was.
    await blank(page, 'birth').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await blank(page, 'notes').click()
    await page.keyboard.press('Backspace')

    await expect(blank(page, 'birth')).toHaveValue('190')
    await expect(page.locator('.react-flow__node', { hasText: 'Ada' })).toHaveCount(1)
    await expect(actions(page)).toHaveText('none')
  })
})

test.describe('clauses', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('only one clause is open at a time', async ({ page }) => {
    await select(page, 'Ann')

    await lead(page, 'partners').first().click()
    await expect(page.getByLabel('Who the partnership is with')).toBeVisible()

    await lead(page, 'children').click()

    await expect(page.getByLabel('The child’s other parent')).toBeVisible()
    await expect(page.getByLabel('Who the partnership is with')).toHaveCount(0)
    await expect(panel(page).locator('.ft-entry-clause--open')).toHaveCount(1)
  })

  test('a clause opened from a hint keeps the other hints where they were', async ({ page }) => {
    await select(page, 'Ada')

    await hint(page, 'partners').click()

    await expect(hints(page)).toHaveText(['add parents', 'add a sibling', 'add a child'])
    await expect(page.getByLabel('Who the partnership is with')).toBeVisible()
  })

  test('siblings are everyone who shares a parent', async ({ page }) => {
    await select(page, 'Cara')

    // Dan is Ann's and not Bob's; one shared parent is enough.
    await expect(panel(page).locator('.ft-siblings')).toHaveText('Sibling of Dan.')

    await panel(page).locator('.ft-siblings [data-kin="sibling"]').click()
    await expect(blank(page, 'name')).toHaveValue('Dan')
  })

  test('another sibling is added from the clause', async ({ page }) => {
    await select(page, 'Cara')

    await lead(page, 'siblings').click()
    await panel(page).getByText('＋ Add sibling').click()

    await expect(actions(page)).toHaveText('addRelative sibling -')
  })

  test('someone with no recorded parent is told why a sibling cannot be added', async ({ page }) => {
    await select(page, 'Ada')

    await hint(page, 'siblings').click()

    await expect(panel(page).locator('.ft-siblings .ft-kin-sub')).toHaveText(
      'siblings share a parent, so add a parent first',
    )
    await expect(panel(page).getByText('＋ Add sibling')).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })

  test('a first sibling is one press, for someone who has a parent to share', async ({ page }) => {
    // ?sides: Cleo has both parents recorded and is their only child.
    await page.goto('/editor-harness.html?sides')
    await select(page, 'Cleo')

    await hint(page, 'siblings').click()

    await expect(actions(page)).toHaveText('addRelative sibling -')
  })
})

test.describe('where the keyboard is left', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('opening a clause from a hint lands on the words that now stand for it', async ({ page }) => {
    await select(page, 'Ada')

    await hint(page, 'parents').click()

    await expect(lead(page, 'parents')).toBeFocused()
  })

  test('done hands the focus back to the hint it came from', async ({ page }) => {
    await select(page, 'Ada')
    await hint(page, 'parents').click()

    await done(page).click()

    await expect(hint(page, 'parents')).toBeFocused()
  })

  test('done hands the focus back to the words in front of the clause', async ({ page }) => {
    await select(page, 'Dan')
    await lead(page, 'parents').click()

    await done(page).click()

    await expect(lead(page, 'parents')).toBeFocused()
  })

  test('unrecording someone leaves the focus inside the clause', async ({ page }) => {
    await select(page, 'Cara')
    await lead(page, 'parents').click()

    await page.getByLabel('Remove Ann as a parent').click()

    await expect(done(page)).toBeFocused()
  })

  test('a clause is opened and closed from the keyboard', async ({ page }) => {
    await select(page, 'Dan')

    await lead(page, 'parents').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Who the parent is')).toBeVisible()

    await page.keyboard.press('Space')
    await expect(page.getByLabel('Who the parent is')).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })
})
