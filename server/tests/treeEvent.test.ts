/**
 * TreeEvent projection tests.
 *
 * No server, no database, no network: applyToDoc runs against an in-memory
 * Y.Doc and applyToDb against a recording fake.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import type { Prisma } from '../src/generated/prisma/client.js'
import { applyToDb, applyToDoc, parseStoredEvent, type TreeEvent } from '../src/services/treeEvent.js'
import type { PersonNode, RelationEdge } from '../src/ws/types.js'

const ALICE: PersonNode = {
  id: 'p1',
  name: 'Alice',
  nicknames: ['Ali'],
  birth: '1950',
  death: '',
  notes: 'grandmother',
  photoUrl: 'https://example.test/a.jpg',
  sex: 'female',
  x: 100,
  y: 200,
}

const UNION_EDGE: RelationEdge = { id: 'e1', from: 'p1', to: 'p2', kind: 'union', unionKind: 'marriage' }

function docWith(...events: TreeEvent[]) {
  const doc = new Y.Doc()
  for (const event of events) applyToDoc(doc, event)
  return doc
}

const personsIn = (doc: Y.Doc) => doc.getMap<PersonNode>('persons')
const edgesIn = (doc: Y.Doc) => doc.getMap<RelationEdge>('edges')

// ── applyToDoc ────────────────────────────────────────────────────

test('PERSON_CREATE puts the person in the doc', () => {
  const doc = docWith({ kind: 'PERSON_CREATE', person: ALICE })
  assert.deepEqual(personsIn(doc).get('p1'), ALICE)
})

test('PERSON_UPDATE merges the patch and leaves untouched fields alone', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_UPDATE', personId: 'p1', patch: { x: 350, y: 75 } },
  )

  assert.deepEqual(personsIn(doc).get('p1'), { ...ALICE, x: 350, y: 75 })
})

test('PERSON_UPDATE of one field does not blank the rest', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_UPDATE', personId: 'p1', patch: { name: 'Alice Moreau' } },
  )

  const person = personsIn(doc).get('p1')!
  assert.equal(person.name, 'Alice Moreau')
  assert.equal(person.notes, 'grandmother')
  assert.equal(person.birth, '1950')
  assert.equal(person.x, 100)
})

test('PERSON_UPDATE of nicknames does not blank the rest', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_UPDATE', personId: 'p1', patch: { nicknames: ['Ali', 'Lissy'] } },
  )

  const person = personsIn(doc).get('p1')!
  assert.deepEqual(person.nicknames, ['Ali', 'Lissy'])
  assert.equal(person.name, 'Alice')
  assert.equal(person.notes, 'grandmother')
})

test('PERSON_UPDATE for a person the doc has never seen is dropped', () => {
  const doc = docWith({ kind: 'PERSON_UPDATE', personId: 'ghost', patch: { name: 'Nobody' } })
  assert.equal(personsIn(doc).has('ghost'), false)
})

test('PERSON_DELETE removes the person', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_DELETE', personId: 'p1' },
  )
  assert.equal(personsIn(doc).has('p1'), false)
})

test('EDGE_CREATE and EDGE_DELETE move the edge in and out', () => {
  const doc = docWith({ kind: 'EDGE_CREATE', edge: UNION_EDGE })
  assert.deepEqual(edgesIn(doc).get('e1'), UNION_EDGE)

  applyToDoc(doc, { kind: 'EDGE_DELETE', edgeId: 'e1' })
  assert.equal(edgesIn(doc).has('e1'), false)
})

test('EDGE_UPDATE changes what a union is without touching its endpoints', () => {
  const doc = docWith(
    { kind: 'EDGE_CREATE', edge: UNION_EDGE },
    { kind: 'EDGE_UPDATE', edgeId: 'e1', patch: { unionKind: 'formerMarriage', until: '1981' } },
  )

  assert.deepEqual(edgesIn(doc).get('e1'), {
    ...UNION_EDGE,
    unionKind: 'formerMarriage',
    until: '1981',
  })
})

test('EDGE_UPDATE for an edge the doc has never seen is dropped', () => {
  const doc = docWith({ kind: 'EDGE_UPDATE', edgeId: 'ghost', patch: { unionKind: 'formerMarriage' } })

  assert.equal(edgesIn(doc).has('ghost'), false)
})

test('TREE_RENAME writes the name into meta', () => {
  const doc = docWith({ kind: 'TREE_RENAME', name: 'The Moreau Family' })
  assert.equal(doc.getMap<string>('meta').get('name'), 'The Moreau Family')
})

test('PERSON_POSITIONS_UPDATE merges every position in one transaction', () => {
  const bob: PersonNode = { ...ALICE, id: 'p2', name: 'Bob' }
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_CREATE', person: bob },
    { kind: 'PERSON_POSITIONS_UPDATE', positions: { p1: { x: 1, y: 2 }, p2: { x: 3, y: 4 } } },
  )

  assert.deepEqual(personsIn(doc).get('p1'), { ...ALICE, x: 1, y: 2 })
  assert.deepEqual(personsIn(doc).get('p2'), { ...bob, x: 3, y: 4 })
})

test('PERSON_POSITIONS_UPDATE drops entries for a person the doc has never seen', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_POSITIONS_UPDATE', positions: { p1: { x: 1, y: 2 }, ghost: { x: 9, y: 9 } } },
  )

  assert.deepEqual(personsIn(doc).get('p1'), { ...ALICE, x: 1, y: 2 })
  assert.equal(personsIn(doc).has('ghost'), false)
})

test('PERSON_POSITIONS_UPDATE does not blank the fields it does not carry', () => {
  const doc = docWith(
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_POSITIONS_UPDATE', positions: { p1: { x: 1, y: 2 } } },
  )

  const person = personsIn(doc).get('p1')!
  assert.equal(person.name, 'Alice')
  assert.equal(person.notes, 'grandmother')
})

test('a doc that replays the same events converges on the same state', () => {
  const events: TreeEvent[] = [
    { kind: 'PERSON_CREATE', person: ALICE },
    { kind: 'PERSON_UPDATE', personId: 'p1', patch: { x: 12 } },
    { kind: 'EDGE_CREATE', edge: UNION_EDGE },
  ]

  assert.deepEqual(
    personsIn(docWith(...events)).toJSON(),
    personsIn(docWith(...events)).toJSON(),
  )
})

// ── applyToDb ─────────────────────────────────────────────────────

interface RecordedWrite {
  table: string
  op: string
  args: Record<string, unknown>
}

/** Rows the fake's reads answer with, by table. Unset answers as if nothing is there. */
interface CannedRows {
  person?: Record<string, unknown> | null
  relationEdge?: Record<string, unknown>[]
}

/**
 * Writes are recorded; reads (find*) are recorded apart and answered from `rows`:
 * findFirst with the table's one row, findMany with its list.
 */
function recordingTx(rows: CannedRows = {}) {
  const writes: RecordedWrite[] = []
  const reads: RecordedWrite[] = []
  const canned = (name: string, op: string): unknown => {
    const value = rows[name as keyof CannedRows]
    if (op === 'findMany') return Array.isArray(value) ? value : value ? [value] : []
    return (Array.isArray(value) ? value[0] : value) ?? null
  }
  const table = (name: string) =>
    new Proxy(
      {},
      {
        get:
          (_target, op: string) =>
          (args: Record<string, unknown>) => {
            if (op.startsWith('find')) {
              reads.push({ table: name, op, args })
              return Promise.resolve(canned(name, op))
            }
            writes.push({ table: name, op, args })
            return Promise.resolve({})
          },
      },
    )

  const tx = {
    person: table('person'),
    relationEdge: table('relationEdge'),
    familyTree: table('familyTree'),
  }

  return { tx: tx as unknown as Prisma.TransactionClient, writes, reads }
}

async function writeFor(event: TreeEvent, rows: CannedRows = {}): Promise<RecordedWrite> {
  const { tx, writes } = recordingTx(rows)
  await applyToDb(tx, 'tree-1', event)
  assert.equal(writes.length, 1, 'expected exactly one write')
  return writes[0]
}

test('PERSON_CREATE upserts the person scoped to the tree', async () => {
  const write = await writeFor({ kind: 'PERSON_CREATE', person: ALICE })

  assert.equal(write.table, 'person')
  assert.equal(write.op, 'upsert')
  assert.deepEqual(write.args.create, { ...ALICE, treeId: 'tree-1' })
})

test('PERSON_UPDATE writes only the patched fields', async () => {
  const write = await writeFor({ kind: 'PERSON_UPDATE', personId: 'p1', patch: { name: 'Alice M' } })

  assert.equal(write.op, 'updateMany')
  assert.deepEqual(write.args.where, { id: 'p1', treeId: 'tree-1' })
  assert.deepEqual(write.args.data, { name: 'Alice M' })
})

const PERSON_ROW = { id: 'p1', treeId: 'tree-1', name: 'Alice', photoUrl: '/trees/tree-1/photos/ph1' }
const EDGE_OUT = { id: 'e1', treeId: 'tree-1', fromId: 'p1', toId: 'p2', kind: 'UNION' }
const EDGE_IN = { id: 'e2', treeId: 'tree-1', fromId: 'p0', toId: 'p1', kind: 'PARENT' }

test('PERSON_DELETE and EDGE_DELETE scope the delete to the tree', async () => {
  const person = await writeFor({ kind: 'PERSON_DELETE', personId: 'p1' }, { person: PERSON_ROW })
  assert.equal(person.op, 'deleteMany')
  assert.deepEqual(person.args.where, { id: 'p1', treeId: 'tree-1' })

  const edge = await writeFor({ kind: 'EDGE_DELETE', edgeId: 'e1' }, { relationEdge: [EDGE_OUT] })
  assert.equal(edge.table, 'relationEdge')
  assert.deepEqual(edge.args.where, { id: 'e1', treeId: 'tree-1' })
})

test('PERSON_DELETE resolves to the person and the edges at both ends that go with them', async () => {
  const { tx, reads } = recordingTx({ person: PERSON_ROW, relationEdge: [EDGE_OUT, EDGE_IN] })
  const deleted = await applyToDb(tx, 'tree-1', { kind: 'PERSON_DELETE', personId: 'p1' })

  assert.deepEqual(deleted, { person: PERSON_ROW, edges: [EDGE_OUT, EDGE_IN] })
  assert.deepEqual(reads[0].args.where, { id: 'p1', treeId: 'tree-1' })
  assert.deepEqual(reads[1].args.where, { treeId: 'tree-1', OR: [{ fromId: 'p1' }, { toId: 'p1' }] })
})

test('EDGE_DELETE resolves to the edge it removes', async () => {
  const { tx } = recordingTx({ relationEdge: [EDGE_OUT] })
  const deleted = await applyToDb(tx, 'tree-1', { kind: 'EDGE_DELETE', edgeId: 'e1' })

  assert.deepEqual(deleted, { edges: [EDGE_OUT] })
})

test('a delete that finds nothing writes nothing and resolves to null', async () => {
  for (const event of [
    { kind: 'PERSON_DELETE', personId: 'gone' },
    { kind: 'EDGE_DELETE', edgeId: 'gone' },
  ] as const) {
    const { tx, writes } = recordingTx()
    assert.equal(await applyToDb(tx, 'tree-1', event), null)
    assert.equal(writes.length, 0)
  }
})

test('every kind other than a delete resolves to null', async () => {
  const { tx } = recordingTx()
  assert.equal(await applyToDb(tx, 'tree-1', { kind: 'PERSON_CREATE', person: ALICE }), null)
  assert.equal(await applyToDb(tx, 'tree-1', { kind: 'TREE_RENAME', name: 'Moreau' }), null)
})

test('EDGE_CREATE maps the doc spelling onto the Prisma enum', async () => {
  const union = await writeFor({ kind: 'EDGE_CREATE', edge: UNION_EDGE })
  assert.deepEqual(union.args.create, {
    id: 'e1',
    treeId: 'tree-1',
    fromId: 'p1',
    toId: 'p2',
    kind: 'UNION',
    unionKind: 'marriage',
    since: null,
    until: null,
  })

  const parent = await writeFor({
    kind: 'EDGE_CREATE',
    edge: { id: 'e2', from: 'p1', to: 'p3', kind: 'parent' },
  })
  assert.equal((parent.args.create as { kind: string }).kind, 'PARENT')
})

test('EDGE_UPDATE writes only the patched fields, scoped to the tree', async () => {
  const write = await writeFor({
    kind: 'EDGE_UPDATE',
    edgeId: 'e1',
    patch: { unionKind: 'formerMarriage' },
  })

  assert.equal(write.table, 'relationEdge')
  assert.equal(write.op, 'updateMany')
  assert.deepEqual(write.args.where, { id: 'e1', treeId: 'tree-1' })
  assert.deepEqual(write.args.data, { unionKind: 'formerMarriage' })
})

test('TREE_RENAME updates the tree row', async () => {
  const write = await writeFor({ kind: 'TREE_RENAME', name: 'Moreau' })

  assert.equal(write.table, 'familyTree')
  assert.equal(write.op, 'update')
  assert.deepEqual(write.args.data, { name: 'Moreau' })
})

test('PERSON_POSITIONS_UPDATE writes one updateMany per person, all scoped to the tree', async () => {
  const { tx, writes } = recordingTx()
  await applyToDb(tx, 'tree-1', {
    kind: 'PERSON_POSITIONS_UPDATE',
    positions: { p1: { x: 1, y: 2 }, p2: { x: 3, y: 4 } },
  })

  assert.equal(writes.length, 2)
  assert.ok(writes.every((w) => w.table === 'person' && w.op === 'updateMany'))
  assert.deepEqual(writes[0].args, { where: { id: 'p1', treeId: 'tree-1' }, data: { x: 1, y: 2 } })
  assert.deepEqual(writes[1].args, { where: { id: 'p2', treeId: 'tree-1' }, data: { x: 3, y: 4 } })
})

// ── parseStoredEvent ──────────────────────────────────────────────

test('legacy flat PERSON_CREATE rows still materialize', () => {
  const { id, ...fields } = ALICE
  const stored = { kind: 'PERSON_CREATE', personId: id, ...fields }

  assert.deepEqual(parseStoredEvent(stored), { kind: 'PERSON_CREATE', person: ALICE })
})

test('a legacy flat row from before nicknames were recorded materializes with none', () => {
  const { id, nicknames: _nicknames, ...fields } = ALICE
  const stored = { kind: 'PERSON_CREATE', personId: id, ...fields }

  assert.deepEqual(parseStoredEvent(stored), { kind: 'PERSON_CREATE', person: { ...ALICE, nicknames: [] } })
})

test('a legacy flat row from before sex was recorded materializes as unrecorded', () => {
  const { id, sex: _sex, ...fields } = ALICE
  const stored = { kind: 'PERSON_CREATE', personId: id, ...fields }

  assert.deepEqual(parseStoredEvent(stored), { kind: 'PERSON_CREATE', person: { ...ALICE, sex: '' } })
})

test('legacy flat EDGE_CREATE rows still materialize as a marriage', () => {
  const stored = { kind: 'EDGE_CREATE', edgeId: 'e1', fromId: 'p1', toId: 'p2', edgeKind: 'SPOUSE' }

  assert.deepEqual(parseStoredEvent(stored), { kind: 'EDGE_CREATE', edge: UNION_EDGE })
})

test('a queued row that spells a union "spouse" materializes as a union', () => {
  const stored = { kind: 'EDGE_CREATE', edge: { id: 'e1', from: 'p1', to: 'p2', kind: 'spouse' } }

  assert.deepEqual(parseStoredEvent(stored), { kind: 'EDGE_CREATE', edge: UNION_EDGE })
})

test('a queued parent edge is left exactly as it was', () => {
  const stored: TreeEvent = { kind: 'EDGE_CREATE', edge: { id: 'e2', from: 'p1', to: 'p3', kind: 'parent' } }

  assert.deepEqual(parseStoredEvent(stored), stored)
})

test('current-shape rows pass through untouched', () => {
  const event: TreeEvent = { kind: 'PERSON_CREATE', person: ALICE }
  assert.deepEqual(parseStoredEvent(event), event)

  const patch: TreeEvent = { kind: 'PERSON_UPDATE', personId: 'p1', patch: { x: 1 } }
  assert.deepEqual(parseStoredEvent(patch), patch)
})
