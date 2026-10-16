/**
 * Edge-building tests.
 *
 * toFlowEdges turns the Tree's relationships into what React Flow draws. The thing
 * worth pinning is the collapse: two parents of one child used to produce two
 * orthogonal edges with near-identical vertical runs, laid over each other. Now they
 * produce one line, dropping from the marker between the parents.
 *
 * Usage: npm test
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getSmoothStepPath, Position } from '@xyflow/react'
import { junctionsOf } from './anchors'
import type { Junction } from './anchors'
import { FamilyGraph } from './familyGraph'
import { CORNER_RADIUS, toFlowEdges, withEdgeHighlight } from './flowEdges'
import { toFlowNode, toJunctionNodes } from './flowNodes'
import { autoLayout } from './layout'
import { UNION_KINDS } from './relations'
import { JUNCTION_SIZE, NODE_H, NODE_W, type PersonNode, type RelationEdge } from './types'

let ids = 0
const parent = (from: string, to: string): RelationEdge => ({ id: `e${++ids}`, from, to, kind: 'parent' })
const union = (
  from: string,
  to: string,
  unionKind: 'marriage' | 'formerMarriage' = 'marriage',
): RelationEdge => ({ id: `u-${from}-${to}`, from, to, kind: 'union', unionKind })

function junction(members: [string, string], children: string[] = [], unionKind?: 'marriage' | 'formerMarriage'): Junction {
  return { id: `j:${members.join('+')}`, members, children, ...(unionKind ? { unionKind } : {}) }
}

const between = (edges: ReturnType<typeof toFlowEdges>, source: string, target: string) =>
  edges.filter((e) => e.source === source && e.target === target)

/** Only a smoothstep edge rounds its corners; anything else has no radius to read. */
const cornerOf = (edge: ReturnType<typeof toFlowEdges>[number]) =>
  edge.type === 'smoothstep' ? edge.pathOptions?.borderRadius : undefined

test('two parents of one child collapse into a single line from the marker', () => {
  const j = junction(['ann', 'bob'], ['cara'], 'marriage')

  const edges = toFlowEdges([union('ann', 'bob'), parent('ann', 'cara'), parent('bob', 'cara')], [j])

  assert.equal(between(edges, 'ann', 'cara').length, 0, 'the parent should no longer draw its own line')
  assert.equal(between(edges, 'bob', 'cara').length, 0)

  const [drop, ...extra] = between(edges, j.id, 'cara')
  assert.equal(extra.length, 0, 'one child is one line, however many parents it has')
  assert.equal(drop.sourceHandle, 'bottom')
  assert.equal(drop.targetHandle, 'top')
  assert.equal(drop.type, 'smoothstep')
  assert.equal(cornerOf(drop), CORNER_RADIUS)
})

test('every child of a couple gets its own line off the same marker', () => {
  const j = junction(['ann', 'bob'], ['cara', 'dee'], 'marriage')

  const edges = toFlowEdges(
    [parent('ann', 'cara'), parent('bob', 'cara'), parent('ann', 'dee'), parent('bob', 'dee')],
    [j],
  )

  assert.deepEqual(
    edges.filter((e) => e.source === j.id).map((e) => e.target).sort(),
    ['cara', 'dee'],
  )
})

test('a child with one recorded parent keeps its line straight from the parent', () => {
  const edges = toFlowEdges([parent('ann', 'dan')], [])

  const [direct] = between(edges, 'ann', 'dan')
  assert.equal(direct.sourceHandle, 'bottom')
  assert.equal(direct.targetHandle, 'top')
  assert.equal(direct.type, 'smoothstep')
  assert.equal(cornerOf(direct), CORNER_RADIUS)
})

test('a parent outside the marker’s pair keeps its own line', () => {
  // Three recorded parents: the marker sits between two of them, and the third still
  // has to reach the child somehow.
  const j = junction(['ann', 'bob'], ['cara'])

  const edges = toFlowEdges([parent('ann', 'cara'), parent('bob', 'cara'), parent('carl', 'cara')], [j])

  assert.equal(between(edges, 'carl', 'cara').length, 1)
  assert.equal(between(edges, 'ann', 'cara').length, 0)
})

test('a line that turns a corner turns it round, like every box on the canvas', () => {
  // The boxes all carry a deliberately wobbly radius; square corners on the wiring
  // between them made the canvas read as two different drawings.
  const edges = toFlowEdges([parent('ann', 'dan'), parent('ann', 'cara'), parent('bob', 'cara')], [
    junction(['ann', 'bob'], ['cara'], 'marriage'),
  ])

  for (const edge of edges) {
    assert.equal(edge.type, 'smoothstep', `${edge.id} should round its corners`)
    assert.equal(cornerOf(edge), CORNER_RADIUS)
  }
})

test('a couple’s line runs through the marker, in two halves', () => {
  const j = junction(['ann', 'bob'], [], 'marriage')

  const edges = toFlowEdges([union('ann', 'bob')], [j])

  const [left] = between(edges, 'ann', j.id)
  const [right] = between(edges, j.id, 'bob')
  assert.equal(left.sourceHandle, 'right')
  assert.equal(left.targetHandle, 'left')
  assert.equal(right.sourceHandle, 'right')
  assert.equal(right.targetHandle, 'left')
  assert.equal(left.type, 'straight')
  assert.equal(right.type, 'straight')
})

test('both halves of a previously married couple stay dashed', () => {
  const j = junction(['ann', 'tyler'], [], 'formerMarriage')

  const edges = toFlowEdges([union('ann', 'tyler', 'formerMarriage')], [j])

  for (const half of edges) {
    assert.equal(half.style?.strokeDasharray, UNION_KINDS.formerMarriage.dash)
  }
})

test('the canvas carries no text on its lines — the marker says what the couple is', () => {
  const j = junction(['ann', 'bob'], ['cara'], 'marriage')

  const edges = toFlowEdges([union('ann', 'bob'), parent('ann', 'cara'), parent('bob', 'cara')], [j])

  for (const edge of edges) assert.equal(edge.label, undefined)
})

test('a couple with no marker still draws as one line', () => {
  // Nothing to route through when a member is missing from the snapshot; the couple
  // must not vanish along with the marker.
  const [only, ...rest] = toFlowEdges([union('ann', 'bob')], [])

  assert.equal(rest.length, 0)
  assert.equal(only.source, 'ann')
  assert.equal(only.target, 'bob')
  assert.equal(only.type, 'straight')
})

test('a marker is found however the couple’s edge happens to point', () => {
  // from/to on a union are unordered; the marker's members are id-sorted.
  const edges = toFlowEdges([union('bob', 'ann')], [junction(['ann', 'bob'], [], 'marriage')])

  assert.equal(edges.length, 2, 'the pair should still be matched to its marker')
})

test('every edge has its own id, and a relationship is still recognisable in it', () => {
  const j = junction(['ann', 'bob'], ['cara'], 'marriage')
  const couple = union('ann', 'bob')

  const edges = toFlowEdges([couple, parent('ann', 'cara'), parent('bob', 'cara')], [j])
  const seen = edges.map((e) => e.id)

  assert.equal(new Set(seen).size, seen.length, 'React Flow keeps a node’s identity by id')
  assert.ok(seen.every((id) => id.length > 0))
  assert.equal(seen.filter((id) => id.startsWith(couple.id)).length, 2)
})

test('a couple is drawn left to right across the marker, whichever way the edge points', () => {
  // The union names Bob first, but Ann is the one standing on the left. Wiring
  // the line to whoever the edge calls `from` would run it backwards through
  // both boxes and behind the marker between them.
  const j = junction(['ann', 'bob'], [], 'marriage')

  const edges = toFlowEdges([union('bob', 'ann')], [j], [
    { id: 'ann', x: 0 },
    { id: 'bob', x: 200 },
  ])

  assert.equal(between(edges, 'bob', j.id).length, 0, 'the right-hand partner should not start the line')
  const [left] = between(edges, 'ann', j.id)
  const [right] = between(edges, j.id, 'bob')
  assert.equal(left.sourceHandle, 'right')
  assert.equal(right.targetHandle, 'left')
})

/**
 * A person with more than one marriage cannot draw every marriage line on the
 * row without them running end to end through the same people — see ./anchors'
 * isLoweredUnion — so every marriage of a remarried person routes as an elbow
 * below the row, whether or not the other partner happens to be adjacent. Making
 * that step land clean rather than folding back on itself is ./flowNodes'
 * LOWERED_OFFSET's job, not this function's — this only checks the routing.
 */
test('a remarried person’s marriages route below the row, not along it', () => {
  const currentUnion = junction(['ann', 'bob'], [], 'marriage')
  const formerUnion = junction(['ann', 'tyler'], [], 'formerMarriage')

  const edges = toFlowEdges(
    [union('ann', 'bob'), union('ann', 'tyler', 'formerMarriage')],
    [currentUnion, formerUnion],
  )

  for (const j of [currentUnion, formerUnion]) {
    const other = j.members.find((m) => m !== 'ann')!
    const [out] = between(edges, 'ann', j.id)
    const [into] = between(edges, j.id, other)
    assert.equal(out.sourceHandle, 'bottom', `${j.id} should leave ann from the bottom`)
    assert.equal(out.targetHandle, 'top')
    assert.equal(out.type, 'smoothstep')
    assert.equal(cornerOf(out), CORNER_RADIUS)
    assert.equal(into.sourceHandle, 'top')
    assert.equal(into.targetHandle, 'bottom')
    assert.equal(into.type, 'smoothstep')
    assert.equal(cornerOf(into), CORNER_RADIUS)
  }
})

/**
 * The bug report this whole mechanism exists for: a remarried person's marriage
 * lines, run through React Flow's own `getSmoothStepPath`, must land as a single
 * clean bend rather than the "hump" that function produces whenever the two
 * handles it connects are less than 40px apart vertically (its own default corner
 * offset, doubled — one 20px run to leave the source, one to arrive at the
 * target). Handle-name and corner-radius assertions elsewhere would stay green
 * even if `LOWERED_OFFSET` regressed back below that floor; this is the test that
 * would not.
 */
function personBox(id: string, x: number, y: number): PersonNode {
  return { id, name: id, nicknames: [], birth: '', death: '', notes: '', photoUrl: '', sex: '', x, y }
}

/** Whether a step path's points move only one way: no overshoot, no hump. */
function isMonotonic(path: string): boolean {
  const ys = [...path.matchAll(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g)].map((m) => Number(m[2]))
  const nonDecreasing = ys.every((y, i) => i === 0 || y >= ys[i - 1] - 0.01)
  const nonIncreasing = ys.every((y, i) => i === 0 || y <= ys[i - 1] + 0.01)
  return nonDecreasing || nonIncreasing
}

const HANDLE_AT: Record<string, (n: { x: number; y: number; w: number; h: number }) => { x: number; y: number }> = {
  bottom: (n) => ({ x: n.x + n.w / 2, y: n.y + n.h }),
  top: (n) => ({ x: n.x + n.w / 2, y: n.y }),
}
const HANDLE_POSITION = { bottom: Position.Bottom, top: Position.Top }

test('a remarried person’s marriage lines never fold back on themselves', () => {
  const people = [personBox('ada', 0, 0), personBox('bao', 200, 0), personBox('minh', 400, 0)]
  const edges: RelationEdge[] = [
    { id: 'u1', from: 'ada', to: 'bao', kind: 'union', unionKind: 'marriage' },
    { id: 'u2', from: 'bao', to: 'minh', kind: 'union', unionKind: 'formerMarriage' },
  ]

  const graph = new FamilyGraph(people, edges)
  const at = autoLayout(graph)
  const placed = people.map((p) => ({ ...p, ...at[p.id] }))

  const junctions = junctionsOf(new FamilyGraph(placed, edges))
  const flowPeople = placed.map((p) =>
    toFlowNode(
      p,
      { selectedId: null, canEdit: true, offerParent: true, choice: null, highlighted: null },
      { onChip: () => {}, onChoice: () => {}, onRemove: () => {} },
    ),
  )
  const junctionNodes = toJunctionNodes(flowPeople, junctions)
  type Box = { x: number; y: number; w: number; h: number }
  const boxOf = new Map<string, Box>([
    ...flowPeople.map((n): [string, Box] => [n.id, { x: n.position.x, y: n.position.y, w: NODE_W, h: NODE_H }]),
    ...junctionNodes.map((n): [string, Box] => [n.id, { x: n.position.x, y: n.position.y, w: JUNCTION_SIZE, h: JUNCTION_SIZE }]),
  ])

  const flowEdges = toFlowEdges(edges, junctions, placed)
  const marriageLegs = flowEdges.filter((e) => e.type === 'smoothstep' && e.id.startsWith('u'))
  assert.ok(marriageLegs.length > 0, 'the fixture should produce lowered marriage lines to check')

  for (const edge of marriageLegs) {
    const source = boxOf.get(edge.source)!
    const target = boxOf.get(edge.target)!
    const sourceHandle = HANDLE_AT[edge.sourceHandle as string](source)
    const targetHandle = HANDLE_AT[edge.targetHandle as string](target)

    const [path] = getSmoothStepPath({
      sourceX: sourceHandle.x,
      sourceY: sourceHandle.y,
      sourcePosition: HANDLE_POSITION[edge.sourceHandle as 'bottom' | 'top'],
      targetX: targetHandle.x,
      targetY: targetHandle.y,
      targetPosition: HANDLE_POSITION[edge.targetHandle as 'bottom' | 'top'],
      borderRadius: CORNER_RADIUS,
    })

    assert.ok(isMonotonic(path), `${edge.id} folds back on itself: ${path}`)
  }
})

test('a lowered former-marriage line still reads as dashed', () => {
  const currentUnion = junction(['ann', 'bob'], [], 'marriage')
  const formerUnion = junction(['ann', 'tyler'], [], 'formerMarriage')

  const edges = toFlowEdges(
    [union('ann', 'bob'), union('ann', 'tyler', 'formerMarriage')],
    [currentUnion, formerUnion],
  )

  const half = edges.find((e) => e.id.startsWith(`u-ann-tyler`))!
  assert.equal(half.style?.strokeDasharray, UNION_KINDS.formerMarriage.dash)
})

test('a couple who only ever married each other still draws straight', () => {
  const j = junction(['ann', 'bob'], [], 'marriage')

  const edges = toFlowEdges([union('ann', 'bob')], [j])

  const [out] = between(edges, 'ann', j.id)
  const [into] = between(edges, j.id, 'bob')
  assert.equal(out.type, 'straight')
  assert.equal(into.type, 'straight')
})


test('a partner dragged past their partner swaps which side the line leaves from', () => {
  const j = junction(['ann', 'bob'], [], 'marriage')
  const drawn = (annX: number, bobX: number) =>
    toFlowEdges([union('ann', 'bob')], [j], [{ id: 'ann', x: annX }, { id: 'bob', x: bobX }])

  assert.equal(between(drawn(0, 200), 'ann', j.id).length, 1)
  assert.equal(between(drawn(200, 0), 'bob', j.id).length, 1, 'Bob is on the left now')
})

test('a couple with no marker is still drawn left to right', () => {
  const edges = toFlowEdges([union('bob', 'ann')], [], [
    { id: 'ann', x: 0 },
    { id: 'bob', x: 200 },
  ])

  assert.equal(edges.length, 1)
  assert.equal(edges[0].source, 'ann')
  assert.equal(edges[0].target, 'bob')
})

// ── Dimming, while a highlight is up ──────────────────────────────

const classOf = (edges: ReturnType<typeof withEdgeHighlight>, source: string, target: string) =>
  edges.find((e) => e.source === source && e.target === target)?.className

test('with no highlight no edge is dimmed', () => {
  const edges = withEdgeHighlight(toFlowEdges([parent('ann', 'cara')], []), [], null)

  assert.equal(classOf(edges, 'ann', 'cara'), undefined)
})

test('an edge is dimmed unless both of its ends are lit', () => {
  const built = toFlowEdges([parent('ann', 'cara'), parent('ann', 'dan')], [])

  const edges = withEdgeHighlight(built, [], new Set(['ann', 'cara']))

  assert.equal(classOf(edges, 'ann', 'cara'), undefined)
  assert.equal(classOf(edges, 'ann', 'dan'), 'ft-edge--dimmed')
})

test('a marker end is read through the couple it sits between', () => {
  const j = junction(['ann', 'bob'], ['cara'], 'marriage')
  const built = toFlowEdges([union('ann', 'bob'), parent('ann', 'cara'), parent('bob', 'cara')], [j])

  // Cara and both her parents are lit, so her line off the marker stays.
  const whole = withEdgeHighlight(built, [j], new Set(['ann', 'bob', 'cara']))
  assert.equal(classOf(whole, j.id, 'cara'), undefined)
  assert.equal(classOf(whole, 'ann', j.id), undefined)

  // Only Ann is lit: the marker is half a couple, so every line through it dims.
  const half = withEdgeHighlight(built, [j], new Set(['ann', 'cara']))
  assert.equal(classOf(half, j.id, 'cara'), 'ft-edge--dimmed')
  assert.equal(classOf(half, 'ann', j.id), 'ft-edge--dimmed')
})

test('dimming keeps everything else about an edge', () => {
  const built = toFlowEdges([parent('ann', 'cara')], [])

  const [edge] = withEdgeHighlight(built, [], new Set(['ann']))

  assert.equal(edge.id, built[0].id)
  assert.equal(edge.type, 'smoothstep')
  assert.equal(cornerOf(edge), CORNER_RADIUS)
  assert.deepEqual(edge.style, built[0].style)
})
