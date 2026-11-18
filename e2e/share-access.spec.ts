/**
 * Taking access back: the panel under the share box, and a link that has died.
 *
 * Every /api route is mocked, so the tree here exists only inside the browser
 * under test and nothing reaches the dev server's database (see CLAUDE.md). What
 * is asserted about revoking and removing is the request the app sends.
 *
 * Usage: npx playwright test e2e/share-access.spec.ts
 */

import { test, expect, type Page, type Route } from '@playwright/test'
import fixtures from '../test-users.json' with { type: 'json' }

const [PRIMARY] = fixtures.users

// Same shape as dashboard-delete.spec.ts: an exp ~1h out.
const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.' +
  Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') +
  '.fake-sig'

const TREE = 't-new'
const ME = 'user-1'
const COUSIN = 'user-2'
const WEEK = new Date(Date.now() + 7 * 86_400_000).toISOString()

/** Every request that took something away, as "METHOD path". */
type Sent = string[]

/** Trees the dashboard lists, beside the one "New family tree" makes. */
interface ListedTree {
  id: string
  name: string
  role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'COMMENTER' | 'VIEWER'
}

async function mockApi(page: Page, listed: ListedTree[] = []): Promise<Sent> {
  const sent: Sent = []
  const links = [
    { id: 'inv-old', role: 'VIEWER', expiresAt: WEEK, maxUses: 10, useCount: 3, createdBy: { userId: COUSIN, name: 'Cousin Mai' } },
  ]
  const members: Array<Record<string, unknown> & { userId: string; person: { id: string; name: string } | null }> = [
    { userId: ME, name: PRIMARY.name, phoneLast4: '0000', role: 'OWNER', joinedAt: WEEK, person: null },
    // Mai has said which box she is: an admin sees it, and may clear it.
    { userId: COUSIN, name: 'Cousin Mai', phoneLast4: '0002', role: 'EDITOR', joinedAt: WEEK, person: { id: 'p-mai', name: 'Mai Tran' } },
  ]

  await page.route('**/api/**', (route: Route) => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body })

    if (path === '/auth/refresh') return json({ error: 'No refresh token' }, 401)
    if (path === '/auth/dev-login') {
      return json({ accessToken: FAKE_TOKEN, user: { id: ME, phone: PRIMARY.phone, name: PRIMARY.name, email: null, emailConfirmed: false, confirmBy: null } })
    }
    if (path === '/trees' && method === 'GET') return json({ trees: listed.map((t) => ({ ...t, updatedAt: WEEK })) })
    if (path === '/trees' && method === 'POST') {
      return json({ id: TREE, name: 'New family tree', role: 'OWNER', updatedAt: WEEK }, 201)
    }
    if (path.startsWith('/trees/join/')) return json({ error: 'This invite link has expired or been used up' }, 404)
    if (path === `/trees/${TREE}` && method === 'GET') {
      return json({ id: TREE, name: 'New family tree', persons: [], edges: [], members: [], myRole: 'OWNER' })
    }
    if (path === `/trees/${TREE}/invites` && method === 'POST') {
      links.unshift({ id: 'inv-new', role: 'EDITOR', expiresAt: WEEK, maxUses: 10, useCount: 0, createdBy: { userId: ME, name: PRIMARY.name } })
      return json({ id: 'inv-new', token: 'tok-new', role: 'EDITOR', expiresAt: WEEK, maxUses: 10, useCount: 0 }, 201)
    }
    if (path === `/trees/${TREE}/invites` && method === 'GET') return json({ invites: links })
    if (path === `/trees/${TREE}/members` && method === 'GET') return json({ members })

    const revoked = path.match(new RegExp(`^/trees/${TREE}/invites/([^/]+)$`))
    if (revoked && method === 'DELETE') {
      sent.push(`DELETE ${path}`)
      links.splice(links.findIndex((l) => l.id === revoked[1]), 1)
      return route.fulfill({ status: 204, body: '' })
    }
    const removed = path.match(new RegExp(`^/trees/${TREE}/members/([^/]+)$`))
    if (removed && method === 'PATCH') {
      sent.push(`PATCH ${path} ${request.postData()}`)
      const member = members.find((m) => m.userId === removed[1])!
      member.person = null
      return json({ userId: member.userId, role: member.role, personId: null })
    }
    if (removed && method === 'DELETE') {
      sent.push(`DELETE ${path}`)
      members.splice(members.findIndex((m) => m.userId === removed[1]), 1)
      return route.fulfill({ status: 204, body: '' })
    }
    return json({ error: `not mocked: ${method} ${path}` }, 500)
  })
  return sent
}

test('the share screen lists who has access, and takes it back', async ({ page }) => {
  const sent = await mockApi(page)
  await page.goto('/')
  await page.getByText('Sign in to a tree').click()
  await page.getByTestId(`dev-login-btn-${PRIMARY.key}`).click()
  await page.getByText('＋ New family tree').click()

  const panel = page.getByTestId('access-panel')
  const owner = panel.getByTestId(`member-${ME}`)
  const cousin = panel.getByTestId(`member-${COUSIN}`)
  await expect(owner).toContainText('Owner')
  await expect(owner.getByText('remove')).toHaveCount(0)
  await expect(panel.getByTestId('link-inv-new')).toContainText('(the link above)')
  await expect(panel.getByTestId('link-inv-old')).toContainText('3 of 10 joins used')
  // Leaving is done from the list of trees, never from here.
  await expect(page.getByTestId('leave-tree')).toHaveCount(0)

  // Whom Mai marked as herself, by name; nothing for the owner, who marked nobody.
  await expect(cousin.getByTestId(`mark-${COUSIN}`)).toContainText('is Mai Tran')
  await expect(owner.getByTestId(`mark-${ME}`)).toHaveCount(0)
  await cousin.getByRole('button', { name: /^clear the person/ }).click()
  await expect(cousin.getByTestId(`mark-${COUSIN}`)).toHaveCount(0)
  expect(sent).toEqual([`PATCH /trees/${TREE}/members/${COUSIN} {"personId":null}`])
  sent.length = 0

  await panel.getByTestId('link-inv-old').getByText('revoke').click()
  await expect(panel.getByTestId('link-inv-old')).toHaveCount(0)

  // One press asks; only the second takes their access away.
  await cousin.getByText('remove', { exact: true }).click()
  await expect(cousin.getByText('remove them?')).toBeVisible()
  expect(sent).toEqual([`DELETE /trees/${TREE}/invites/inv-old`])
  await cousin.getByText('remove them?').click()
  await expect(cousin).toHaveCount(0)
  expect(sent).toEqual([`DELETE /trees/${TREE}/invites/inv-old`, `DELETE /trees/${TREE}/members/${COUSIN}`])
})

test('Share on a dashboard row opens that tree\'s links, and New family tree still makes a new one', async ({ page }) => {
  const sent = await mockApi(page, [
    { id: TREE, name: 'Hoang Family Tree', role: 'OWNER' },
    { id: 't-viewed', name: 'Tran Family Tree', role: 'VIEWER' },
  ])
  await page.goto('/')
  await page.getByText('Sign in to a tree').click()
  await page.getByTestId(`dev-login-btn-${PRIMARY.key}`).click()

  // A viewer may not share, so their row offers nothing to press but the tree.
  await expect(page.getByTestId('tree-share-t-viewed')).toHaveCount(0)
  await page.getByTestId(`tree-share-${TREE}`).click()

  await expect(page.getByRole('heading', { name: 'Share this tree' })).toBeVisible()
  await expect(page.getByTestId('access-panel').getByTestId(`member-${COUSIN}`)).toBeVisible()
  // Share went to the links, not into the tree, and made no tree.
  await expect(page.locator('.ft-editor')).toHaveCount(0)
  expect(sent).toEqual([])

  // Back on the list, the tree just shared is not what "New family tree" hands back.
  await page.getByText('← back').click()
  const created = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/trees')
  await page.getByText('＋ New family tree').click()
  await created
  await expect(page.getByRole('heading', { name: 'New family tree' })).toBeVisible()
})

test('a link that no longer works lands on the dashboard and says why', async ({ page }) => {
  await mockApi(page)
  await page.goto('/?join=expired-token')
  await page.getByTestId(`dev-login-btn-${PRIMARY.key}`).click()

  await expect(page.getByTestId('dashboard-notice')).toContainText('expired or been used up')
})
