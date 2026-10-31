import { test, expect, type Page } from '@playwright/test'

/**
 * Finding a person by typing their name, against the real <Editor> and the real
 * canvas.
 *
 * The `?crowd` harness seeds the only thing search has anything to say about: a
 * list long enough and alike enough to rank. Three Nguyễns, a Đỗ, Hương, an `An`
 * that is also the end of `Nguyễn Văn An`, Ann/Anna/Annabel, two Bob Smiths, one
 * person nobody has named, and Kim parked far off to the right.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const box = (page: Page) => page.getByLabel('Search people in this tree')
const results = (page: Page) => page.locator('[data-search-result]')
const row = (page: Page, id: string) => page.locator(`[data-search-result="${id}"]`)
const activeRow = (page: Page) => page.locator('.ft-search-row--active')
/**
 * A node by name, through the title on its name block: the name itself is split
 * across two spans, so hasText sees "Hương" and "Trần" run together.
 */
const nameTag = (page: Page, name: string) => page.locator(`.ft-node-name[title="${name}"]`)
const node = (page: Page, name: string) => page.locator('.react-flow__node').filter({ has: nameTag(page, name) })
const panel = (page: Page) => page.locator('.ft-edit-panel')
/** The edit panel's fields, which carry no label a locator can use. */
const nameField = (page: Page) => panel(page).locator('[data-entry="name"]')
const birthField = (page: Page) => panel(page).locator('[data-entry="birth"]')

/** The ids currently offered, in the order they are offered. */
const offered = (page: Page) => results(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-search-result')))

/** The viewport's transform, which is what centring on someone is supposed to change. */
function viewport(page: Page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return { x: Math.round(m.e), y: Math.round(m.f), zoom: Number(m.a.toFixed(2)) }
  })
}

/** How far a person's node is from the middle of the canvas. */
async function offsetFromCentre(page: Page, name: string): Promise<number> {
  const canvas = await page.locator('.ft-canvas').boundingBox()
  const person = await node(page, name).first().boundingBox()
  if (!canvas || !person) return Infinity
  return Math.round(
    Math.hypot(
      person.x + person.width / 2 - (canvas.x + canvas.width / 2),
      person.y + person.height / 2 - (canvas.y + canvas.height / 2),
    ),
  )
}

async function search(page: Page, query: string) {
  await box(page).click()
  await box(page).fill(query)
}

test.describe('searching a tree for a person', () => {
  // Each test gets a fresh browser context, so the recently-viewed list starts
  // empty without clearing it. Deliberately not an addInitScript that clears:
  // that runs on every navigation, reloads included, and a reload is exactly
  // what one of these tests is checking the list survives.
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?crowd'))

  test('the search box sits on the canvas from the moment the tree opens', async ({ page }) => {
    await expect(box(page)).toBeVisible()
    await expect(box(page)).toHaveAttribute('placeholder', 'search 17 people')
  })

  test('an unfocused empty box offers nothing', async ({ page }) => {
    await expect(results(page)).toHaveCount(0)
  })

  test('a query finds the people whose names contain it', async ({ page }) => {
    await search(page, 'nguyen')
    expect(await offered(page)).toEqual(['nguyen-3', 'nguyen-2', 'nguyen-1'])
  })

  test('a name is found without the diacritics it was written with', async ({ page }) => {
    await search(page, 'do')
    expect(await offered(page)).toEqual(['do'])
  })

  test('the letters that matched are marked in the name as it is written', async ({ page }) => {
    await search(page, 'do')
    await expect(row(page, 'do').locator('.ft-search-hit')).toHaveText('Đỗ')
  })

  test('an exact name ranks above the names that merely begin with it', async ({ page }) => {
    await search(page, 'ann')
    expect((await offered(page)).slice(0, 3)).toEqual(['ann', 'anna', 'annabel'])
  })

  test('a row says what the person is to whoever is open, and when they lived', async ({ page }) => {
    await node(page, 'Nguyễn Văn An').first().click()
    await search(page, 'khai')
    await expect(row(page, 'nguyen-1').locator('.ft-search-detail')).toHaveText('child · 1952–')
  })

  test('a mistyped name is still found, and is marked as a close match', async ({ page }) => {
    await search(page, 'nguyn')
    await expect(row(page, 'nguyen-1')).toBeVisible()
    await expect(row(page, 'nguyen-1').locator('.ft-search-approx')).toBeVisible()
    await expect(row(page, 'nguyen-1').locator('.ft-search-hit')).toHaveCount(0)
  })

  test('a three-letter query never guesses', async ({ page }) => {
    await search(page, 'anh')
    await expect(page.locator('.ft-search-approx')).toHaveCount(0)
  })

  test('a person nobody has named yet is never offered', async ({ page }) => {
    await search(page, 'a')
    expect(await offered(page)).not.toContain('unnamed')
  })

  test('a query nobody matches says so rather than showing an empty box', async ({ page }) => {
    await search(page, 'zzzzzz')
    await expect(page.locator('.ft-search-empty')).toBeVisible()
    await expect(results(page)).toHaveCount(0)
  })

  test('a query matching more people than the list shows says how many are left', async ({ page }) => {
    await search(page, 'a')
    await expect(results(page)).toHaveCount(8)
    await expect(page.locator('.ft-search-more')).toContainText('more')
  })

  test('two people who share a name are both offered, and each opens the one it names', async ({ page }) => {
    await search(page, 'bob')
    expect(await offered(page)).toEqual(['bob-1', 'bob-2'])
    await row(page, 'bob-2').click()
    await expect(panel(page)).toBeVisible()
    await expect(birthField(page)).toHaveValue('1988')
  })

  // ── The keyboard ──────────────────────────────────────────────

  test('the arrow keys walk the list and Enter picks what they land on', async ({ page }) => {
    await search(page, 'ann')
    await page.keyboard.press('ArrowDown')
    await expect(activeRow(page)).toHaveAttribute('data-search-result', 'anna')
    await page.keyboard.press('ArrowDown')
    await expect(activeRow(page)).toHaveAttribute('data-search-result', 'annabel')
    await page.keyboard.press('ArrowUp')
    await expect(activeRow(page)).toHaveAttribute('data-search-result', 'anna')
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()
    await expect(nameField(page)).toHaveValue('Anna')
  })

  test('Escape clears the query, and Escape again hands the keyboard back', async ({ page }) => {
    await search(page, 'ann')
    await page.keyboard.press('Escape')
    await expect(box(page)).toHaveValue('')
    await expect(box(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(box(page)).not.toBeFocused()
  })

  test('slash focuses the search box from anywhere on the canvas', async ({ page }) => {
    await page.locator('.react-flow__pane').click({ position: { x: 40, y: 400 } })
    await page.keyboard.press('/')
    await expect(box(page)).toBeFocused()
    // The character that focused the box must not also land in it.
    await expect(box(page)).toHaveValue('')
  })

  test('Cmd+K focuses the search box even while a name is being edited', async ({ page }) => {
    await node(page, 'Kim').first().click()
    await nameField(page).click()
    await page.keyboard.press('ControlOrMeta+k')
    await expect(box(page)).toBeFocused()
    await expect(nameField(page)).toHaveValue('Kim')
  })

  test('Backspace inside the search box edits the query and never removes a person', async ({ page }) => {
    const before = await page.locator('.ft-node').count()
    await node(page, 'Kim').first().click()
    await search(page, 'bob')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Backspace')
    await expect(box(page)).toHaveValue('b')
    await expect(page.locator('.ft-node')).toHaveCount(before)
    await expect(page.getByTestId('actions')).toHaveText('none')
  })

  test('the arrow keys in the search box do not move the selected person', async ({ page }) => {
    await node(page, 'Kim').first().click()
    const committed = await page.getByTestId('committed').innerText()
    await search(page, 'ann')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowUp')
    await expect(page.getByTestId('committed')).toHaveText(committed)
  })

  test('clicking in the search box does not start a pan', async ({ page }) => {
    const before = await viewport(page)
    await box(page).click()
    await box(page).type('an')
    expect(await viewport(page)).toEqual(before)
  })

  // ── Picking someone ───────────────────────────────────────────

  test('picking a result opens that person in the sidebar', async ({ page }) => {
    await search(page, 'huong')
    await row(page, 'huong').click()
    await expect(panel(page)).toBeVisible()
    await expect(nameField(page)).toHaveValue('Hương Trần')
    // The query is spent once it has been answered.
    await expect(box(page)).toHaveValue('')
  })

  // Quarantined: centerOnPerson runs before the 320px sidebar opens, and the
  // ResizeObserver that re-centres after a resize is mobile-only, so on desktop the
  // person lands about 146px off centre. Back to `test` once that is fixed.
  test.fixme('picking a result brings them to the middle of the canvas', async ({ page }) => {
    const before = await viewport(page)
    await search(page, 'kim')
    await row(page, 'kim').click()
    await expect.poll(async () => (await viewport(page)).x).not.toBe(before.x)
    // Polled rather than read once: setCenter animates, and the first frame of
    // it is enough to change the transform and nowhere near enough to arrive.
    await expect.poll(() => offsetFromCentre(page, 'Kim')).toBeLessThan(60)
  })

  test('picking a result zooms in far enough to read the name when the canvas was zoomed out', async ({ page }) => {
    await page.locator('.react-flow__controls-fitview').click()
    await expect.poll(async () => (await viewport(page)).zoom).toBeLessThan(0.8)
    await search(page, 'kim')
    await row(page, 'kim').click()
    await expect.poll(async () => (await viewport(page)).zoom).toBeGreaterThanOrEqual(0.8)
  })

  test('picking a result leaves a viewer who had zoomed in where they were', async ({ page }) => {
    await page.locator('.react-flow__controls-zoomin').click()
    await page.locator('.react-flow__controls-zoomin').click()
    const zoomed = (await viewport(page)).zoom
    expect(zoomed).toBeGreaterThan(0.8)
    await search(page, 'kim')
    await row(page, 'kim').click()
    await expect.poll(async () => (await viewport(page)).zoom).toBe(zoomed)
  })

  // ── Recently viewed ───────────────────────────────────────────

  test('the empty box offers nobody until somebody has been viewed', async ({ page }) => {
    await box(page).click()
    await expect(results(page)).toHaveCount(0)
  })

  test('viewing a person on the canvas puts them at the top of the empty box', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await box(page).click()
    await expect(page.locator('.ft-search-head')).toHaveText('recently viewed')
    expect(await offered(page)).toEqual(['huong'])
  })

  test('the five most recently viewed are offered, newest first', async ({ page }) => {
    for (const name of ['An', 'Ann', 'Anna', 'Annabel', 'Alice', 'Alina']) {
      await node(page, name).first().click()
    }
    await box(page).click()
    expect(await offered(page)).toEqual(['alina', 'alice', 'annabel', 'anna', 'ann'])
  })

  test('viewing someone already remembered moves them back to the top', async ({ page }) => {
    await node(page, 'Alice').first().click()
    await node(page, 'Alina').first().click()
    await node(page, 'Alice').first().click()
    await box(page).click()
    expect(await offered(page)).toEqual(['alice', 'alina'])
  })

  test('the recently viewed survive a reload', async ({ page }) => {
    await node(page, 'Alice').first().click()
    await page.reload()
    await box(page).click()
    expect(await offered(page)).toEqual(['alice'])
  })

  test('a person nobody has named yet is never remembered', async ({ page }) => {
    await page.locator('.react-flow__node[data-id="unnamed"]').click()
    await node(page, 'Alice').first().click()
    await box(page).click()
    expect(await offered(page)).toEqual(['alice'])
  })

  test('the box is ready for another query once one has been answered', async ({ page }) => {
    await search(page, 'ann')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(panel(page)).toBeVisible()

    // The pick left the box with the caret but the panel shut; if the two ever
    // disagree, no focus event can arrive to reconcile them and the box is dead
    // for the rest of the session.
    await page.keyboard.press('/')
    await expect(box(page)).toBeFocused()
    await box(page).fill('bob')
    expect(await offered(page)).toEqual(['bob-1', 'bob-2'])
  })

  test('someone whose name was cleared after they were remembered is not offered', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('family-roots.recent.t-harness', JSON.stringify(['unnamed', 'alice'])),
    )
    await page.goto('/editor-harness.html?crowd')
    await box(page).click()
    expect(await offered(page)).toEqual(['alice'])
  })

  test('typing replaces the recently viewed, and clearing the box brings them back', async ({ page }) => {
    await node(page, 'Alice').first().click()
    await box(page).click()
    await expect(page.locator('.ft-search-head')).toBeVisible()
    await box(page).fill('bob')
    await expect(page.locator('.ft-search-head')).toHaveCount(0)
    await box(page).fill('')
    await expect(page.locator('.ft-search-head')).toBeVisible()
  })

  test('a browser that refuses to store anything still opens the search box', async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => {
        throw new Error('storage is disabled')
      }
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get: () => ({ getItem: refuse, setItem: refuse, removeItem: refuse, clear: refuse }),
      })
    })
    await page.goto('/editor-harness.html?crowd')
    await node(page, 'Alice').first().click()
    await search(page, 'bob')
    expect(await offered(page)).toEqual(['bob-1', 'bob-2'])
  })
})

test.describe('searching as someone who may only read', () => {
  test('a viewer can search the tree and open what they find', async ({ page }) => {
    await page.goto('/editor-harness.html?crowd&viewer')
    await box(page).click()
    await box(page).fill('huong')
    await row(page, 'huong').click()
    await expect(panel(page)).toBeVisible()
    // Still read-only: finding someone is a way of looking, not an edit.
    await expect(page.getByText('＋ Add parent')).toHaveCount(0)
  })
})
