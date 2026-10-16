import { test, expect, type Page } from '@playwright/test'

/**
 * The chips around a selected person, against the real <Editor>: which of them
 * a person is offered, and what ＋ parent and ＋ child turn into once pressed.
 *
 * `?family` has every shape these need. Cara has both parents recorded (Ann and
 * Bob), Dan has only Ann, Ann is in two partnerships, and Ada is related to
 * nobody. The harness records each command instead of applying it, so a spec
 * can see which command fired and about whom; `?apply` makes it land as well.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const actions = (page: Page) => page.getByTestId('actions')
const node = (page: Page, name: string) => page.locator('.react-flow__node-person', { hasText: name }).first()

/**
 * Who is selected, read off the canvas: the dashed ring round their box. Not
 * off the details panel, which is another component's business and says the
 * same thing in markup this file has no reason to know.
 */
const ring = (page: Page, name: string) => node(page, name).locator('.ft-node-selected-ring')
const expectSelected = (page: Page, name: string) => expect(ring(page, name)).toBeVisible()

async function select(page: Page, name: string) {
  await node(page, name).click()
  await expectSelected(page, name)
}

/** The tree changing underneath, the way a collaborator's edit arrives; see the harness. */
const collaborator = (page: Page, change: 'link' | 'unlink', parentId: string, childId: string) =>
  page.evaluate(
    ([how, parent, child]) =>
      (window as unknown as { collaborator: Record<string, (p: string, c: string) => void> }).collaborator[how](parent, child),
    [change, parentId, childId],
  )

/** The search box, whatever it is currently being asked: its label changes while a relative is picked. */
const searchBox = (page: Page) => page.locator('input[role="combobox"]')

/** A chip by what it says. Exact, so ＋ parent is not also the panel's ＋ Add parent. */
const chip = (page: Page, label: string) => page.locator('.react-flow__node-person').getByText(label, { exact: true })

test.describe('no third parent', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('someone with two recorded parents is not offered ＋ parent', async ({ page }) => {
    await select(page, 'Cara')

    await expect(chip(page, '＋ child')).toBeVisible()
    await expect(chip(page, '＋ parent')).toHaveCount(0)
  })

  test('someone with one recorded parent still is', async ({ page }) => {
    await select(page, 'Dan')

    await expect(chip(page, '＋ parent')).toBeVisible()
  })

  test('the other chips stand where they always do when ＋ parent is absent', async ({ page }) => {
    const labels = ['＋ child', '＋ partner', '＋ sibling']

    await select(page, 'Dan')
    const withParent = await Promise.all(labels.map((label) => offsetFromPerson(page, 'Dan', chip(page, label))))

    await select(page, 'Cara')
    const without = await Promise.all(labels.map((label) => offsetFromPerson(page, 'Cara', chip(page, label))))

    for (const [i, label] of labels.entries()) {
      expect(Math.abs(without[i].x - withParent[i].x), `${label} moved sideways`).toBeLessThanOrEqual(1)
      expect(Math.abs(without[i].y - withParent[i].y), `${label} moved up or down`).toBeLessThanOrEqual(1)
    }
  })
})

/** The two options that stand in for a chip, by what a screen reader is told they do. */
const option = (page: Page, which: 'new' | 'existing', relative: 'parent' | 'child', name: string) =>
  page.locator('.react-flow__node-person').getByRole('button', {
    name:
      which === 'new'
        ? `Add a new person as ${name}’s ${relative}`
        : `Choose someone already in the tree as ${name}’s ${relative}`,
  })

/**
 * Where the middle of these controls is, measured from the middle of the person
 * box they stand around. Read in one go inside the page, because selecting
 * someone opens the sidebar and the whole canvas is still sliding sideways for
 * a moment afterwards.
 */
async function offsetFromPerson(page: Page, name: string, ...controls: ReturnType<typeof chip>[]) {
  const handles = await Promise.all([node(page, name), ...controls].map((locator) => locator.elementHandle()))
  return page.evaluate(([person, ...elements]) => {
    const box = person!.getBoundingClientRect()
    const rects = elements.map((element) => element!.getBoundingClientRect())
    const left = Math.min(...rects.map((r) => r.left))
    const right = Math.max(...rects.map((r) => r.right))
    const top = Math.min(...rects.map((r) => r.top))
    const bottom = Math.max(...rects.map((r) => r.bottom))
    return {
      x: (left + right) / 2 - (box.left + box.width / 2),
      y: (top + bottom) / 2 - (box.top + box.height / 2),
    }
  }, handles)
}

test.describe('new or existing', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('pressing ＋ parent puts new and existing where the chip was, and adds nobody', async ({ page }) => {
    await select(page, 'Dan')
    const before = await offsetFromPerson(page, 'Dan', chip(page, '＋ parent'))

    await chip(page, '＋ parent').click()

    await expect(option(page, 'new', 'parent', 'Dan')).toHaveText('new')
    await expect(option(page, 'existing', 'parent', 'Dan')).toHaveText('existing')
    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')

    const pair = [option(page, 'new', 'parent', 'Dan'), option(page, 'existing', 'parent', 'Dan')]
    const after = await offsetFromPerson(page, 'Dan', ...pair)
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2)
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2)
    expect(after.y, 'a parent is chosen above the person').toBeLessThan(0)
  })

  test('pressing ＋ child does the same beneath the person', async ({ page }) => {
    await select(page, 'Dan')
    const before = await offsetFromPerson(page, 'Dan', chip(page, '＋ child'))

    await chip(page, '＋ child').click()

    await expect(option(page, 'new', 'child', 'Dan')).toBeVisible()
    await expect(option(page, 'existing', 'child', 'Dan')).toBeVisible()
    await expect(chip(page, '＋ child')).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')

    const pair = [option(page, 'new', 'child', 'Dan'), option(page, 'existing', 'child', 'Dan')]
    const after = await offsetFromPerson(page, 'Dan', ...pair)
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2)
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2)
    expect(after.y, 'a child is chosen below the person').toBeGreaterThan(0)
  })

  test('the options do not cover the remove chip', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()

    const existing = (await option(page, 'existing', 'parent', 'Dan').boundingBox())!
    const remove = (await page.getByTitle('Remove person').boundingBox())!
    expect(existing.x + existing.width).toBeLessThanOrEqual(remove.x)
  })

  test('only one pair of options is open at a time', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()
    await chip(page, '＋ child').click()

    await expect(option(page, 'new', 'child', 'Dan')).toBeVisible()
    await expect(option(page, 'new', 'parent', 'Dan')).toHaveCount(0)
    await expect(chip(page, '＋ parent')).toBeVisible()
  })

  test('new adds a new person as the parent, and the chip comes back', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()
    await option(page, 'new', 'parent', 'Dan').click()

    await expect(actions(page)).toHaveText('addRelative parent -')
    await expect(chip(page, '＋ parent')).toBeVisible()
  })

  test('new adds a new person as the child', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ child').click()
    await option(page, 'new', 'child', 'Dan').click()

    await expect(actions(page)).toHaveText('addRelative child -')
    await expect(chip(page, '＋ child')).toBeVisible()
  })

  test('Escape puts the chip back and adds nobody', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()

    await page.keyboard.press('Escape')

    await expect(chip(page, '＋ parent')).toBeVisible()
    await expect(option(page, 'new', 'parent', 'Dan')).toHaveCount(0)
    await expect(actions(page)).toHaveText('none')
  })

  test('a click on the empty canvas puts the chip back and keeps the person selected', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ parent').click()

    await page.locator('.react-flow__pane').click({ position: { x: 700, y: 520 } })

    await expect(chip(page, '＋ parent')).toBeVisible()
    await expect(option(page, 'new', 'parent', 'Dan')).toHaveCount(0)
    await expectSelected(page, 'Dan')

    // With nothing open, the same click lets go of the person, as it always has.
    await page.locator('.react-flow__pane').click({ position: { x: 700, y: 520 } })
    await expect(page.locator('.ft-node-selected-ring')).toHaveCount(0)
  })

  test('half-made options do not follow you to another person', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ child').click()

    await select(page, 'Ada')

    await expect(chip(page, '＋ child')).toBeVisible()
    await expect(page.locator('.react-flow__node-person').getByText('existing', { exact: true })).toHaveCount(0)

    // Nor are they waiting for you when you come back.
    await select(page, 'Dan')
    await expect(chip(page, '＋ child')).toBeVisible()
    await expect(actions(page)).toHaveText('none')
  })

  test('＋ partner and ＋ sibling still act in one press', async ({ page }) => {
    await select(page, 'Dan')
    await chip(page, '＋ partner').click()
    await chip(page, '＋ sibling').click()

    await expect(actions(page)).toHaveText('addRelative partner - | addRelative sibling -')
  })

  test('the options can be reached and pressed from the keyboard', async ({ page }) => {
    await select(page, 'Dan')

    await chip(page, '＋ parent').focus()
    await page.keyboard.press('Enter')
    // The chip that was pressed is gone, so the keyboard is put on what replaced it.
    await expect(option(page, 'new', 'parent', 'Dan')).toBeFocused()

    await page.keyboard.press('Tab')
    await expect(option(page, 'existing', 'parent', 'Dan')).toBeFocused()

    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Space')
    await expect(actions(page)).toHaveText('addRelative parent -')
  })
})

test.describe('new or existing, in a tree of one', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html'))

  test('existing is shown locked when nobody could be picked, and new still works', async ({ page }) => {
    await select(page, 'Ada')
    await chip(page, '＋ parent').click()

    const existing = option(page, 'existing', 'parent', 'Ada')
    await expect(existing).toBeVisible()
    await expect(existing).toBeDisabled()

    await existing.click({ force: true })
    await expect(searchBox(page)).not.toBeFocused()
    await expect(actions(page)).toHaveText('none')

    await option(page, 'new', 'parent', 'Ada').click()
    await expect(actions(page)).toHaveText('addRelative parent -')
  })
})

/** The note that says what the canvas is waiting for while a relative is picked. */
const note = (page: Page) => page.locator('[data-picking]')
const results = (page: Page) => page.locator('[data-search-result]')

/** The names of the people currently faded back. */
async function dimmedNames(page: Page): Promise<string[]> {
  const names = await page.locator('.ft-node--dimmed .ft-node-name').allInnerTexts()
  return names.sort()
}

/** Select someone, press their ＋ parent or ＋ child, and answer "existing". */
async function pickExisting(page: Page, name: string, relative: 'parent' | 'child') {
  await select(page, name)
  await chip(page, `＋ ${relative}`).click()
  await option(page, 'existing', relative, name).click()
  await expect(note(page)).toBeVisible()
}

test.describe('picking someone already in the tree', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family'))

  test('existing puts the keyboard in the search box, which says what it is being asked', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await expect(searchBox(page)).toBeFocused()
    await expect(searchBox(page)).toHaveAttribute('placeholder', 'who is Dan’s parent?')
    await expect(page.getByLabel('who is Dan’s parent?')).toBeFocused()
    await expect(actions(page)).toHaveText('none')
  })

  test('the canvas says what it is waiting for, and cancel puts everything back', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await expect(note(page)).toContainText('choosing Dan’s parent')
    await expect(note(page)).toContainText('click a person, or search for them')

    await note(page).getByText('✕ cancel').click()

    await expect(note(page)).toHaveCount(0)
    await expect(chip(page, '＋ parent')).toBeVisible()
    await expect(searchBox(page)).not.toBeFocused()
    await expect(searchBox(page)).toHaveAttribute('placeholder', /^search \d+ people$/)
    await expectSelected(page, 'Dan')
    await expect(actions(page)).toHaveText('none')
  })

  test('the people who cannot be picked fade, and the person they are for does not', async ({ page }) => {
    // Ann is Dan’s parent already. Everyone else could be the second.
    await pickExisting(page, 'Dan', 'parent')
    expect(await dimmedNames(page)).toEqual(['Ann'])

    await note(page).getByText('✕ cancel').click()
    await expect(page.locator('.ft-node--dimmed')).toHaveCount(0)

    // Cara and Dan are Ann’s children already; Ada, Bob and Tyler are not.
    await pickExisting(page, 'Ann', 'child')
    expect(await dimmedNames(page)).toEqual(['Cara', 'Dan'])
  })

  test('typing a name and pressing Enter records that person as the parent', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await page.keyboard.type('bob')
    await page.keyboard.press('Enter')

    await expect(actions(page)).toHaveText('addParent bob')
    // Back to normal, with the person the parent was for still the one open.
    await expect(note(page)).toHaveCount(0)
    await expect(searchBox(page)).toHaveValue('')
    await expect(searchBox(page)).not.toBeFocused()
    await expectSelected(page, 'Dan')
    await expect(chip(page, '＋ parent')).toBeVisible()
  })

  test('clicking a search result records that person', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await page.keyboard.type('tyl')
    await results(page).first().click()

    await expect(actions(page)).toHaveText('addParent tyler')
    await expectSelected(page, 'Dan')
  })

  test('the search offers only the people who could be picked', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    // Ada, Ann, Cara and Dan all have an "a" in them. Ann is his parent already
    // and Dan is himself.
    await page.keyboard.type('a')
    const offered = await results(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-search-result')))
    expect(offered.sort()).toEqual(['cara', 'p1'])
    // Both are on show, so there is nobody left over to count: Ann and Dan
    // matched the letters and are not among the people this could be.
    await expect(page.locator('.ft-search-more')).toHaveCount(0)

    // Ann is in the tree, so "nobody here" would be untrue of her.
    await searchBox(page).fill('ann')
    await expect(results(page)).toHaveCount(0)
    await expect(page.locator('.ft-search-empty')).toHaveText('nobody by that name can be picked')
    await expect(page.locator('.ft-search-more')).toHaveCount(0)
  })

  test('clicking a person on the canvas records them as the parent', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await node(page, 'Bob').click()

    await expect(actions(page)).toHaveText('addParent bob')
    await expect(note(page)).toHaveCount(0)
    // Bob was pointed at, not opened.
    await expectSelected(page, 'Dan')
  })

  test('a child is picked the same way, and recorded as the selected person’s child', async ({ page }) => {
    await pickExisting(page, 'Ann', 'child')
    await expect(searchBox(page)).toHaveAttribute('placeholder', 'who is Ann’s child?')

    await node(page, 'Ada').click()

    await expect(actions(page)).toHaveText('addExistingChild p1')
    await expectSelected(page, 'Ann')
  })

  test('a click on someone who cannot be picked records nothing, says why, and goes on waiting', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await node(page, 'Ann').click()

    await expect(actions(page)).toHaveText('none')
    await expect(note(page).getByRole('alert')).toHaveText('Ann is already Dan’s parent')
    await expectSelected(page, 'Dan')

    // Still waiting: the next click is taken as the answer.
    await node(page, 'Bob').click()
    await expect(actions(page)).toHaveText('addParent bob')
  })

  test('a click on the empty canvas calls it off and keeps the person selected', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await page.locator('.react-flow__pane').click({ position: { x: 700, y: 520 } })

    await expect(note(page)).toHaveCount(0)
    await expect(chip(page, '＋ parent')).toBeVisible()
    await expectSelected(page, 'Dan')
    await expect(actions(page)).toHaveText('none')
  })

  test('Escape clears what was typed first, and calls the picking off second', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')
    await page.keyboard.type('bo')

    await page.keyboard.press('Escape')
    await expect(searchBox(page)).toHaveValue('')
    await expect(note(page)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(note(page)).toHaveCount(0)
    await expect(chip(page, '＋ parent')).toBeVisible()
    await expectSelected(page, 'Dan')
    await expect(actions(page)).toHaveText('none')
  })

  test('pressing existing again calls the picking off and leaves the two answers', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')
    await expect(option(page, 'existing', 'parent', 'Dan')).toHaveAttribute('aria-pressed', 'true')

    await option(page, 'existing', 'parent', 'Dan').click()

    await expect(note(page)).toHaveCount(0)
    await expect(option(page, 'new', 'parent', 'Dan')).toBeVisible()
    await expect(option(page, 'existing', 'parent', 'Dan')).toHaveAttribute('aria-pressed', 'false')
    await expect(searchBox(page)).not.toBeFocused()
  })

  test('moving the canvas neither picks anyone nor calls it off', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await page.mouse.move(700, 520)
    await page.mouse.down()
    await page.mouse.move(760, 560, { steps: 5 })
    await page.mouse.up()

    await expect(note(page)).toBeVisible()
    await expect(actions(page)).toHaveText('none')
  })

  test('Delete and Backspace remove nobody while a relative is being picked', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    // The focus leaves the box without the picking having ended — which is what
    // reaching for the canvas does.
    await searchBox(page).blur()
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Delete')

    await expect(actions(page)).toHaveText('none')
    await expect(node(page, 'Dan')).toBeVisible()
    await expect(note(page)).toBeVisible()
  })

  test('slash brings the keyboard back to the search box without ending the picking', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')
    await searchBox(page).blur()

    await page.keyboard.press('/')

    await expect(searchBox(page)).toBeFocused()
    await expect(searchBox(page)).toHaveValue('')
    await expect(note(page)).toBeVisible()
  })
})

test.describe('picking, when the tree changes underneath', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&apply'))

  test('once a second parent is linked, ＋ parent is gone', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')
    await node(page, 'Bob').click()

    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(option(page, 'new', 'parent', 'Dan')).toHaveCount(0)
    await expect(chip(page, '＋ child')).toBeVisible()
    await expectSelected(page, 'Dan')
  })

  test('unrecording a parent brings ＋ parent back', async ({ page }) => {
    await select(page, 'Cara')
    await expect(chip(page, '＋ parent')).toHaveCount(0)

    await collaborator(page, 'unlink', 'ann', 'cara')

    await expect(chip(page, '＋ parent')).toBeVisible()
  })

  test('＋ parent goes when a collaborator records the second parent', async ({ page }) => {
    await select(page, 'Dan')
    await expect(chip(page, '＋ parent')).toBeVisible()

    await collaborator(page, 'link', 'bob', 'dan')

    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(chip(page, '＋ child')).toBeVisible()
  })

  test('the picking ends when a collaborator records the second parent first', async ({ page }) => {
    await pickExisting(page, 'Dan', 'parent')

    await collaborator(page, 'link', 'bob', 'dan')

    await expect(note(page)).toHaveCount(0)
    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(option(page, 'existing', 'parent', 'Dan')).toHaveCount(0)
    await expect(page.locator('.ft-node--dimmed')).toHaveCount(0)
  })
})

test.describe('picking, with a highlight on', () => {
  const highlightToolbar = (page: Page) => page.getByRole('group', { name: 'Highlight around Kim' })

  test('the fading for picking takes over, and the highlight is back afterwards', async ({ page }) => {
    await page.goto('/editor-harness.html?sides')
    await select(page, 'Kim')
    await page.locator('[data-highlight="immediate"]').click()
    const reading = ['Alice', 'Cleo', 'Maya', 'Miguel', 'Paul', 'Pia', 'Uwe']
    expect(await dimmedNames(page)).toEqual(reading)

    // Uwe is the only person who could be Kim’s child: everyone else is above
    // Kim or has both parents recorded.
    await chip(page, '＋ child').click()
    await option(page, 'existing', 'child', 'Kim').click()
    await expect(note(page)).toBeVisible()
    expect(await dimmedNames(page)).toEqual(['Alice', 'Cleo', 'Dave', 'Maya', 'Miguel', 'Mona', 'Paul', 'Pia', 'Sara'])
    // The note has the corner, and the canvas is asking one thing at a time.
    await expect(highlightToolbar(page)).toHaveCount(0)

    await note(page).getByText('✕ cancel').click()
    await expect(note(page)).toHaveCount(0)
    expect(await dimmedNames(page)).toEqual(reading)
    await expect(highlightToolbar(page)).toBeVisible()
    await expect(page.locator('[data-highlight="immediate"]')).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('picking, from the people recently viewed', () => {
  test('the empty box offers the recently viewed who could be picked', async ({ page }) => {
    await page.goto('/editor-harness.html?crowd')
    for (const name of ['Annabel', 'Anna', 'Alice']) {
      // By the title on the name block: "Anna" is also the start of "Annabel".
      const box = page.locator(`.react-flow__node:has(.ft-node-name[title="${name}"])`)
      await box.click()
      await expect(box.locator('.ft-node-selected-ring')).toBeVisible()
    }

    await chip(page, '＋ child').click()
    await option(page, 'existing', 'child', 'Alice').click()

    // Newest first, and without Alice: she was viewed last, and is not her own child.
    const offered = await results(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-search-result')))
    expect(offered).toEqual(['anna', 'annabel'])
  })
})

test.describe('picking, from a long list', () => {
  test('the count of who was left out counts only people who could be picked', async ({ page }) => {
    await page.goto('/editor-harness.html?crowd')
    const an = page.locator('.react-flow__node:has(.ft-node-name[title="Nguyễn Văn An"])')
    await an.click()
    await expect(an.locator('.ft-node-selected-ring')).toBeVisible()

    await chip(page, '＋ child').click()
    await option(page, 'existing', 'child', 'Nguyễn Văn An').click()
    await page.keyboard.type('a')

    // Thirteen names in this tree have an "a" in them. Two of those cannot be
    // the answer — An himself, and Nguyễn Thị Minh Khai, who is his child
    // already — which leaves eleven: eight listed, three left over.
    await expect(results(page)).toHaveCount(8)
    await expect(page.locator('.ft-search-more')).toHaveText('3 more · keep typing')
  })
})

test.describe('the remove chip', () => {
  test('can be reached and pressed from the keyboard like the chips beside it', async ({ page }) => {
    await page.goto('/editor-harness.html?family')
    await select(page, 'Dan')

    await page.getByTitle('Remove person').focus()
    await page.keyboard.press('Enter')

    await expect(actions(page)).toHaveText('removeNode dan')
  })
})

test.describe('someone who may only read', () => {
  test('is offered none of it', async ({ page }) => {
    await page.goto('/editor-harness.html?family&viewer')
    await select(page, 'Dan')

    await expect(chip(page, '＋ parent')).toHaveCount(0)
    await expect(chip(page, '＋ child')).toHaveCount(0)
    await expect(page.locator('.react-flow__node-person').getByRole('button')).toHaveCount(0)
  })
})
