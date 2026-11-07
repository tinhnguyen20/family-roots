import { test, expect } from '@playwright/test'


test.beforeEach(({ page }) => page.goto('/editor-harness.html?family&gone&mobile'))

test('a thumb can leave from it', async ({ page }) => {
  await page.locator('.ft-gone-back').tap()

  await expect(page.getByTestId('actions')).toHaveText('go dashboard')
})
