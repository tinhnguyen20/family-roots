import { test, expect, type Page, request as pwRequest } from '@playwright/test'

/**
 * The canvas against the real stack — the one place the three bugs in this file
 * only show up together: TreeSession, the Yjs reconcile and the React Flow edge
 * builder all wired as they ship.
 *
 * Safety: this spec creates its own tree over the API and deletes it in an
 * afterEach. It never opens an existing tree — it reaches its own by invite
 * link, so the dashboard (and whatever tree happens to sit at the top of it) is
 * never touched.
 */

const API = 'http://localhost:4000/api'

/** POST /trees mints a person of its own, so the seed above is three more. */
const SEEDED_PEOPLE = 4

interface Scratch {
  treeId: string
  token: string
  invite: string
  ann: string
  bob: string
  cara: string
}

let scratch: Scratch | null = null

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Ann ─♥─ Bob, with Cara below them: enough shape to see an edge go missing. */
async function seedScratchTree(): Promise<Scratch> {
  const { accessToken } = await api<{ accessToken: string }>('/auth/dev-login', { method: 'POST', body: { key: 'primary' } })
  const tree = await api<{ id: string }>('/trees', { method: 'POST', token: accessToken, body: { name: `ZZ e2e ${Date.now()}` } })

  const person = (name: string, x: number, y: number) =>
    api<{ id: string }>(`/trees/${tree.id}/persons`, { method: 'POST', token: accessToken, body: { name, x, y } })
  const ann = await person('Ann', 0, 0)
  const bob = await person('Bob', 260, 0)
  const cara = await person('Cara', 130, 200)
  await sleep(500) // the WAL materializes before an edge may name them

  const edge = (fromId: string, toId: string, kind: string, unionKind?: string) =>
    api(`/trees/${tree.id}/edges`, { method: 'POST', token: accessToken, body: { fromId, toId, kind, unionKind } })
  await edge(ann.id, bob.id, 'UNION', 'marriage')
  await edge(ann.id, cara.id, 'PARENT')
  await edge(bob.id, cara.id, 'PARENT')
  await sleep(500)

  const invite = await api<{ token: string }>(`/trees/${tree.id}/invites`, {
    method: 'POST',
    token: accessToken,
    body: { role: 'EDITOR' },
  })
  return { treeId: tree.id, token: accessToken, invite: invite.token, ann: ann.id, bob: bob.id, cara: cara.id }
}

test.beforeEach(async () => {
  scratch = await seedScratchTree()
})

test.afterEach(async () => {
  // Before the assertions would have a chance to abort the run: a failing spec
  // still takes its tree with it.
  if (scratch) await api(`/trees/${scratch.treeId}`, { method: 'DELETE', token: scratch.token }).catch(() => {})
  scratch = null
})

/**
 * Signs in as the collaborator and lands straight in the scratch tree — twice.
 *
 * The second visit is the point. A tree opened once leaves a persisted YjsDoc
 * blob behind, and the room is rehydrated from that blob on the next visit,
 * which is the state every tree the user has already worked in is in. A tree
 * whose room is still being built from Postgres does not show these bugs.
 */
async function openScratchTree(page: Page) {
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log(`  [${m.type()}] ${m.text().slice(0, 300)}`) })
  page.on('pageerror', (e) => console.log('  [pageerror] ' + e.message.slice(0, 300)))
  await page.goto(`/?join=${scratch!.invite}`)
  await page.getByTestId('dev-login-btn-collaborator').click()
  await expect(page.locator('.react-flow__node', { hasText: 'Ann' })).toBeVisible({ timeout: 15000 })
  await sleep(1200)

  // Away long enough for the room to persist itself (2s) and be dropped (3s).
  await page.goto('about:blank')
  await sleep(6000)

  await page.goto(`/?join=${scratch!.invite}`)
  await expect(page.locator('.react-flow__node', { hasText: 'Ann' })).toBeVisible({ timeout: 15000 })
  // The editor settles: the seed person POST /trees mints, Ann, Bob and Cara.
  await expect(page.locator('.react-flow__node-person')).toHaveCount(SEEDED_PEOPLE)
  await sleep(1500)
}

const select = async (page: Page, name: string) => {
  await page.locator('.react-flow__node-person', { hasText: name }).first().click()
  await expect(page.locator('.ft-edit-panel')).toBeVisible()
}

const edgeIds = (page: Page) =>
  page.locator('.react-flow__edge').evaluateAll((els) => els.map((e) => e.getAttribute('data-id') ?? ''))

/** Edge ids sampled once a second, to tell a canvas that healed from one that did not. */
async function edgeIdsOverTime(page: Page, seconds = 6) {
  const samples: string[][] = []
  for (let i = 0; i < seconds; i++) {
    samples.push(await edgeIds(page))
    await sleep(1000)
  }
  return samples
}

test('adding a partner keeps every edge that was already on the canvas', async ({ page }) => {
  await openScratchTree(page)
  const samples = await edgeIdsOverTime(page)
  console.log('SAMPLES ' + JSON.stringify(samples.map((s) => s.length)))
  const before = samples[samples.length - 1]
  expect(before.length, `expected 3 drawn edges to start, got ${JSON.stringify(samples)}`).toBe(3)

  await select(page, 'Cara')
  await page.locator('.ft-chip--spouse').click()
  await sleep(2000)

  await expect(page.locator('.react-flow__node-person')).toHaveCount(SEEDED_PEOPLE + 1)
  const after = await edgeIds(page)
  for (const id of before) expect(after, `edge ${id} vanished`).toContain(id)
})

test('a partner is drawn as two halves either side of the marker, never one line through it', async ({ page }) => {
  await openScratchTree(page)

  await select(page, 'Cara')
  await page.locator('.ft-chip--spouse').click()
  await sleep(2000)

  const ids = await edgeIds(page)
  const halves = ids.filter((id) => id.endsWith(':a') || id.endsWith(':b'))
  const whole = ids.filter((id) => !id.includes('->') && !id.endsWith(':a') && !id.endsWith(':b'))
  // Cara's new union draws as :a/:b; Ann♥Bob's does too. Any union edge drawn
  // whole is a line running behind the marker that sits on top of it.
  expect(halves.length, `halves: ${JSON.stringify(ids)}`).toBe(4)
  expect(whole, `a union drawn whole runs behind its marker: ${JSON.stringify(ids)}`).toEqual([])
})

test('a second partner does not leave a line running behind the first marker', async ({ page }) => {
  await openScratchTree(page)

  // Ann is already married to Bob; this is the second partnership.
  await select(page, 'Ann')
  await page.locator('.ft-chip--spouse').click()
  await sleep(2000)

  const crossings = await page.evaluate(() => {
    const out: { marker: string | null; edge: string | null }[] = []
    document.querySelectorAll('.react-flow__node-junction').forEach((j) => {
      const b = j.getBoundingClientRect()
      document.querySelectorAll('.react-flow__edge-path').forEach((p) => {
        const r = p.getBoundingClientRect()
        if (r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom) return
        out.push({ marker: j.getAttribute('data-id'), edge: (p.closest('.react-flow__edge') as HTMLElement)?.getAttribute('data-id') })
      })
    })
    return out
  })
  expect(crossings, `lines running behind a marker: ${JSON.stringify(crossings)}`).toEqual([])
})

test('adding a child keeps the descent lines already on the canvas', async ({ page }) => {
  await openScratchTree(page)
  const before = await edgeIds(page)
  expect(before.length).toBe(3)

  await select(page, 'Ann')
  // ＋ child asks whether the child is new before it adds anyone.
  await page.locator('.ft-chip--child').click()
  await page.getByRole('button', { name: 'Add a new person as Ann’s child' }).click()
  await sleep(2000)

  await expect(page.locator('.react-flow__node-person')).toHaveCount(SEEDED_PEOPLE + 1)
  const after = await edgeIds(page)
  // Cara still hangs off Ann♥Bob's marker, and the new child hangs off it too.
  for (const id of before) expect(after, `edge ${id} vanished`).toContain(id)
  expect(after.filter((id) => id.includes('->')).length, `descent lines: ${JSON.stringify(after)}`).toBe(2)
})
