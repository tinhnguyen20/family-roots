import { test, expect, type Page } from '@playwright/test'

/**
 * Nicknames in a person's entry, and finding a person by one in the search
 * box.
 *
 * personSearch.test.ts already covers the matching and ranking rules in full;
 * this is the one seam that unit test can't see — that the entry's nickname
 * blank and personSearch's candidate matching are actually wired together end
 * to end, and that typing a name into the blank does nothing until Enter says
 * it is a nickname.
 *
 * The first nickname is typed straight into the blank under the name. Once
 * there is one, they read as a sentence — also known as “Rose” — and the tags,
 * each with its ✕, are what that sentence opens into.
 *
 * `?crowd&apply` is the ?crowd cast (the search fixture) with `updateNode`
 * writing the edit back into state, the way a real tree would — without
 * `?apply` the harness only records which field changed, and the search box
 * would never see it.
 *
 * Offline: this file never reaches the server, so it never touches a real tree.
 */

const box = (page: Page) => page.getByLabel('Search people in this tree')
const panel = (page: Page) => page.locator('.ft-edit-panel')
const draft = (page: Page) => panel(page).getByLabel('Add a nickname')
const chips = (page: Page) => panel(page).locator('.ft-nickname-chip')
/** The line under the name: the blank, the sentence, or the tags it opens into. */
const aka = (page: Page) => panel(page).locator('.ft-entry-aka')
const row = (page: Page, id: string) => page.locator(`[data-search-result="${id}"]`)
/** The name itself is split across two spans, so hasText sees the words run together. */
const nameTag = (page: Page, name: string) => page.locator(`.ft-node-name[title="${name}"]`)
const node = (page: Page, name: string) => page.locator('.react-flow__node').filter({ has: nameTag(page, name) })

async function addNickname(page: Page, nickname: string) {
  await draft(page).fill(nickname)
  await draft(page).press('Enter')
}

async function search(page: Page, query: string) {
  await box(page).click()
  await box(page).fill(query)
}

test.describe('nicknames as tags', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?crowd&apply'))

  test('Enter turns the draft into a tag and clears the draft', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()

    await addNickname(page, 'Rose')

    await expect(chips(page)).toHaveCount(1)
    await expect(chips(page).first()).toContainText('Rose')
    await expect(draft(page)).toHaveValue('')
  })

  test('a second Enter adds a second tag rather than replacing the first', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()

    await addNickname(page, 'Rose')
    await addNickname(page, 'Little Bear')

    await expect(chips(page)).toHaveCount(2)
    await expect(chips(page).nth(0)).toContainText('Rose')
    await expect(chips(page).nth(1)).toContainText('Little Bear')
  })

  test('an empty draft does nothing on Enter', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()

    await draft(page).press('Enter')

    await expect(chips(page)).toHaveCount(0)
  })

  test('a tag’s remove button takes only it off the list', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')
    await addNickname(page, 'Little Bear')

    await chips(page).filter({ hasText: 'Rose' }).locator('.ft-kin-x').click()

    await expect(chips(page)).toHaveCount(1)
    await expect(chips(page).first()).toContainText('Little Bear')
  })

  test('the caret stays in the blank between one nickname and the next', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()

    await addNickname(page, 'Rose')

    await expect(draft(page)).toBeFocused()
  })

  test('done turns the tags into a sentence under the name', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')
    await addNickname(page, 'Little Bear')

    await aka(page).getByText('done', { exact: true }).click()

    await expect(chips(page)).toHaveCount(0)
    await expect(draft(page)).toHaveCount(0)
    await expect(aka(page)).toHaveText('also known as “Rose” and “Little Bear”')
  })

  test('the sentence opens back into tags, which is where a nickname is removed', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')
    await aka(page).getByText('done', { exact: true }).click()
    await expect(aka(page).locator('.ft-kin-x')).toHaveCount(0)

    await aka(page).locator('[data-clause="nicknames"]').click()
    await chips(page).filter({ hasText: 'Rose' }).locator('.ft-kin-x').click()

    await expect(chips(page)).toHaveCount(0)
  })

  test('switching to another person does not carry over a half-typed draft', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await draft(page).fill('half-typed')

    await node(page, 'An').first().click()

    await expect(draft(page)).toHaveValue('')
  })
})

test.describe('finding a person by a nickname', () => {
  test.beforeEach(({ page }) => page.goto('/editor-harness.html?crowd&apply'))

  test('a nickname added in the panel is found by the search box', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await expect(panel(page)).toBeVisible()
    await addNickname(page, 'Rose')

    await search(page, 'rose')
    await expect(row(page, 'huong')).toBeVisible()
    await expect(row(page, 'huong')).toContainText('also known as "Rose"')
  })

  test('more than one nickname is recorded, each separately searchable', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')
    await addNickname(page, 'Aunt Huong')

    await search(page, 'aunt huong')
    await expect(row(page, 'huong')).toBeVisible()

    await search(page, 'rose')
    await expect(row(page, 'huong')).toBeVisible()
  })

  test('searching by the real name still works, and claims no nickname matched', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')

    await search(page, 'huong')
    await expect(row(page, 'huong')).toBeVisible()
    await expect(row(page, 'huong')).not.toContainText('also known as')
  })
})
