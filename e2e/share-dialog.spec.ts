import { test, expect } from '@playwright/test'

/**
 * Share from inside the tree.
 *
 * Share in the top bar used to leave the canvas for the share screen. It now
 * opens a dialog over the canvas with the link, its role and copy, and only
 * "Manage tree’s access" goes on to the share screen. Harness only: nothing
 * here reaches the server (CLAUDE.md).
 */
test.describe('the share dialog', () => {
  test('Share opens the link over the canvas, copies it, and closes back to Share', async ({ page }) => {
    await page.goto('/editor-harness.html?family')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()

    const share = page.locator('.ft-share-btn')
    await share.click()

    const dialog = page.getByRole('dialog', { name: /Share/ })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByTestId('share-dialog-link')).toHaveText(/\?join=harness-token/)
    // Still in the tree: the canvas is behind the dialog, not swapped for a page.
    await expect(page.locator('.ft-editor')).toBeVisible()

    // Copy has the focus as the dialog opens, so Enter copies.
    await page.keyboard.press('Enter')
    await expect(dialog.getByRole('status')).toContainText('Copied')
    await expect(page.getByTestId('actions')).toHaveText('copyLink')

    // Plain by default; quizzing whoever joins makes a new link, as a new role does.
    await dialog.getByRole('button', { name: 'Quiz them when they join', pressed: false }).click()
    await expect(dialog.getByTestId('share-dialog-link')).toHaveText(/\?join=harness-quiz-token/)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(share).toBeFocused()
  })

  test('Manage tree’s access goes on to the share screen for this tree', async ({ page }) => {
    await page.goto('/editor-harness.html?family')
    await page.locator('.ft-share-btn').click()

    await page.getByRole('dialog').getByText('Manage tree’s access').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('actions')).toHaveText('openSharing t-harness')
  })
})
