/**
 * TreeSession tests.
 *
 * No DOM, no React, no server: the session runs against an in-memory transport
 * whose responses can be held open, so the in-flight window that used to be
 * unreachable — the one draggedPos was patching over — is directly testable.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeKinship } from './familyGraph'
import { TreeSession, type TreeTransport } from './TreeSession'
import type { Role } from './permissions'
import { refusalSentence } from './photoCheck'
import type { UnionKind } from './relations'
import type { PersonNode, RelationEdge, UnionEdge } from './types'

const person = (id: string, over: Partial<PersonNode> = {}): PersonNode => ({
  id,
  name: id.toUpperCase(),
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x: 0,
  y: 0,
  ...over,
})

interface Recorded {
  method: string
  args: unknown[]
}

/** The tree every fake transport serves, and the one its photo addresses name. */
const TREE_ID = 't1'

/** A rejection shaped like the ApiError apiFetch throws: a status, and a 400's code. */
const refusal = (status: number, code?: string) =>
  Object.assign(new Error(`refused with ${status}`), { status, ...(code ? { code } : {}) })

function fakeTransport(
  initial: {
    name?: string
    nodes?: PersonNode[]
    edges?: RelationEdge[]
    role?: Role
    /** The person this member has marked as themselves. */
    me?: string | null
    /** People other members have marked. */
    taken?: string[]
  } = {},
) {
  const tree = {
    name: initial.name ?? 'Tree',
    nodes: initial.nodes ?? [],
    edges: initial.edges ?? [],
    // Most of these tests are about what a session does when it may write, so
    // the fake hands out an editor unless a test is about the other case.
    role: initial.role ?? ('editor' as Role),
    me: initial.me ?? null,
    taken: initial.taken ?? [],
  }

  const calls: Recorded[] = []
  const queued: Array<() => void> = []
  let paused = false
  let failNext = false
  /** One method's next call rejects with this, whatever else is called first. */
  const failures = new Map<string, unknown>()
  let ids = 0
  let photos = 0

  function settle<T>(value: T, method?: string): Promise<T> {
    if (method && failures.has(method)) {
      const err = failures.get(method)
      failures.delete(method)
      return Promise.reject(err)
    }
    if (failNext) {
      failNext = false
      return Promise.reject(new Error('transport failed'))
    }
    if (!paused) return Promise.resolve(value)
    return new Promise<T>((resolve) => queued.push(() => resolve(value)))
  }

  const record = (method: string, ...args: unknown[]) => calls.push({ method, args })

  const transport: TreeTransport = {
    load: () => {
      record('load')
      return settle({
        name: tree.name,
        nodes: tree.nodes.map((n) => ({ ...n })),
        edges: tree.edges.map((e) => ({ ...e })),
        role: tree.role,
        myPersonId: tree.me,
        takenPersonIds: [...tree.taken],
      })
    },
    createPerson: (patch) => {
      record('createPerson', patch)
      return settle(person(`new${++ids}`, { name: 'New person', ...patch }))
    },
    updatePerson: (personId, patch) => {
      record('updatePerson', personId, patch)
      return settle(undefined, 'updatePerson')
    },
    updatePositions: (positions) => {
      record('updatePositions', positions)
      return settle(undefined)
    },
    deletePerson: (personId) => {
      record('deletePerson', personId)
      return settle(undefined)
    },
    deleteEdge: (edgeId) => {
      record('deleteEdge', edgeId)
      return settle(undefined).then(() => {
        tree.edges = tree.edges.filter((e) => e.id !== edgeId)
      })
    },
    createEdge: (edge) => {
      record('createEdge', edge)
      return settle(
        edge.kind === 'union'
          ? { id: `e${++ids}`, ...edge, kind: 'union' as const, unionKind: edge.unionKind ?? 'marriage' }
          : { id: `e${++ids}`, from: edge.from, to: edge.to, kind: 'parent' as const },
      )
    },
    updateEdge: (edgeId, patch) => {
      record('updateEdge', edgeId, patch)
      // Applied only once the call actually succeeds, like the server would.
      return settle(undefined).then(() => {
        const index = tree.edges.findIndex((e) => e.id === edgeId)
        const edge = tree.edges[index]
        if (edge?.kind === 'union') tree.edges[index] = { ...edge, ...patch }
      })
    },
    rename: (name) => {
      record('rename', name)
      return settle(undefined)
    },
    uploadPhoto: (picture) => {
      record('uploadPhoto', picture)
      return settle(`/trees/${TREE_ID}/photos/ph${++photos}`, 'uploadPhoto')
    },
    markSelf: (personId) => {
      record('markSelf', personId)
      return settle(personId, 'markSelf').then((marked) => {
        tree.me = marked
        return marked
      })
    },
  }

  return {
    transport,
    calls,
    pause: () => {
      paused = true
    },
    failNextCall: () => {
      failNext = true
    },
    /** The next call to `method` rejects with `err`; calls to anything else go through. */
    failNextCallTo: (method: 'uploadPhoto' | 'updatePerson' | 'markSelf', err: unknown = refusal(500)) => {
      failures.set(method, err)
    },
    setRole: (role: Role) => {
      tree.role = role
    },
    /** Let debounce timers fire, release every held response, drain microtasks. */
    flush: async () => {
      await new Promise((resolve) => setTimeout(resolve, 1))
      paused = false
      const pending = queued.splice(0)
      for (const release of pending) release()
      await new Promise((resolve) => setImmediate(resolve))
    },
  }
}

const union = (id: string, from: string, to: string, unionKind: UnionKind = 'marriage'): UnionEdge => ({
  id,
  from,
  to,
  kind: 'union',
  unionKind,
})

const kindOf = (session: TreeSession, unionId: string) => {
  const edge = session.snapshot().edges.find((e) => e.id === unionId)
  return edge?.kind === 'union' ? edge.unionKind : null
}

const nameOf = (session: TreeSession, id: string) =>
  session.snapshot().nodes.find((n) => n.id === id)?.name

const posOf = (session: TreeSession, id: string) => {
  const node = session.snapshot().nodes.find((n) => n.id === id)
  return node ? { x: node.x, y: node.y } : null
}

async function loadedSession(fake: ReturnType<typeof fakeTransport>) {
  const session = new TreeSession(fake.transport, { treeId: TREE_ID, renameDebounceMs: 0, fieldDebounceMs: 0 })
  await session.load()
  return session
}

// ── The three writers ─────────────────────────────────────────────

test('a collaborator update does not revert an edit still in flight', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  fake.pause()
  const editing = session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  assert.equal(nameOf(session, 'p1'), 'Alice M')

  // A Yjs push arrives carrying state from before the edit
  session.reconcile({ nodes: [person('p1', { name: 'Alice' })] })
  assert.equal(nameOf(session, 'p1'), 'Alice M', 'in-flight edit was clobbered by remote state')

  await fake.flush()
  await editing
  assert.equal(nameOf(session, 'p1'), 'Alice M')
})

test('a collaborator update does not revert a drag still in flight', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { x: 10, y: 10 })] })
  const session = await loadedSession(fake)

  fake.pause()
  const dragging = session.apply({ kind: 'updatePerson', personId: 'p1', patch: { x: 400, y: 250 } })
  session.reconcile({ nodes: [person('p1', { x: 10, y: 10 })] })

  assert.deepEqual(posOf(session, 'p1'), { x: 400, y: 250 })

  await fake.flush()
  await dragging
  assert.deepEqual(posOf(session, 'p1'), { x: 400, y: 250 })
})

test('a collaborator edit to another person is not lost by a local edit', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' }), person('p2', { name: 'Bob' })] })
  const session = await loadedSession(fake)

  fake.pause()
  const editing = session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  session.reconcile({ nodes: [person('p1', { name: 'Alice' }), person('p2', { name: 'Bobby' })] })

  assert.equal(nameOf(session, 'p1'), 'Alice M')
  assert.equal(nameOf(session, 'p2'), 'Bobby')

  await fake.flush()
  await editing
})

test('load replaces remote state', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  assert.equal(session.snapshot().status, 'ready')
  assert.equal(session.snapshot().treeName, 'Tree')
  assert.equal(session.snapshot().nodes.length, 1)
})

test('a rename typed while the load is in flight is not clobbered by it', async () => {
  const fake = fakeTransport({ name: 'New family tree' })
  const session = new TreeSession(fake.transport, { treeId: TREE_ID, renameDebounceMs: 0 })

  fake.pause()
  const loading = session.load()
  void session.apply({ kind: 'rename', name: 'The Moreaus' })
  assert.equal(session.snapshot().treeName, 'The Moreaus')

  await fake.flush()
  await loading

  assert.equal(session.snapshot().treeName, 'The Moreaus')
})

test('a burst of renames settles on the last one and leaves nothing pending', async () => {
  const fake = fakeTransport({ name: 'Tree' })
  const session = await loadedSession(fake)

  for (const name of ['T', 'Th', 'The', 'The M']) {
    void session.apply({ kind: 'rename', name })
  }
  assert.equal(session.snapshot().treeName, 'The M')

  await fake.flush()

  assert.equal(session.snapshot().treeName, 'The M')
  assert.equal(fake.calls.filter((c) => c.method === 'rename').length, 1, 'debounce sent more than one rename')

  // remote is now authoritative, so a reconcile does not resurrect an old name
  session.reconcile({ nodes: [] })
  assert.equal(session.snapshot().treeName, 'The M')
})

test('a burst of field edits to one person settles on one merged write', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice', birth: '' })] })
  const session = await loadedSession(fake)

  for (const name of ['A', 'Al', 'Ali', 'Alice M']) {
    void session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name } })
  }
  void session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { birth: '1950' } })

  assert.equal(nameOf(session, 'p1'), 'Alice M')

  await fake.flush()

  const calls = fake.calls.filter((c) => c.method === 'updatePerson')
  assert.equal(calls.length, 1, 'debounce sent more than one updatePerson call')
  assert.deepEqual(calls[0].args[1], { name: 'Alice M', birth: '1950' }, 'fields from the burst were not merged')
})

test('field edits to two different people each get their own write', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' }), person('p2', { name: 'Bob' })] })
  const session = await loadedSession(fake)

  void session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name: 'Alice M' } })
  void session.apply({ kind: 'updatePersonField', personId: 'p2', patch: { name: 'Bob M' } })

  await fake.flush()

  const calls = fake.calls.filter((c) => c.method === 'updatePerson')
  assert.equal(calls.length, 2)
  assert.deepEqual(
    calls.map((c) => c.args[0]).sort(),
    ['p1', 'p2'],
  )
})

test('undo of a still-debounced field edit is not clobbered by the stale write', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name: 'Alice M' } })
  // The forward debounce timer is still pending: undo must re-enter the same
  // debounced path and replace it, or the stale 'Alice M' write lands after.
  await session.undo()
  await fake.flush()

  assert.equal(nameOf(session, 'p1'), 'Alice')
  const calls = fake.calls.filter((c) => c.method === 'updatePerson')
  assert.equal(calls.length, 1, 'the undo did not cancel the pending forward write')
  assert.deepEqual(calls[0].args[1], { name: 'Alice' })
})

test('dispose flushes a still-pending field edit instead of dropping it', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  void session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name: 'Alice M' } })
  session.dispose()

  await fake.flush()

  const calls = fake.calls.filter((c) => c.method === 'updatePerson')
  assert.equal(calls.length, 1, 'dispose dropped the pending edit instead of flushing it')
  assert.deepEqual(calls[0].args[1], { name: 'Alice M' })
})

test('undo restores the previous tree name', async () => {
  const fake = fakeTransport({ name: 'Tree' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'rename', name: 'The Moreaus' })
  await fake.flush()
  await session.undo()
  await fake.flush()

  assert.equal(session.snapshot().treeName, 'Tree')
})

test('a failed load surfaces an error instead of throwing', async () => {
  const fake = fakeTransport()
  fake.failNextCall()
  const session = new TreeSession(fake.transport, { treeId: TREE_ID })

  await session.load()

  assert.equal(session.snapshot().status, 'error')
  assert.equal(session.snapshot().error, 'Could not load this tree')
})

// ── Optimistic removal ────────────────────────────────────────────

test('a removed person disappears before the transport acknowledges', async () => {
  const fake = fakeTransport({
    nodes: [person('p1'), person('p2')],
    edges: [{ id: 'e1', from: 'p1', to: 'p2', kind: 'parent' }],
  })
  const session = await loadedSession(fake)

  fake.pause()
  const removing = session.apply({ kind: 'removePerson', personId: 'p1' })

  assert.deepEqual(session.snapshot().nodes.map((n) => n.id), ['p2'])
  assert.deepEqual(session.snapshot().edges, [], 'edge to a removed person was left dangling')

  await fake.flush()
  await removing
  assert.deepEqual(session.snapshot().nodes.map((n) => n.id), ['p2'])
})

test('an edge whose endpoint is missing is never exposed', async () => {
  const fake = fakeTransport({
    nodes: [person('p1')],
    edges: [{ id: 'e1', from: 'p1', to: 'ghost', kind: 'parent' }],
  })
  const session = await loadedSession(fake)

  assert.deepEqual(session.snapshot().edges, [])
})

// ── Kinship ───────────────────────────────────────────────────────

test('adding a child links it to the anchor and the anchor’s partner', async () => {
  const fake = fakeTransport({
    nodes: [person('p1'), person('p2')],
    edges: [union('e1', 'p1', 'p2')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'p1', relative: 'child' })

  const parentEdges = session
    .snapshot()
    .edges.filter((e) => e.kind === 'parent' && e.to === childId)
    .map((e) => e.from)
    .sort()

  assert.deepEqual(parentEdges, ['p1', 'p2'])
})

test('adding a sibling links it to the anchor’s parents', async () => {
  const fake = fakeTransport({
    nodes: [person('mum'), person('dad'), person('kid')],
    edges: [
      { id: 'e1', from: 'mum', to: 'kid', kind: 'parent' },
      { id: 'e2', from: 'dad', to: 'kid', kind: 'parent' },
    ],
  })
  const session = await loadedSession(fake)

  const siblingId = await session.apply({ kind: 'addRelative', personId: 'kid', relative: 'sibling' })

  const parents = session
    .snapshot()
    .edges.filter((e) => e.kind === 'parent' && e.to === siblingId)
    .map((e) => e.from)
    .sort()

  assert.deepEqual(parents, ['dad', 'mum'])
})

test('a child chip does not pick between two relationships', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('tyler')],
    edges: [union('u1', 'ann', 'bob'), union('u2', 'ann', 'tyler', 'formerMarriage')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })

  assert.deepEqual(
    session.graph().parentsOf(childId!),
    ['ann'],
    'the child was filed under one of the two couples without being asked',
  )
})

test('adding a partner creates a union, not a bare edge', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)

  const partnerId = await session.apply({ kind: 'addRelative', personId: 'p1', relative: 'partner' })

  const edge = session.snapshot().edges.find((e) => e.kind === 'union')
  assert.ok(edge && edge.kind === 'union')
  assert.equal(edge.unionKind, 'marriage')
  assert.deepEqual([edge.from, edge.to].sort(), ['p1', partnerId].sort())
})

test('a second partner goes on the side of someone that is free', async () => {
  // Both on one side and the first couple's line would run the length of the
  // canvas, behind the second couple's marker and through whoever is between.
  const fake = fakeTransport({ nodes: [person('ann', { x: 0 })] })
  const session = await loadedSession(fake)

  const bob = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' })
  const tyler = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' })

  const at = (id: string | null) => session.snapshot().nodes.find((n) => n.id === id)!.x
  assert.ok(at(bob) > 0, 'the first partner goes to the right')
  assert.ok(at(tyler) < 0, 'the second flanks them on the left instead of stacking up')
})

test('a third partner goes out past the emptier side rather than on top of anyone', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 0 })] })
  const session = await loadedSession(fake)

  const ids = [
    await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' }),
    await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' }),
    await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' }),
  ]

  const xs = ids.map((id) => session.snapshot().nodes.find((n) => n.id === id)!.x)
  assert.equal(new Set(xs).size, 3, 'no two partners are put in the same place')
})

// ── Unions ────────────────────────────────────────────────────────

test('changing a union kind is visible before the transport answers', async () => {
  const fake = fakeTransport({ nodes: [person('p1'), person('p2')], edges: [union('e1', 'p1', 'p2')] })
  const session = await loadedSession(fake)

  fake.pause()
  const changing = session.apply({ kind: 'setUnionKind', unionId: 'e1', unionKind: 'formerMarriage' })
  assert.equal(kindOf(session, 'e1'), 'formerMarriage')

  await fake.flush()
  await changing
  assert.equal(kindOf(session, 'e1'), 'formerMarriage')
})

test('a collaborator push does not revert a union kind still in flight', async () => {
  const fake = fakeTransport({ nodes: [person('p1'), person('p2')], edges: [union('e1', 'p1', 'p2')] })
  const session = await loadedSession(fake)

  fake.pause()
  const changing = session.apply({ kind: 'setUnionKind', unionId: 'e1', unionKind: 'formerMarriage' })
  session.reconcile({ edges: [union('e1', 'p1', 'p2')] })

  assert.equal(kindOf(session, 'e1'), 'formerMarriage', 'in-flight change was clobbered')

  await fake.flush()
  await changing
  assert.equal(kindOf(session, 'e1'), 'formerMarriage')
})

test('a failed union change rolls back and reports', async () => {
  const fake = fakeTransport({ nodes: [person('p1'), person('p2')], edges: [union('e1', 'p1', 'p2')] })
  const session = await loadedSession(fake)

  fake.failNextCall()
  await session.apply({ kind: 'setUnionKind', unionId: 'e1', unionKind: 'formerMarriage' })

  assert.equal(kindOf(session, 'e1'), 'marriage')
  assert.equal(session.snapshot().error, 'Could not change that relationship')
})

test('undo puts a union kind back', async () => {
  const fake = fakeTransport({ nodes: [person('p1'), person('p2')], edges: [union('e1', 'p1', 'p2')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'setUnionKind', unionId: 'e1', unionKind: 'formerMarriage' })
  await session.undo()

  assert.equal(kindOf(session, 'e1'), 'marriage')
})

test('setting a union to the kind it already has does nothing', async () => {
  const fake = fakeTransport({ nodes: [person('p1'), person('p2')], edges: [union('e1', 'p1', 'p2')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'setUnionKind', unionId: 'e1', unionKind: 'marriage' })

  assert.equal(session.snapshot().canUndo, false)
  assert.equal(fake.calls.filter((c) => c.method === 'updateEdge').length, 0)
})

test('a new person is nudged clear of one already at that point', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  const id = await session.apply({ kind: 'addPerson', at: { x: 100, y: 100 } })
  const placed = posOf(session, id!)

  assert.notDeepEqual(placed, { x: 100, y: 100 })
  assert.ok(Math.abs(placed!.x - 100) >= 28 || Math.abs(placed!.y - 100) >= 12)
})

test('adding a relative to an unknown person is a no-op', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)

  assert.equal(await session.apply({ kind: 'addRelative', personId: 'ghost', relative: 'child' }), null)
  assert.equal(session.snapshot().nodes.length, 1)
})

test('a new partner can be added with the kind of relationship chosen', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  await session.apply({
    kind: 'addRelative',
    personId: 'ann',
    relative: 'partner',
    unionKind: 'formerMarriage',
  })

  assert.equal(session.graph().unionsOf('ann')[0].kind, 'formerMarriage')
})

// ── Relationships between people who already exist ────────────────

test('two existing people can be linked as partners', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('tyler')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addUnion', a: 'ann', b: 'tyler', unionKind: 'formerMarriage' })

  const unions = session.graph().unionsOf('ann')
  assert.equal(unions.length, 1)
  assert.deepEqual(unions[0].members, ['ann', 'tyler'])
  assert.equal(unions[0].kind, 'formerMarriage')
})

test('linking a pair that is already linked does nothing', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob')],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addUnion', a: 'bob', b: 'ann', unionKind: 'formerMarriage' })

  assert.equal(session.graph().unionsOf('ann').length, 1, 'a second union was created for the same pair')
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('a person cannot be linked to themselves, or to someone who is not there', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addUnion', a: 'ann', b: 'ann', unionKind: 'marriage' })
  await session.apply({ kind: 'addUnion', a: 'ann', b: 'ghost', unionKind: 'marriage' })

  assert.equal(session.snapshot().edges.length, 0)
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('undo takes back a union that was just added', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('tyler')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addUnion', a: 'ann', b: 'tyler', unionKind: 'marriage' })
  await session.undo()

  assert.deepEqual(session.graph().unionsOf('ann'), [])
})

test('removing a union takes it off the canvas before the transport answers', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob')],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  fake.pause()
  const removing = session.apply({ kind: 'removeUnion', unionId: 'u1' })
  assert.deepEqual(session.snapshot().edges, [])

  await fake.flush()
  await removing
  assert.deepEqual(session.snapshot().edges, [])
})

test('removing a union leaves the people and their children alone', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('bobby')],
    edges: [
      union('u1', 'ann', 'bob'),
      { id: 'e1', from: 'ann', to: 'bobby', kind: 'parent' },
      { id: 'e2', from: 'bob', to: 'bobby', kind: 'parent' },
    ],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removeUnion', unionId: 'u1' })

  assert.equal(session.snapshot().nodes.length, 3)
  assert.deepEqual(session.graph().parentsOf('bobby').sort(), ['ann', 'bob'])
})

test('a removed union comes back with its kind and dates on undo', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('tyler')],
    edges: [{ ...union('u1', 'ann', 'tyler', 'formerMarriage'), since: '1998', until: '2004' }],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removeUnion', unionId: 'u1' })
  await session.undo()

  const restored = session.graph().unionsOf('ann')[0]
  assert.ok(restored, 'the union was not restored')
  assert.equal(restored.kind, 'formerMarriage')
  assert.equal(restored.since, '1998')
  assert.equal(restored.until, '2004')
})

test('a failed union removal puts it back and reports', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob')],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  fake.failNextCall()
  await session.apply({ kind: 'removeUnion', unionId: 'u1' })

  assert.equal(session.graph().unionsOf('ann').length, 1)
  assert.equal(session.snapshot().error, 'Could not remove that relationship')
})

test('removing a union that is not there is a no-op', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removeUnion', unionId: 'ghost' })

  assert.equal(session.snapshot().error, null)
  assert.equal(fake.calls.filter((c) => c.method === 'deleteEdge').length, 0)
})

// ── Children of a particular union ────────────────────────────────

test('a child added to a union gets both members as parents', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('tyler')],
    edges: [union('u1', 'ann', 'tyler', 'formerMarriage')],
  })
  const session = await loadedSession(fake)

  const tony = await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })

  assert.ok(tony)
  assert.deepEqual(session.graph().parentsOf(tony).sort(), ['ann', 'tyler'])
  assert.deepEqual(session.graph().childrenOfUnion('u1'), [tony])
})

test('a child is added to the union asked for, not the first one', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('tyler')],
    edges: [union('u1', 'ann', 'bob'), union('u2', 'ann', 'tyler', 'formerMarriage')],
  })
  const session = await loadedSession(fake)

  const tony = await session.apply({ kind: 'addChildToUnion', unionId: 'u2' })

  assert.deepEqual(session.graph().parentsOf(tony!).sort(), ['ann', 'tyler'])
})

test('a child added to a union is placed below the couple', async () => {
  const fake = fakeTransport({
    nodes: [person('ann', { x: 100, y: 100 }), person('bob', { x: 300, y: 100 })],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })
  const at = posOf(session, childId!)

  assert.ok(at)
  assert.ok(at.y > 100, 'the child should sit a generation below its parents')
  assert.ok(at.x > 100 && at.x < 300, 'and between them')
})

test('undo removes a child added to a union', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob')],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })
  await session.undo()

  assert.deepEqual(session.graph().childrenOfUnion('u1'), [])
  assert.equal(session.snapshot().nodes.length, 2)
})

test('adding a child to an unknown union is a no-op', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  assert.equal(await session.apply({ kind: 'addChildToUnion', unionId: 'ghost' }), null)
  assert.equal(session.snapshot().nodes.length, 1)
})

test('a child can be recorded under one parent alone', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToPerson', personId: 'ann' })

  assert.ok(childId)
  assert.deepEqual(session.graph().parentsOf(childId), ['ann'])
  assert.ok(posOf(session, childId)!.y > 100, 'the child should sit a generation below')
})

test('a child recorded under one parent gets no second parent, even when there is only one candidate', async () => {
  // The panel offers "no second parent" next to each partner. Choosing it is a
  // statement, so the session must not helpfully co-parent bob onto the child.
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob')],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToPerson', personId: 'ann' })

  assert.deepEqual(session.graph().parentsOf(childId!), ['ann'])
  assert.deepEqual(session.graph().childrenOfUnion('u1'), [])
})

test('undo removes a child recorded under one parent', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addChildToPerson', personId: 'ann' })
  await session.undo()

  assert.deepEqual(session.graph().childrenOf('ann'), [])
  assert.equal(session.snapshot().nodes.length, 1)
})

test('adding a child to an unknown person is a no-op', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  assert.equal(await session.apply({ kind: 'addChildToPerson', personId: 'ghost' }), null)
  assert.equal(session.snapshot().nodes.length, 1)
})

// ── Parents of someone already on the canvas ──────────────────────

// `pe` ids, because the fake transport mints e1, e2… for edges it creates: a
// seeded edge called e1 would be overwritten by the first one a test adds.
const parentEdge = (id: string, from: string, to: string): RelationEdge => ({
  id,
  from,
  to,
  kind: 'parent',
})

test('someone already on the canvas can be recorded as a parent', async () => {
  // The flow this exists for: cara was added under ann, ann later married bob,
  // and bob is cara's parent too. Nothing but this could say so.
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('cara')],
    edges: [union('u1', 'ann', 'bob'), parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'bob' })

  assert.deepEqual(session.graph().parentsOf('cara').sort(), ['ann', 'bob'])
  assert.deepEqual(session.graph().childrenOfUnion('u1'), ['cara'])
})

test('recording a parent who is already one does nothing', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'ann' })

  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('nobody can be their own parent, or a parent who is not there', async () => {
  const fake = fakeTransport({ nodes: [person('cara')] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'cara' })
  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'ghost' })
  await session.apply({ kind: 'addParent', childId: 'ghost', parentId: 'cara' })

  assert.deepEqual(session.snapshot().edges, [])
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('a descendant cannot be recorded as a parent', async () => {
  // cara's daughter is not also cara's mother: the ancestry would close into a
  // loop, and every traversal above cara would be nonsense afterwards.
  const fake = fakeTransport({
    nodes: [person('cara'), person('daisy'), person('erin')],
    edges: [parentEdge('pe1', 'cara', 'daisy'), parentEdge('pe2', 'daisy', 'erin')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'erin' })

  assert.deepEqual(session.graph().parentsOf('cara'), [])
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('a third parent is declined', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('tyler'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara'), parentEdge('pe2', 'bob', 'cara')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'tyler' })

  assert.deepEqual(session.graph().parentsOf('cara').sort(), ['ann', 'bob'])
  assert.equal(fake.calls.filter((c) => c.method === 'createEdge').length, 0)
})

test('＋ parent does not mint a third parent either', async () => {
  // The canvas chip and the mobile add-grid both come through addRelative, so
  // the cap has to hold there too — otherwise the panel refuses a third parent
  // and the chip beside the node grants one.
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara'), parentEdge('pe2', 'bob', 'cara')],
  })
  const session = await loadedSession(fake)

  assert.equal(await session.apply({ kind: 'addRelative', personId: 'cara', relative: 'parent' }), null)

  assert.deepEqual(session.graph().parentsOf('cara').sort(), ['ann', 'bob'])
  assert.equal(session.snapshot().nodes.length, 3)
})

test('undo takes back a parent that was just recorded', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('cara')],
    edges: [],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'ann' })
  await session.undo()

  assert.deepEqual(session.graph().parentsOf('cara'), [])
  assert.equal(session.snapshot().nodes.length, 2)
})

test('a failed parent link reports instead of showing one that is not there', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('cara')] })
  const session = await loadedSession(fake)

  fake.failNextCall()
  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'ann' })

  assert.deepEqual(session.graph().parentsOf('cara'), [])
  assert.equal(session.snapshot().error, 'Could not add that relationship')
})

test('removing a parent takes the link off before the transport answers', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara'), parentEdge('pe2', 'bob', 'cara')],
  })
  const session = await loadedSession(fake)

  fake.pause()
  const removing = session.apply({ kind: 'removeParent', childId: 'cara', parentId: 'bob' })
  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])

  await fake.flush()
  await removing
  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])
  assert.equal(session.snapshot().nodes.length, 3, 'nobody should have been removed')
})

test('undo puts a removed parent back', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removeParent', childId: 'cara', parentId: 'ann' })
  await session.undo()

  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])
})

test('a failed parent removal puts it back and reports', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  fake.failNextCall()
  await session.apply({ kind: 'removeParent', childId: 'cara', parentId: 'ann' })

  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])
  assert.equal(session.snapshot().error, 'Could not remove that relationship')
})

test('removing a parentage that was never recorded is a no-op', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('cara')],
    edges: [parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removeParent', childId: 'cara', parentId: 'bob' })

  assert.deepEqual(session.graph().parentsOf('cara'), ['ann'])
  assert.equal(fake.calls.filter((c) => c.method === 'deleteEdge').length, 0)
})

// ── Where a new parent or child stands ────────────────────────────

// Generation lines sit 169px apart (a 58px box, a 55px gap either side of the
// couple's rank, and that rank's own pixel), and a line runs through the middle
// of the boxes on it. So a row whose boxes have their top edge at y has the next
// row's at y + 169, wherever the person a relative was added to is standing.

test('a new parent stands on the generation line above', async () => {
  const fake = fakeTransport({
    nodes: [person('gma', { x: 0, y: 0 }), person('mom', { x: 300, y: 169 })],
    edges: [parentEdge('pe1', 'gma', 'mom')],
  })
  const session = await loadedSession(fake)

  const parentId = await session.apply({ kind: 'addRelative', personId: 'mom', relative: 'parent' })

  assert.deepEqual(posOf(session, parentId!), { x: 300, y: 0 }, 'the second parent belongs on gma’s row')
})

test('a new child stands on the generation line below', async () => {
  const fake = fakeTransport({
    nodes: [person('gma', { x: 0, y: 0 }), person('mom', { x: 300, y: 169 })],
    edges: [parentEdge('pe1', 'gma', 'mom')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'gma', relative: 'child' })

  assert.deepEqual(posOf(session, childId!), { x: 0, y: 169 }, 'the second child belongs on mom’s row')
})

test('a parent for someone in the first generation starts a row one gap above', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  const parentId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'parent' })

  assert.deepEqual(posOf(session, parentId!), { x: 100, y: -69 })
})

test('a child for someone in the last generation starts a row one gap below', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })

  assert.deepEqual(posOf(session, childId!), { x: 100, y: 269 })
})

test('someone dragged off their row still gets relatives on the rows either side of it', async () => {
  // Mom belongs on the second row (y 169) and has been left 81px below it.
  const fake = fakeTransport({
    nodes: [person('gma', { x: 0, y: 0 }), person('mom', { x: 300, y: 250 })],
    edges: [parentEdge('pe1', 'gma', 'mom')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'mom', relative: 'child' })
  const parentId = await session.apply({ kind: 'addRelative', personId: 'mom', relative: 'parent' })

  assert.equal(posOf(session, childId!)!.y, 338, 'the third row, not 169px below where mom was left')
  assert.equal(posOf(session, parentId!)!.y, 0, 'the first row, not 169px above where mom was left')
})

test('someone standing a long way from their row gets relatives beside where they stand', async () => {
  // Mom was left two rows below gma. Her child goes on the row under her, not
  // on the row the tree's shape would have given her children — which is above
  // where she is standing.
  const fake = fakeTransport({
    nodes: [person('gma', { x: 0, y: 0 }), person('mom', { x: 300, y: 400 })],
    edges: [parentEdge('pe1', 'gma', 'mom')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'mom', relative: 'child' })

  assert.deepEqual(posOf(session, childId!), { x: 300, y: 507 })
})

test('someone related to nobody gets relatives on the rows either side of where they stand', async () => {
  // Nothing in the tree's shape says which row a free-standing person is in,
  // so where they were put is all there is to go on.
  const fake = fakeTransport({
    nodes: [person('gma', { x: 0, y: 0 }), person('mom', { x: 0, y: 169 }), person('loner', { x: 600, y: 338 })],
    edges: [parentEdge('pe1', 'gma', 'mom')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'loner', relative: 'child' })
  const parentId = await session.apply({ kind: 'addRelative', personId: 'loner', relative: 'parent' })

  assert.deepEqual(posOf(session, childId!), { x: 600, y: 507 }, 'below them')
  assert.deepEqual(posOf(session, parentId!), { x: 600, y: 169 }, 'above them')
})

test('a couple standing on different rows has their child put below the lower of the two', async () => {
  const fake = fakeTransport({
    nodes: [person('ann', { x: 100, y: 100 }), person('bob', { x: 300, y: 269 })],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })

  assert.deepEqual(posOf(session, childId!), { x: 200, y: 438 })
})

test('the chip’s child of a couple stands below the lower of the two as well', async () => {
  // ＋ child on Ann records Bob as the other parent too, so it is the couple's
  // child and belongs under both of them — still beneath Ann, where the chip
  // has always put it.
  const fake = fakeTransport({
    nodes: [person('ann', { x: 100, y: 100 }), person('bob', { x: 300, y: 269 })],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })

  assert.deepEqual(session.graph().parentsOf(childId!).sort(), ['ann', 'bob'])
  assert.deepEqual(posOf(session, childId!), { x: 100, y: 438 })
})

test('a taken spot moves the new person along the row, never off it', async () => {
  const fake = fakeTransport({
    nodes: [person('ann', { x: 100, y: 100 }), person('cara', { x: 100, y: 269 })],
    edges: [parentEdge('pe1', 'ann', 'cara')],
  })
  const session = await loadedSession(fake)

  const second = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })
  const third = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })

  assert.deepEqual(posOf(session, second!), { x: 300, y: 269 }, 'beside Cara, on her row')
  assert.deepEqual(posOf(session, third!), { x: 500, y: 269 }, 'and the next one beside that')
})

test('a couple’s child stands on the row below them, between the two', async () => {
  const fake = fakeTransport({
    nodes: [person('ann', { x: 100, y: 100 }), person('bob', { x: 300, y: 100 })],
    edges: [union('u1', 'ann', 'bob')],
  })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })

  assert.deepEqual(posOf(session, childId!), { x: 200, y: 269 })
})

test('a child recorded under one parent stands on the row below that parent', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  const childId = await session.apply({ kind: 'addChildToPerson', personId: 'ann' })

  assert.deepEqual(posOf(session, childId!), { x: 100, y: 269 })
})

test('a partner and a sibling stay on the row of the person they were added to', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 250 })] })
  const session = await loadedSession(fake)

  const partnerId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' })
  const siblingId = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'sibling' })

  assert.equal(posOf(session, partnerId!)!.y, 250)
  // The sibling's first choice of spot is where the partner now stands, so it
  // is nudged clear the way a free-standing person is: off the row is allowed.
  assert.ok(Math.abs(posOf(session, siblingId!)!.y - 250) < 30, 'a sibling is not moved to another generation')
})

test('undo takes back a parent added on the row above', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { x: 100, y: 100 })] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'parent' })
  await session.undo()

  assert.deepEqual(session.snapshot().nodes.map((n) => n.id), ['ann'])
  assert.deepEqual(session.graph().parentsOf('ann'), [])
})

// ── What a role may write ─────────────────────────────────────────

const writes = (fake: ReturnType<typeof fakeTransport>) =>
  fake.calls.filter((c) => c.method !== 'load').map((c) => c.method)

test('the role comes off the load', async () => {
  const fake = fakeTransport({ nodes: [person('ann')], role: 'admin' })
  const session = await loadedSession(fake)

  assert.equal(session.snapshot().role, 'admin')
})

test('a tree whose role is not known yet reports no role, and gates on none', async () => {
  // Unknown is not viewer. The panel reads null as "no" and offers nothing, but
  // the session has nothing to check against — renaming a tree you just made
  // happens while its first load is still in flight.
  const fake = fakeTransport({ nodes: [person('ann')], name: 'New family tree' })
  const session = new TreeSession(fake.transport, { treeId: TREE_ID, renameDebounceMs: 0 })

  assert.equal(session.snapshot().role, null)

  await session.apply({ kind: 'rename', name: 'The Moreaus' })
  await fake.flush()

  assert.deepEqual(writes(fake), ['rename'])
})

test('a viewer reads the whole tree and writes none of it', async () => {
  const fake = fakeTransport({
    nodes: [person('ann'), person('bob'), person('cara')],
    edges: [union('u1', 'ann', 'bob'), parentEdge('pe1', 'ann', 'cara')],
    role: 'viewer',
  })
  const session = await loadedSession(fake)

  assert.equal(session.snapshot().nodes.length, 3, 'a viewer still sees everyone')

  await session.apply({ kind: 'addPerson', at: { x: 0, y: 0 } })
  await session.apply({ kind: 'updatePerson', personId: 'ann', patch: { name: 'Anne' } })
  await session.apply({ kind: 'updatePersonField', personId: 'ann', patch: { name: 'Anne' } })
  await session.apply({ kind: 'removePerson', personId: 'ann' })
  await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'child' })
  await session.apply({ kind: 'addParent', childId: 'cara', parentId: 'bob' })
  await session.apply({ kind: 'removeParent', childId: 'cara', parentId: 'ann' })
  await session.apply({ kind: 'addUnion', a: 'ann', b: 'cara', unionKind: 'marriage' })
  await session.apply({ kind: 'removeUnion', unionId: 'u1' })
  await session.apply({ kind: 'setUnionKind', unionId: 'u1', unionKind: 'formerMarriage' })
  await session.apply({ kind: 'addChildToUnion', unionId: 'u1' })
  await session.apply({ kind: 'addChildToPerson', personId: 'ann' })
  await session.apply({ kind: 'autoLayout' })
  await session.apply({ kind: 'setPositions', positions: { ann: { x: 9, y: 9 } } })
  await session.apply({ kind: 'rename', name: 'Not your tree' })
  await fake.flush()

  assert.deepEqual(writes(fake), [], 'a viewer command reached the transport')
  assert.equal(nameOf(session, 'ann'), 'ANN')
  assert.equal(session.snapshot().treeName, 'Tree')
  assert.equal(session.snapshot().canUndo, false, 'a refused command is not undo history')
})

test('a refused command reports nothing new, because nothing happened', async () => {
  const fake = fakeTransport({ nodes: [person('ann')], role: 'viewer' })
  const session = await loadedSession(fake)

  assert.equal(await session.apply({ kind: 'removePerson', personId: 'ann' }), null)
  assert.equal(session.snapshot().error, null)
})

test('a step nobody may take back any more stays in the history', async () => {
  // undo runs a command like any other, so it is gated like one. What it must
  // not do is pop the step first and then refuse it: the step would be gone
  // with nothing having happened.
  const fake = fakeTransport({ nodes: [person('ann', { name: 'Ann' })], role: 'editor' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'updatePerson', personId: 'ann', patch: { name: 'Anne' } })
  assert.equal(session.snapshot().canUndo, true)

  fake.setRole('viewer')
  await session.load()
  const before = writes(fake).length
  await session.undo()

  assert.equal(writes(fake).length, before, 'the undo was written by someone who may not write')
  assert.equal(session.snapshot().canUndo, true, 'the step was dropped instead of refused')
})

test('a commenter may not rename the tree either', async () => {
  const fake = fakeTransport({ name: 'Tree', role: 'commenter' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'rename', name: 'Renamed' })
  await fake.flush()

  assert.equal(session.snapshot().treeName, 'Tree')
  assert.deepEqual(writes(fake), [])
})

test('an admin writes everything an editor can', async () => {
  const fake = fakeTransport({ nodes: [person('ann')], role: 'admin' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'updatePerson', personId: 'ann', patch: { name: 'Anne' } })

  assert.equal(nameOf(session, 'ann'), 'Anne')
})

test('a role arriving on a later load changes what may be written', async () => {
  // A collaborator's role can be changed under them; the next load is where the
  // session finds out, and it must start refusing from that point.
  const fake = fakeTransport({ nodes: [person('ann')], role: 'editor' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'updatePerson', personId: 'ann', patch: { name: 'Anne' } })
  assert.equal(nameOf(session, 'ann'), 'Anne')

  fake.setRole('viewer')
  await session.load()
  const before = writes(fake).length
  await session.apply({ kind: 'updatePerson', personId: 'ann', patch: { name: 'Annie' } })

  assert.equal(writes(fake).length, before, 'the edit was written after the role was taken away')
  assert.equal(nameOf(session, 'ann'), 'ANN', 'and it is not showing locally either')
})

// ── Undo ──────────────────────────────────────────────────────────

test('undo restores the value an update replaced', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice', notes: 'grandmother' })] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  assert.equal(session.snapshot().canUndo, true)

  await session.undo()

  assert.equal(nameOf(session, 'p1'), 'Alice')
  assert.equal(session.snapshot().nodes[0].notes, 'grandmother')
  assert.equal(session.snapshot().canUndo, false)
})

test('undo restores a removed person and the edges that touched it', async () => {
  const fake = fakeTransport({
    nodes: [person('p1', { name: 'Alice' }), person('p2')],
    edges: [{ id: 'e1', from: 'p2', to: 'p1', kind: 'parent' }],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removePerson', personId: 'p1' })
  assert.equal(session.snapshot().nodes.length, 1)

  await session.undo()

  const restored = session.snapshot().nodes.find((n) => n.name === 'Alice')
  assert.ok(restored, 'person was not restored')
  assert.equal(session.snapshot().edges.some((e) => e.from === 'p2' && e.to === restored!.id), true)
})

test('undo of an auto-layout puts every node back', async () => {
  const fake = fakeTransport({
    nodes: [person('p1', { x: 5, y: 5 }), person('p2', { x: 60, y: 60 })],
    edges: [{ id: 'e1', from: 'p1', to: 'p2', kind: 'parent' }],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'autoLayout' })
  assert.notDeepEqual(posOf(session, 'p1'), { x: 5, y: 5 })

  await session.undo()

  assert.deepEqual(posOf(session, 'p1'), { x: 5, y: 5 })
  assert.deepEqual(posOf(session, 'p2'), { x: 60, y: 60 })
  assert.equal(
    fake.calls.filter((c) => c.method === 'updatePositions').length,
    2,
    'expected one batched call for the layout and one for its undo',
  )
  assert.equal(fake.calls.filter((c) => c.method === 'updatePerson').length, 0)
})

test('auto-layout sends one batched request, not one per node', async () => {
  const fake = fakeTransport({
    nodes: [person('p1', { x: 0, y: 0 }), person('p2', { x: 10, y: 10 }), person('p3', { x: 20, y: 20 })],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'autoLayout' })

  const calls = fake.calls.filter((c) => c.method === 'updatePositions')
  assert.equal(calls.length, 1)
  assert.deepEqual(
    Object.keys(calls[0].args[0] as Record<string, unknown>).sort(),
    ['p1', 'p2', 'p3'],
  )
})

test('undo on an empty history does nothing', async () => {
  const session = await loadedSession(fakeTransport({ nodes: [person('p1')] }))
  assert.equal(await session.undo(), null)
})

// ── Failure handling ──────────────────────────────────────────────

test('a rejected update reverts the optimistic write and reports it', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  fake.failNextCall()
  await session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })

  assert.equal(nameOf(session, 'p1'), 'Alice')
  assert.equal(session.snapshot().error, 'Could not save that change')
})

// ── useSyncExternalStore contract ─────────────────────────────────

test('snapshot keeps the same reference until something changes', async () => {
  const session = await loadedSession(fakeTransport({ nodes: [person('p1')] }))

  assert.equal(session.snapshot(), session.snapshot())

  const before = session.snapshot()
  session.reconcile({ nodes: [person('p1'), person('p2')] })

  assert.notEqual(session.snapshot(), before)
  assert.equal(session.snapshot(), session.snapshot())
})

test('subscribers are notified when state changes and not after unsubscribing', async () => {
  const session = await loadedSession(fakeTransport({ nodes: [person('p1')] }))

  let notifications = 0
  const unsubscribe = session.subscribe(() => notifications++)

  session.reconcile({ nodes: [person('p1'), person('p2')] })
  assert.equal(notifications, 1)

  unsubscribe()
  session.reconcile({ nodes: [person('p1')] })
  assert.equal(notifications, 1)
})

test('a disposed session ignores late transport responses', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Alice' })] })
  const session = await loadedSession(fake)

  fake.pause()
  const editing = session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  session.dispose()

  await fake.flush()
  await editing

  assert.equal(session.snapshot().error, null)
})

// ── A tree that no longer exists ──────────────────────────────────

test('once the tree has gone every write is refused before it reaches the transport', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)
  const before = fake.calls.length

  session.treeGone()
  await session.apply({ kind: 'addPerson', at: { x: 0, y: 0 } })
  await session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  await session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name: 'Alice M' } })
  await session.apply({ kind: 'removePerson', personId: 'p1' })
  await session.apply({ kind: 'rename', name: 'Elsewhere' })
  await fake.flush()

  assert.equal(fake.calls.length, before)
})

test('what was on the canvas stays readable after the tree has gone', async () => {
  const fake = fakeTransport({
    name: 'The family',
    nodes: [person('p1', { name: 'Ann' }), person('p2', { name: 'Bob' })],
    edges: [union('u1', 'p1', 'p2')],
  })
  const session = await loadedSession(fake)

  session.treeGone()

  const snap = session.snapshot()
  assert.equal(snap.gone, true)
  assert.equal(snap.treeName, 'The family')
  assert.deepEqual(snap.nodes.map((n) => n.name), ['Ann', 'Bob'])
  assert.equal(snap.edges.length, 1)
})

test('undo has nothing left to do once the tree has gone', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)
  await session.apply({ kind: 'updatePerson', personId: 'p1', patch: { name: 'Alice M' } })
  await fake.flush()
  assert.equal(session.snapshot().canUndo, true)
  const before = fake.calls.length

  session.treeGone()
  await session.undo()
  await fake.flush()

  assert.equal(session.snapshot().canUndo, false)
  assert.equal(fake.calls.length, before)
})

test('an edit still in its debounce is not sent, and is not taken off the screen', async () => {
  const fake = fakeTransport({ nodes: [person('p1', { name: 'Ann' })] })
  const session = await loadedSession(fake)
  const before = fake.calls.length

  void session.apply({ kind: 'updatePersonField', personId: 'p1', patch: { name: 'Ann Marie' } })
  void session.apply({ kind: 'rename', name: 'Renamed' })
  session.treeGone()
  await fake.flush()

  // The screen may be the last copy of what they were typing, so it stays...
  assert.equal(session.snapshot().nodes[0].name, 'Ann Marie')
  assert.equal(session.snapshot().treeName, 'Renamed')

  // ...and leaving must not flush it into a tree that answers 404.
  session.dispose()
  await fake.flush()
  assert.equal(fake.calls.length, before)
})

test('a load that fails once the tree has gone leaves it gone', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)

  fake.pause()
  fake.failNextCall()
  const loading = session.load()
  session.treeGone()
  await fake.flush()
  await loading

  assert.equal(session.snapshot().gone, true)
})

test('hearing that the tree has gone twice changes nothing the second time', async () => {
  const fake = fakeTransport({ nodes: [person('p1')] })
  const session = await loadedSession(fake)
  session.treeGone()
  const snap = session.snapshot()

  session.treeGone()

  assert.equal(session.snapshot(), snap, 'the same reference, so nothing re-renders')
})

// ── The family this was built for ─────────────────────────────────

/**
 * Ann and Bob, with Bobby and Annie. Ann was previously with Tyler, and Tony is
 * their son. Built the way the editor builds it — every step is one command —
 * and read back through the graph.
 */
test('Ann, Bob, their children, and Ann’s earlier relationship all read back', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { name: 'Ann', x: 200, y: 100 })] })
  const session = await loadedSession(fake)

  // Ann's partner, then their two children
  const bob = await session.apply({ kind: 'addRelative', personId: 'ann', relative: 'partner' })
  await session.apply({ kind: 'updatePerson', personId: bob!, patch: { name: 'Bob' } })
  const annBob = session.graph().unionsOf('ann')[0]

  const bobby = await session.apply({ kind: 'addChildToUnion', unionId: annBob.id })
  const annie = await session.apply({ kind: 'addChildToUnion', unionId: annBob.id })
  await session.apply({ kind: 'updatePerson', personId: bobby!, patch: { name: 'Bobby' } })
  await session.apply({ kind: 'updatePerson', personId: annie!, patch: { name: 'Annie' } })

  // Tyler already exists on the canvas and is linked to Ann afterwards
  const tyler = await session.apply({ kind: 'addPerson', at: { x: 600, y: 100 } })
  await session.apply({ kind: 'updatePerson', personId: tyler!, patch: { name: 'Tyler' } })
  await session.apply({ kind: 'addUnion', a: 'ann', b: tyler!, unionKind: 'formerMarriage' })

  const annTyler = session.graph().unionsOf('ann').find((u) => u.id !== annBob.id)!
  const tony = await session.apply({ kind: 'addChildToUnion', unionId: annTyler.id })
  await session.apply({ kind: 'updatePerson', personId: tony!, patch: { name: 'Tony' } })

  const graph = session.graph()
  const name = (id: string) => graph.person(id)?.name

  // Ann is in two relationships, of different kinds
  assert.deepEqual(
    graph.unionsOf('ann').map((u) => u.kind).sort(),
    ['formerMarriage', 'marriage'],
  )

  // and each child belongs to the right one
  assert.deepEqual(graph.childrenOfUnion(annBob.id).map(name).sort(), ['Annie', 'Bobby'])
  assert.deepEqual(graph.childrenOfUnion(annTyler.id).map(name), ['Tony'])
  assert.equal(graph.unionOfChild(tony!)?.id, annTyler.id)

  // which is what makes these relationships come out right
  assert.equal(describeKinship(graph.relationshipBetween(bobby!, annie!)), 'sibling')
  assert.equal(describeKinship(graph.relationshipBetween(bobby!, tony!)), 'half-sibling')
  assert.equal(describeKinship(graph.relationshipBetween(tony!, bob!)), 'step-parent')
  assert.equal(describeKinship(graph.relationshipBetween(tony!, tyler!)), 'parent')
  assert.deepEqual(graph.mrca(bobby!, tony!)?.ancestors.map(name), ['Ann'])
})

// ── Photos ────────────────────────────────────────────────────────

/** A picture as the crop hands it over. The session never looks inside it. */
const picture = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })

const photoOf = (session: TreeSession, id: string) => session.snapshot().nodes.find((n) => n.id === id)?.photoUrl

/** Uploads and person writes, in order, without the picture itself. */
const photoWrites = (fake: ReturnType<typeof fakeTransport>) =>
  fake.calls
    .filter((c) => c.method === 'uploadPhoto' || c.method === 'updatePerson')
    .map((c) => [c.method, ...c.args.filter((a) => !(a instanceof Blob))])

test('setting a photo uploads the picture once and then writes its address, alone', async () => {
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)
  const chosen = picture()

  assert.equal(await session.setPhotoFromPicture('ann', chosen), true)

  assert.deepEqual(photoWrites(fake), [
    ['uploadPhoto'],
    ['updatePerson', 'ann', { photoUrl: '/trees/t1/photos/ph1' }],
  ])
  assert.equal(fake.calls.find((c) => c.method === 'uploadPhoto')?.args[0], chosen, 'the picture was not what was sent')
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/ph1')
})

test('undo of a first photo leaves no photo, and writes the field alone', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { name: 'Ann' })] })
  const session = await loadedSession(fake)

  await session.setPhotoFromPicture('ann', picture())
  await session.undo()

  assert.equal(photoOf(session, 'ann'), '')
  assert.deepEqual(photoWrites(fake).at(-1), ['updatePerson', 'ann', { photoUrl: '' }])
  assert.equal(session.snapshot().canUndo, false)
})

test('replacing a photo writes the new address, and undo puts the old one back', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { photoUrl: '/trees/t1/photos/old' })] })
  const session = await loadedSession(fake)

  await session.setPhotoFromPicture('ann', picture())
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/ph1')

  await session.undo()
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/old')
  assert.deepEqual(photoWrites(fake).at(-1), ['updatePerson', 'ann', { photoUrl: '/trees/t1/photos/old' }])
})

test('removing a photo writes an empty field at once, not after the typing delay', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { photoUrl: '/trees/t1/photos/old' })] })
  // A typing delay long enough that a debounced write could not have gone yet.
  const session = new TreeSession(fake.transport, { treeId: TREE_ID, fieldDebounceMs: 60_000 })
  await session.load()

  session.removePhoto('ann')

  assert.equal(photoOf(session, 'ann'), '', 'the photo is still showing')
  assert.deepEqual(photoWrites(fake), [['updatePerson', 'ann', { photoUrl: '' }]])
  session.dispose()
})

test('a failed upload writes nothing, says why, and answers that it failed', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { photoUrl: '/trees/t1/photos/old' })] })
  const session = await loadedSession(fake)

  fake.failNextCallTo('uploadPhoto', refusal(400, 'too-small'))
  assert.equal(await session.setPhotoFromPicture('ann', picture()), false)

  assert.deepEqual(photoWrites(fake), [['uploadPhoto']], 'something was written after a failed upload')
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/old')
  assert.equal(session.snapshot().error, refusalSentence('too-small'))
  assert.equal(session.snapshot().canUndo, false)
})

test('a failed write after a good upload leaves the person as they were', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { photoUrl: '/trees/t1/photos/old' })] })
  const session = await loadedSession(fake)

  fake.failNextCallTo('updatePerson', refusal(403))
  assert.equal(await session.setPhotoFromPicture('ann', picture()), false)

  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/old')
  assert.equal(session.snapshot().error, "you can no longer edit this tree, so the photo wasn't saved")
})

test('a viewer is refused before anything is uploaded', async () => {
  const fake = fakeTransport({ nodes: [person('ann')], role: 'viewer' })
  const session = await loadedSession(fake)

  assert.equal(await session.setPhotoFromPicture('ann', picture()), false)
  session.removePhoto('ann')
  await fake.flush()

  assert.deepEqual(writes(fake), [])
  assert.equal(session.snapshot().error, null)
})

test('a person removed while their upload was in flight gets no write', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')] })
  const session = await loadedSession(fake)

  fake.pause()
  const setting = session.setPhotoFromPicture('ann', picture())
  // A collaborator removes Ann before the upload answers.
  session.reconcile({ nodes: [person('bob')] })
  await fake.flush()

  assert.equal(await setting, false)
  assert.deepEqual(photoWrites(fake), [['uploadPhoto']])
  assert.equal(session.snapshot().canUndo, false)
})

test('a marked viewer sets, replaces and undoes their own photo, writing only the photo field', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], role: 'viewer', me: 'ann' })
  const session = await loadedSession(fake)

  assert.equal(await session.setPhotoFromPicture('ann', picture()), true)
  assert.equal(await session.setPhotoFromPicture('ann', picture()), true)
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/ph2')

  await session.undo()
  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/ph1')
  await session.undo()
  assert.equal(photoOf(session, 'ann'), '')

  const patches = fake.calls.filter((c) => c.method === 'updatePerson').map((c) => c.args[1])
  assert.deepEqual(patches, [
    { photoUrl: '/trees/t1/photos/ph1' },
    { photoUrl: '/trees/t1/photos/ph2' },
    { photoUrl: '/trees/t1/photos/ph1' },
    { photoUrl: '' },
  ])
})

test('a marked viewer is refused before uploading for anyone else', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob', { photoUrl: '/trees/t1/photos/his' })], role: 'viewer', me: 'ann' })
  const session = await loadedSession(fake)

  assert.equal(await session.setPhotoFromPicture('bob', picture()), false)
  session.removePhoto('bob')
  await fake.flush()

  assert.deepEqual(writes(fake), [])
  assert.equal(photoOf(session, 'bob'), '/trees/t1/photos/his')
})

// ── "This is me" ──────────────────────────────────────────────────

test('the member’s person and the people others have marked come off the load', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob'), person('cara')], me: 'ann', taken: ['bob'] })
  const session = await loadedSession(fake)

  assert.equal(session.snapshot().myPersonId, 'ann')
  assert.deepEqual(session.snapshot().takenPersonIds, ['bob'])
})

test('a mark is moved, then cleared, and neither is a step undo takes back', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], role: 'viewer', me: 'ann' })
  const session = await loadedSession(fake)

  assert.equal(await session.markSelf('bob'), 'ok')
  assert.equal(session.snapshot().myPersonId, 'bob')

  assert.equal(await session.markSelf(null), 'ok')
  assert.equal(session.snapshot().myPersonId, null)

  assert.deepEqual(
    fake.calls.filter((c) => c.method === 'markSelf').map((c) => c.args[0]),
    ['bob', null],
  )
  assert.equal(session.snapshot().canUndo, false)
})

test('marking yourself gives a viewer the photo on that person and no other', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], role: 'viewer' })
  const session = await loadedSession(fake)

  assert.equal(await session.setPhotoFromPicture('ann', picture()), false, 'a viewer with no mark changed a photo')
  await session.markSelf('ann')

  assert.equal(await session.setPhotoFromPicture('ann', picture()), true)
  assert.equal(await session.setPhotoFromPicture('bob', picture()), false)
})

test('a person someone else has just marked is reported as taken, and nothing changes', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], me: 'ann' })
  const session = await loadedSession(fake)

  fake.failNextCallTo('markSelf', refusal(409))
  assert.equal(await session.markSelf('bob'), 'taken')

  assert.equal(session.snapshot().myPersonId, 'ann')
  assert.equal(session.snapshot().error, 'someone else has just said this is them')
})

test('a mark the server would not make is reported as failed', async () => {
  // A person added moments ago is not in Postgres yet, which the server answers with a 400.
  const fake = fakeTransport({ nodes: [person('ann')] })
  const session = await loadedSession(fake)

  fake.failNextCallTo('markSelf', refusal(400))
  assert.equal(await session.markSelf('ann'), 'failed')

  assert.equal(session.snapshot().myPersonId, null)
  assert.notEqual(session.snapshot().error, null)
})

test('the member’s person is cleared when they remove that person', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], me: 'ann' })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removePerson', personId: 'ann' })
  assert.equal(session.snapshot().myPersonId, null)

  // Undo brings the person back without the mark: it was the member's, and it went.
  await session.undo()
  assert.equal(session.snapshot().myPersonId, null)
})

test('the member’s person is cleared when a collaborator removes that person', async () => {
  const fake = fakeTransport({ nodes: [person('ann'), person('bob')], me: 'ann', taken: ['bob'] })
  const session = await loadedSession(fake)

  session.reconcile({ nodes: [person('bob')] })
  assert.equal(session.snapshot().myPersonId, null)

  session.reconcile({ nodes: [] })
  assert.deepEqual(session.snapshot().takenPersonIds, [], 'a removed person is still reported as marked')
})

test('a person restored by undo keeps their photo', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { name: 'Ann', photoUrl: '/trees/t1/photos/hers' })] })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removePerson', personId: 'ann' })
  await session.undo()

  const restored = session.snapshot().nodes.find((n) => n.name === 'Ann')
  assert.equal(restored?.photoUrl, '/trees/t1/photos/hers')
  assert.equal((fake.calls.find((c) => c.method === 'createPerson')?.args[0] as PersonNode).photoUrl, '/trees/t1/photos/hers')
})

test('a photo field that is not an address in this tree goes out empty, on a re-create and on an update', async () => {
  // Rows written before the server checked the field can hold a link to anywhere,
  // which the server now refuses outright: the person would not come back at all.
  const fake = fakeTransport({
    nodes: [
      person('ann', { name: 'Ann', photoUrl: 'https://example.com/ann.jpg' }),
      person('bob', { photoUrl: '/trees/other/photos/his' }),
    ],
  })
  const session = await loadedSession(fake)

  await session.apply({ kind: 'removePerson', personId: 'ann' })
  await session.undo()
  await session.apply({ kind: 'updatePerson', personId: 'bob', patch: { name: 'Bob', photoUrl: '/trees/other/photos/his' } })
  await session.apply({ kind: 'updatePersonField', personId: 'bob', patch: { photoUrl: 'javascript:alert(1)' } })
  await fake.flush()

  const created = fake.calls.find((c) => c.method === 'createPerson')?.args[0] as Partial<PersonNode>
  assert.equal(created.name, 'Ann')
  assert.equal(created.photoUrl, '')
  assert.deepEqual(
    fake.calls.filter((c) => c.method === 'updatePerson').map((c) => c.args[1]),
    [{ name: 'Bob', photoUrl: '' }, { photoUrl: '' }],
  )
})

test('undo of a removed photo puts it back', async () => {
  const fake = fakeTransport({ nodes: [person('ann', { photoUrl: '/trees/t1/photos/old' })] })
  const session = await loadedSession(fake)

  session.removePhoto('ann')
  await fake.flush()
  await session.undo()

  assert.equal(photoOf(session, 'ann'), '/trees/t1/photos/old')
  assert.deepEqual(photoWrites(fake).at(-1), ['updatePerson', 'ann', { photoUrl: '/trees/t1/photos/old' }])
})
