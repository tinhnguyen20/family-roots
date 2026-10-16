import { test, expect } from '@playwright/test'
import fixtures from '../test-users.json' with { type: 'json' }

// The same file the server seeds and authenticates against - no test phone
// number or user name is written into this spec.
const [PRIMARY, COLLABORATOR] = fixtures.users

// Minimal JWT whose exp is ~1h out. Deliberately not a far-future exp: the app
// schedules a refresh 5 min before expiry, and a delay past setTimeout's 32-bit
// ceiling fires immediately instead of never, which logs the session straight
// back out against the 401 refresh mock in beforeEach.
const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') +
  '.fake-sig'

// The app calls POST /api/auth/refresh on mount to restore a session.
// Default every test to no active session so the landing page is shown.
test.beforeEach(async ({ page }) => {
  await page.route('/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { error: 'No refresh token' } })
  )
})

test.describe('login', () => {
  test('landing page shows login option', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Log in to a tree')).toBeVisible()
  })

  test('navigates from landing to login screen', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
    await expect(page.locator('input[type="tel"]')).toBeVisible()
  })

  test('shows a dev login button for every test user', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    for (const testUser of fixtures.users) {
      await expect(page.getByTestId(`dev-login-btn-${testUser.key}`)).toHaveText(
        `Dev login (${testUser.label})`
      )
    }
  })

  // ── the phone field ─────────────────────────────────────────────
  //
  // Nothing below reaches the server: every route these tests touch is mocked,
  // no tree is opened, and no data of the user's is read or written.

  test('the number field takes digits and nothing else', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    // Letters and punctuation posted into the field by a keyboard, a paste or
    // an autofill all come out the same way.
    await page.getByTestId('phone-input').fill('abc555def123ghi4567')
    await expect(page.getByTestId('phone-input')).toHaveValue('(555) 123-4567')
  })

  test('a number pasted with its own +1 does not double the country code', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    await page.getByTestId('phone-input').fill('+1 (555) 123-4567')
    await expect(page.getByTestId('phone-input')).toHaveValue('(555) 123-4567')
  })

  test('the United States is selected by default and is the only pickable code', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    const select = page.getByLabel('Country calling code')
    await expect(select).toHaveValue('US')

    // The rest are listed but greyed out — verification is only provisioned
    // for +1, so picking one would mean a code that never arrives.
    await expect(select.locator('option[value="US"]')).toBeEnabled()
    for (const iso of ['GB', 'VN', 'CA']) {
      await expect(select.locator(`option[value="${iso}"]`)).toBeDisabled()
    }
  })

  test('an edit in the middle of the number leaves the caret there', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    const field = page.getByTestId('phone-input')
    await field.fill('5551234567')
    // Just after the third digit. The value is rewritten on every keystroke, so
    // without the caret being carried across that rewrite the replacement digit
    // lands at the end and quietly makes a different number.
    await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(4, 4))
    await page.keyboard.press('Backspace')
    await expect(field).toHaveValue('(551) 234-567')
    await page.keyboard.press('5')
    await expect(field).toHaveValue('(555) 123-4567')
  })

  test('backspacing over a separator takes out the digit, not the bracket', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    const field = page.getByTestId('phone-input')
    await field.fill('5551234567')
    // Immediately after the ')'. Deleting the bracket would be a no-op — the
    // formatter puts it straight back — so the keypress has to mean the digit.
    await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(5, 5))
    await page.keyboard.press('Backspace')
    await expect(field).toHaveValue('(551) 234-567')
  })

  test('an eleventh digit is refused rather than shifting the number along', async ({ page }) => {
    await page.goto('/')
    await page.getByText('Log in to a tree').click()

    const field = page.getByTestId('phone-input')
    // Ten digits that happen to open with the dial code digit: one more
    // keystroke used to be read as a country code and strip the leading 1.
    await field.fill('1234567890')
    await field.press('End')
    await page.keyboard.press('5')
    await expect(field).toHaveValue('(123) 456-7890')
  })

  test('the displayed number is sent to the server as E.164', async ({ page }) => {
    let sentPhone: string | undefined
    await page.route('/api/auth/otp/start', (route) => {
      sentPhone = route.request().postDataJSON()?.phone
      route.fulfill({ status: 200, json: { ok: true } })
    })

    await page.goto('/')
    await page.getByText('Log in to a tree').click()
    await page.getByTestId('phone-input').fill('5551234567')
    await page.getByText('Send code →').click()

    // The brackets and the dash are for the reader; phoneSchema is not.
    await expect(page.getByRole('heading', { name: 'Enter the code' })).toBeVisible()
    expect(sentPhone).toBe('+15551234567')
  })

  test('a half-typed number is refused without spending a request on it', async ({ page }) => {
    let requested = false
    await page.route('/api/auth/otp/start', (route) => {
      requested = true
      route.fulfill({ status: 200, json: { ok: true } })
    })

    await page.goto('/')
    await page.getByText('Log in to a tree').click()
    await page.getByTestId('phone-input').fill('55512')
    await page.getByText('Send code →').click()

    await expect(page.getByText('A United States number has 10 digits')).toBeVisible()
    expect(requested).toBe(false)
  })

  // test('logs in with phone number and OTP', async ({ page }) => {
  //   await page.route('/api/auth/otp/start', (route) =>
  //     route.fulfill({ status: 200, json: { ok: true } })
  //   )
  //   await page.route('/api/auth/otp/check', (route) =>
  //     route.fulfill({
  //       status: 200,
  //       json: {
  //         accessToken: FAKE_TOKEN,
  //         user: { id: 'user-1', phone: '+15551234567', name: null },
  //       },
  //     })
  //   )
  //   await page.route('/api/trees', (route) =>
  //     route.fulfill({ status: 200, json: { trees: [] } })
  //   )

  //   await page.goto('/')
  //   await page.getByText('Log in to a tree').click()

  //   // Enter phone and request OTP
  //   await page.locator('input[type="tel"]').fill('+15551234567')
  //   await page.getByText('Send code →').click()

  //   // OTP input step
  //   await expect(page.getByText('Enter the code')).toBeVisible()

  //   // react-otp-kit auto-focuses the first input; type all 6 digits
  //   await page.keyboard.type('123456')

  //   // Successful login lands on the dashboard
  //   await expect(page.getByText('Your family trees')).toBeVisible()
  // })

  // Each button must send its own key, or the second test user can never sign
  // in and collaboration is untestable locally.
  for (const testUser of [PRIMARY, COLLABORATOR]) {
    test(`logs in as the "${testUser.key}" test user via dev login`, async ({ page }) => {
      let sentKey: string | undefined
      await page.route('/api/auth/dev-login', (route) => {
        sentKey = route.request().postDataJSON()?.key
        route.fulfill({
          status: 200,
          json: {
            accessToken: FAKE_TOKEN,
            user: { id: `user-${testUser.key}`, phone: testUser.phone, name: testUser.name },
          },
        })
      })
      await page.route('/api/trees', (route) =>
        route.fulfill({ status: 200, json: { trees: [] } })
      )

      await page.goto('/')
      await page.getByText('Log in to a tree').click()

      // Click the dev/test-user login button (only visible in DEV mode)
      await page.getByTestId(`dev-login-btn-${testUser.key}`).click()

      // Successful login lands on the dashboard
      await expect(page.getByText('Your family trees')).toBeVisible()
      expect(sentKey).toBe(testUser.key)
    })
  }
})
