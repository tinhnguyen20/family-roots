/**
 * Feedback loop for "edges disappear after +spouse / +child".
 *
 * Drives the REAL TreeSession + the REAL useYjsSync wiring against the running
 * dev stack, on a tree this script creates and deletes itself. No existing tree
 * is ever opened, and cleanup runs before the verdict.
 *
 *   npx tsx scratch/loop.ts
 */
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { TreeSession } from '../src/family-tree/TreeSession'
import { normalizeEdge, type RawEdge } from '../src/family-tree/relations'
import type { PersonNode, RelationEdge } from '../src/family-tree/types'

const API = 'http://localhost:4000/api'
const WS = 'ws://localhost:4000/yjs'

let token = ''
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`)
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

const KIND_TO_BACKEND = { union: 'UNION', parent: 'PARENT' } as const
const KIND_FROM_BACKEND: Record<string, string> = { UNION: 'union', SPOUSE: 'union', PARENT: 'parent' }
const fromDto = (e: any): RelationEdge =>
  normalizeEdge({ id: e.id, from: e.fromId, to: e.toId, kind: KIND_FROM_BACKEND[e.kind], unionKind: e.unionKind, since: e.since, until: e.until })

/** Mirrors src/family-tree/treeTransport.ts + treeApi.ts. */
function transport(treeId: string) {
  return {
    load: async () => {
      const t = await api<any>(`/trees/${treeId}`)
      return {
        name: t.name,
        nodes: t.persons.map((p: any) => ({ id: p.id, name: p.name, birth: p.birth, death: p.death, notes: p.notes, photoUrl: p.photoUrl, x: p.x, y: p.y })),
        edges: t.edges.map(fromDto),
        role: 'admin' as const,
      }
    },
    createPerson: async (patch: any) => api<any>(`/trees/${treeId}/persons`, { method: 'POST', body: JSON.stringify(patch) }),
    updatePerson: async (id: string, patch: any) => { await api(`/trees/${treeId}/persons/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }) },
    deletePerson: async (id: string) => { await api(`/trees/${treeId}/persons/${id}`, { method: 'DELETE' }) },
    createEdge: async (edge: any) =>
      fromDto(await api<any>(`/trees/${treeId}/edges`, {
        method: 'POST',
        body: JSON.stringify({ fromId: edge.from, toId: edge.to, kind: KIND_TO_BACKEND[edge.kind as 'union' | 'parent'], unionKind: edge.unionKind, since: edge.since, until: edge.until }),
      })),
    updateEdge: async (id: string, patch: any) => { await api(`/trees/${treeId}/edges/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }) },
    deleteEdge: async (id: string) => { await api(`/trees/${treeId}/edges/${id}`, { method: 'DELETE' }) },
    rename: async (name: string) => { await api(`/trees/${treeId}`, { method: 'PATCH', body: JSON.stringify({ name }) }) },
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const log = (...a: unknown[]) => console.log(...a)

/** A browser tab: a Y.Doc wired to a TreeSession exactly as useYjsSync does. */
function openTab(treeId: string) {
  const session = new TreeSession(transport(treeId) as any)
  const doc = new Y.Doc()
  const provider = new WebsocketProvider(WS, treeId, doc, { params: { token } })
  const persons = doc.getMap<PersonNode>('persons')
  const edges = doc.getMap<RawEdge>('edges')
  persons.observe(() => {
    const list = Array.from(persons.values())
    log(`    [yjs] persons -> ${list.length}`)
    session.reconcile({ nodes: list })
  })
  edges.observe(() => {
    const list = Array.from(edges.values()).map(normalizeEdge)
    log(`    [yjs] edges   -> ${list.length}`)
    session.reconcile({ edges: list })
  })
  const close = () => { provider.destroy(); doc.destroy(); session.dispose() }
  return { session, provider, close }
}

async function main() {
  const auth = await api<{ accessToken: string }>('/auth/dev-login', { method: 'POST', body: JSON.stringify({ key: 'primary' }) })
  token = auth.accessToken

  const tree = await api<{ id: string }>('/trees', { method: 'POST', body: JSON.stringify({ name: `ZZ scratch ${Date.now()}` }) })
  log('scratch tree', tree.id)

  let failure: string | null = null
  try {
    // ── An existing family, the way the user's tree already has one ──
    const mk = (name: string, x: number, y: number) =>
      api<any>(`/trees/${tree.id}/persons`, { method: 'POST', body: JSON.stringify({ name, x, y }) })
    const ann = await mk('Ann', 100, 100)
    const bob = await mk('Bob', 300, 100)
    const cara = await mk('Cara', 200, 300)
    await sleep(500) // the WAL materializes before the edges can name them

    const edge = (fromId: string, toId: string, kind: string, unionKind?: string) =>
      api<any>(`/trees/${tree.id}/edges`, { method: 'POST', body: JSON.stringify({ fromId, toId, kind, unionKind }) })
    await edge(ann.id, bob.id, 'UNION', 'marriage')
    await edge(ann.id, cara.id, 'PARENT')
    await edge(bob.id, cara.id, 'PARENT')
    await sleep(400) // let the WAL materialize

    // A first visit, so the room exists and its state is persisted as a YjsDoc
    // blob — which is how every tree the user has already opened looks.
    const first = openTab(tree.id)
    await sleep(1200)
    first.close()
    await sleep(4500) // blob saved (2s) and the idle room dropped (3s)

    // ── The user opens the tree again ──
    log('--- reopening the tree ---')
    const tab = openTab(tree.id)
    await sleep(600)
    await tab.session.load()

    const show = (label: string) => {
      const s = tab.session.snapshot()
      log(`${label}: ${s.nodes.length} people, ${s.edges.length} edges [${s.edges.map((e) => e.kind).join(',')}]`)
      return s
    }
    const loaded = show('after load')

    // ── The user's steps ──
    const newbie = await tab.session.apply({ kind: 'addPerson', at: { x: 600, y: 100 } })
    show('after +person')
    await tab.session.apply({ kind: 'addRelative', personId: newbie!, relative: 'partner', unionKind: 'marriage' })
    await sleep(400)
    const afterSpouse = show('after +spouse')

    await tab.session.apply({ kind: 'addRelative', personId: newbie!, relative: 'child' })
    await sleep(400)
    const afterChild = show('after +child')

    tab.close()
    const server = await api<any>(`/trees/${tree.id}`)
    log(`server: ${server.persons.length} people, ${server.edges.length} edges`)

    const problems: string[] = []
    if (loaded.edges.length !== 3) problems.push(`load: expected 3 edges, got ${loaded.edges.length}`)
    // +spouse adds one union: 4 edges, and every person still on the canvas.
    if (afterSpouse.edges.length !== 4)
      problems.push(`after +spouse: expected 4 edges, got ${afterSpouse.edges.length} — edges disappeared`)
    // POST /trees mints a person of its own, so the seed above is Ann, Bob and
    // Cara on top of it: 4, then the new person and their partner.
    if (afterSpouse.nodes.length !== 6)
      problems.push(`after +spouse: expected 6 people, got ${afterSpouse.nodes.length} — people disappeared`)
    // +child adds a child with two parent edges: 6 edges, 6 people.
    if (afterChild.edges.length !== 6)
      problems.push(`after +child: expected 6 edges, got ${afterChild.edges.length} — edges disappeared`)
    if (server.edges.length !== 6) problems.push(`server: expected 6 edges, got ${server.edges.length}`)
    if (problems.length) failure = problems.join('\n  ')
  } finally {
    await api(`/trees/${tree.id}`, { method: 'DELETE' }).catch((e) => log('cleanup failed', e))
    log('deleted scratch tree', tree.id)
  }

  if (failure) { console.log(`\nRED\n  ${failure}`); process.exit(1) }
  console.log('\nGREEN')
  process.exit(0)
}

main().catch((e) => { console.error(e); process.exit(1) })
