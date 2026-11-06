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

  test('a tag’s remove button takes only it off the list', async ({ page }) => {
    await node(page, 'Hương Trần').first().click()
    await addNickname(page, 'Rose')
    await addNickname(page, 'Little Bear')

    await chips(page).filter({ hasText: 'Rose' }).locator('.ft-kin-x').click()

    await expect(chips(page)).toHaveCount(1)
    await expect(chips(page).first()).toContainText('Little Bear')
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
})
