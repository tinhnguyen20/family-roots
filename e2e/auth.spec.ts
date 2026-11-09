import { test, expect, type Page } from '@playwright/test'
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
  // Anything a test does not mock answers 500 here rather than reaching vite's
  // proxy to :4000, which is the real API. Registered first, so every route
  // below and in the tests takes precedence over it.
  await page.route('**/api/**', (route) => route.fulfill({ status: 500, json: { error: 'not mocked' } }))
  await page.route('/api/auth/methods', (route) => route.fulfill({ status: 200, json: { phone: true, email: true } }))
  await page.route('/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: { error: 'No refresh token' } })
  )
})

test.describe('login', () => {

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
  //   await page.getByText('Sign in to a tree').click()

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
            user: { id: `user-${testUser.key}`, phone: testUser.phone, name: testUser.name, email: null, emailConfirmed: false, confirmBy: null },
          },
        })
      })
      await page.route('/api/trees', (route) =>
        route.fulfill({ status: 200, json: { trees: [] } })
      )

      await page.goto('/')
      await page.getByText('Sign in to a tree').click()

      // Click the dev/test-user login button (only visible in DEV mode)
      await page.getByTestId(`dev-login-btn-${testUser.key}`).click()

      // Successful login lands on the dashboard
      await expect(page.getByText('Your family trees')).toBeVisible()
      expect(sentKey).toBe(testUser.key)
    })
  }
})

const EMAIL = 'new.cousin@example.test'
const PASSWORD = 'a long enough password'
const CONFIRM_TOKEN = 'confirm-token-1'
const NEW_TREE = 't-new'
// The deadline the server sets thirty days out (its default CONFIRM_GRACE_DAYS):
// the end of that day everywhere, 12:00 UTC the day after.
const CONFIRM_DAY = new Date(Date.now() + 30 * 86_400_000)
const CONFIRM_BY = new Date(
  Date.UTC(CONFIRM_DAY.getUTCFullYear(), CONFIRM_DAY.getUTCMonth(), CONFIRM_DAY.getUTCDate() + 1, 12),
).toISOString()

/** The server's side of one email account, shared by every tab the test opens. */
interface EmailAccount {
  signedUp: boolean
  confirmed: boolean
  /** Every request that changed something, as "METHOD path". */
  sent: string[]
  signUpBody?: unknown
}

/**
 * The API for one email account, from sign-up to a confirmed address, on one
 * tab. `/auth/refresh` follows the account as the server would, because opening
 * the emailed link is a fresh load with no token in memory: nothing before
 * sign-up, then the unconfirmed account, then the confirmed one.
 */
async function mockEmailAccount(page: Page, account: EmailAccount) {
  const user = () => ({
    id: 'user-email',
    name: 'New cousin',
    phone: null,
    email: EMAIL,
    emailConfirmed: account.confirmed,
    confirmBy: account.confirmed ? null : CONFIRM_BY,
  })
  const session = () => ({ accessToken: FAKE_TOKEN, user: user() })

  await page.route('**/api/**', (route) => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body })

    if (path === '/auth/methods') return json({ phone: true, email: true })
    if (path === '/auth/refresh') return account.signedUp ? json(session()) : json({ error: 'No refresh token' }, 401)
    if (method !== 'GET') account.sent.push(`${method} ${path}`)

    if (path === '/auth/email/signup') {
      account.signUpBody = request.postDataJSON()
      account.signedUp = true
      return json(session())
    }
    if (path === '/auth/email/confirm') {
      if (request.postDataJSON()?.token !== CONFIRM_TOKEN) {
        return json({ error: 'this link has expired or was already used' }, 400)
      }
      account.confirmed = true
      return json({ ok: true })
    }
    if (path === '/trees' && method === 'GET') return json({ trees: [] })
    if (path === '/trees' && method === 'POST') {
      return json({ id: NEW_TREE, name: 'New family tree', role: 'OWNER', updatedAt: CONFIRM_BY }, 201)
    }
    if (path === `/trees/${NEW_TREE}/members` && method === 'GET') {
      return json({ members: [{ userId: 'user-email', name: 'New cousin', phoneLast4: null, role: 'OWNER', joinedAt: CONFIRM_BY }] })
    }
    if (path === `/trees/${NEW_TREE}/invites` && method === 'GET') return json({ invites: [] })
    return json({ error: `not mocked: ${method} ${path}` }, 500)
  })
}

test.describe('email sign-up', () => {
  test('signs up by email, cannot invite until confirmed, and confirms from the emailed link', async ({ page, context }) => {
    const account: EmailAccount = { signedUp: false, confirmed: false, sent: [] }
    await mockEmailAccount(page, account)

    await page.goto('/')
    await page.getByText('Sign in to a tree').click()
    await page.getByTestId('use-email').click()
    await page.getByText('new here? create account').click()
    await page.getByTestId('email-input').fill(EMAIL)
    await page.getByTestId('password-input').fill(PASSWORD)
    await page.getByRole('button', { name: 'Create account →' }).click()

    // Signed in at once, and told the day to confirm by: the one the deadline
    // was set for, whatever zone the browser is in.
    const note = page.getByTestId('unconfirmed-note')
    await expect(note.getByTestId('unconfirmed-email')).toHaveText(EMAIL)
    await expect(note.getByTestId('confirm-by-date')).toHaveText(
      CONFIRM_DAY.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
    )

    // No invite link until then: the share screen asks for the confirmation
    // instead, and never asks the server for a link it would refuse.
    await page.getByText('＋ New family tree').click()
    await expect(page.getByTestId('confirm-to-invite')).toBeVisible()
    await expect(page.locator('.ft-share-link')).toHaveCount(0)

    // The emailed link opens a tab of its own, with no token in memory. (A
    // goto on this tab would only move the fragment, not load the app again.)
    const mail = await context.newPage()
    await mockEmailAccount(mail, account)
    await mail.goto(`/#confirm=${CONFIRM_TOKEN}`)
    await expect(mail.getByTestId('email-confirmed')).toBeVisible()
    // The token is gone from the address bar once the page has drawn.
    await expect(mail).not.toHaveURL(/#/)
    await mail.getByRole('button', { name: 'Go to your trees →' }).click()
    await expect(mail.getByText('Your family trees')).toBeVisible()
    await expect(mail.getByTestId('unconfirmed-note')).toHaveCount(0)

    expect(account.signUpBody).toEqual({ email: EMAIL, password: PASSWORD })
    expect(account.sent).toEqual(['POST /auth/email/signup', 'POST /trees', 'POST /auth/email/confirm'])
  })
})
