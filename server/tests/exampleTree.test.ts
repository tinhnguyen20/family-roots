import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { EXAMPLE_TREE } from '../prisma/exampleTree.js'

const { persons, edges } = EXAMPLE_TREE
const ids = new Set(persons.map((p) => p.id))

describe('example tree fixture', () => {
  it('has unique ids and edges that point at people in the tree', () => {
    assert.equal(ids.size, persons.length)
    assert.equal(new Set(edges.map((e) => e.id)).size, edges.length)
    for (const e of edges) {
      assert.equal(ids.has(e.fromId), true)
      assert.equal(ids.has(e.toId), true)
    }
  })
  it('has no duplicate (from, to, kind) edge', () => {
    assert.equal(new Set(edges.map((e) => `${e.fromId}>${e.toId}>${e.kind}`)).size, edges.length)
  })
  it('gives every child exactly two parents, or none', () => {
    const count = new Map<string, number>()
    for (const e of edges) if (e.kind === 'PARENT') count.set(e.toId, (count.get(e.toId) ?? 0) + 1)
    for (const n of count.values()) assert.equal(n, 2)
  })
  it('keeps nodes from overlapping', () => {
    for (const a of persons) for (const b of persons) {
      if (a.id < b.id && a.y === b.y) assert.ok(Math.abs(a.x - b.x) >= 150)
    }
  })
  it('stands every generation on one of the editor’s guide lines', () => {
    assert.deepEqual([...new Set(persons.map((p) => p.y))].sort((a, b) => a - b), [0, 169, 338])
  })
})
