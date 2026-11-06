import { test, expect, request as pwRequest } from '@playwright/test'

/**
 * Somebody has a tree open when somebody else deletes it, against the real stack:
 * a real delete, closing a real socket, in front of a real y-websocket. That
 * provider reconnects on every close whatever the code, so "the page stopped
 * trying" is the one thing here no harness could show.
 *
 * Safety: this spec makes its own tree over the API and the delete it is testing
 * is of that tree, before any assertion, so a failing run still tidies up. It
 * never opens an existing one, and the "new tree" at the end is answered here and
 * never reaches the server.
 */

const API = 'http://localhost:4000/api'

async function api<T>(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const ctx = await pwRequest.newContext()
  const res = await ctx.fetch(`${API}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    ...(init.body ? { data: init.body } : {}),
  })
  if (!res.ok()) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status()} ${await res.text()}`)
  const out = res.status() === 204 ? (undefined as T) : ((await res.json()) as T)
  await ctx.dispose()
  return out
}

/** Past y-websocket's longest backoff (2.5s), so a retry would have shown by now. */
const LONGER_THAN_A_RETRY_MS = 4000

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('a collaborator is told, stops reconnecting, and leaves with nothing of it behind', async ({ page }) => {
  const { accessToken } = await api<{ accessToken: string }>('/auth/dev-login', {
    method: 'POST',
    body: { key: 'primary' },
  })
  const name = `ZZ e2e deleted ${Date.now()}`
  const tree = await api<{ id: string }>('/trees', { method: 'POST', token: accessToken, body: { name } })

  let deleted = false
  const deleteTree = async () => {
    if (deleted) return
    deleted = true
    await api(`/trees/${tree.id}`, { method: 'DELETE', token: accessToken })
  }

  try {
    const invite = await api<{ token: string }>(`/trees/${tree.id}/invites`, {
      method: 'POST',
      token: accessToken,
      body: { role: 'EDITOR' },
    })

    const sockets: string[] = []
    page.on('websocket', (ws) => {
      if (ws.url().includes(tree.id)) sockets.push(ws.url())
    })

    await page.goto(`/?join=${invite.token}`)
    await page.getByTestId('dev-login-btn-collaborator').click()
    await expect(page.locator('.react-flow__node-person')).toHaveCount(1, { timeout: 15000 })
    await expect(page.locator('.ft-share-btn')).toBeVisible()
    expect(sockets.length).toBeGreaterThan(0)

    await deleteTree()

    await expect(page.getByRole('alert')).toContainText('This tree was deleted')
    await expect(page.locator('.react-flow__node-person')).toHaveCount(1)
    await expect(page.locator('.ft-share-btn')).toHaveCount(0)

    const opened = sockets.length
    await sleep(LONGER_THAN_A_RETRY_MS)
    expect(sockets.length, 'a page that heard the tree is gone must stop trying').toBe(opened)

    // Answered here, so nothing is made: all that matters is which request it is.
    const created: string[] = []
    await page.route('**/api/trees', (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      created.push(route.request().url())
      return route.fulfill({
        status: 201,
        json: { id: 'answered-here', name: 'New family tree', role: 'ADMIN', updatedAt: new Date().toISOString() },
      })
    })
    await page.route('**/api/trees/answered-here/**', (route) =>
      route.fulfill({ status: 201, json: { token: 'answered-here', role: 'EDITOR', expiresAt: null } }),
    )

    await page.locator('.ft-gone-back').click()
    await expect(page.locator('.ft-editor')).toHaveCount(0)
    await expect(page.getByText(name)).toHaveCount(0)

    // The session used to reuse the tree it last had open, and this one is gone.
    await page.getByText('＋ New family tree').click()
    await expect.poll(() => created.length).toBe(1)
  } finally {
    await deleteTree().catch(() => {})
  }
})
