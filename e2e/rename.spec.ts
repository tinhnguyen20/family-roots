import { test, expect, type Page } from '@playwright/test'
import fixtures from '../test-users.json' with { type: 'json' }

/**
 * Renaming yourself from the dashboard.
 *
 * Offline: every request this spec's app makes is intercepted, so nothing
 * reaches the API on :4000 — no tree is created, opened or deleted, and with the
 * tree list answered empty the dashboard's tree rows never render at all.
 */

const [PRIMARY] = fixtures.users

// The name the mocked session starts with — a generated one, which is what a
// real account has before anybody has changed it.
const START_NAME = 'Brave Otter 42'

// Minimal JWT whose exp is ~1h out; see the note in auth.spec.ts about why the
// expiry is near rather than far.
const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') +
  '.fake-sig'

const userWith = (name: string) => ({ id: 'user-primary', phone: PRIMARY.phone, name, email: null, emailConfirmed: false, confirmBy: null })

async function signIn(page: Page) {
  await page.route('/api/auth/methods', (route) => route.fulfill({ status: 200, json: { phone: true, email: false } }))
  await page.route('/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { error: 'No refresh token' } })
  )
  await page.route('/api/auth/dev-login', (route) =>
    route.fulfill({ status: 200, json: { accessToken: FAKE_TOKEN, user: userWith(START_NAME) } })
  )
  await page.route('/api/trees', (route) => route.fulfill({ status: 200, json: { trees: [] } }))

  await page.goto('/')
  await page.getByText('Sign in to a tree').click()
  await page.getByTestId(`dev-login-btn-${PRIMARY.key}`).click()
  await expect(page.getByText('Your family trees')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('pressing Enter saves the edited name', async ({ page }) => {
  let sentName: string | undefined
  await page.route('/api/auth/me', (route) => {
    sentName = route.request().postDataJSON()?.name
    route.fulfill({ status: 200, json: { user: userWith(sentName!) } })
  })

  await page.getByTestId('display-name').click()
  // Padded on purpose: what gets sent must be the trimmed name, or the box would
  // show a value the server never stored.
  await page.getByTestId('display-name-input').fill('   Bao Nguyen   ')
  await page.getByTestId('display-name-input').press('Enter')

  await expect(page.getByTestId('display-name')).toHaveText('Bao Nguyen')
  expect(sentName).toBe('Bao Nguyen')
})
