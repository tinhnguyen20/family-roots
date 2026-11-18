import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Junction } from './anchors'
import {
  LOWERED_OFFSET,
  repositionJunctions,
  syncFlowNodes,
  toFlowNode,
  toJunctionNodes,
  type FlowNode,
  type NodeHandlers,
  type NodeView,
} from './flowNodes'
import { JUNCTION_SIZE, NODE_H, NODE_W, type PersonNode, type RelationEdge } from './types'
import { junctionsOf } from './anchors'
import { FamilyGraph } from './familyGraph'
import { autoLayout } from './layout'

const handlers: NodeHandlers = { onChip: () => {}, onChoice: () => {}, onRemove: () => {} }

/** Who is selected, whether this person may change anything, and who is lit. */
const view = (selectedId: string | null, canEdit = true, highlighted: Set<string> | null = null): NodeView => ({
  selectedId,
  canEdit,
  offerParent: true,
  choice: null,
  highlighted,
})

function person(id: string, x = 0, y = 0, name = id): PersonNode {
  return { id, name, nicknames: [], birth: '', death: '', notes: '', photoUrl: '', sex: '', x, y }
}

function junction(members: [string, string], children: string[] = []): Junction {
  return { id: `j:union:${members.join('+')}`, members, children, unionKind: 'marriage' }
}

/** The person nodes a junction is positioned against. */
const boxes = (...people: PersonNode[]) => people.map((p) => toFlowNode(p, view(null), handlers))

/** The list holds two kinds of node now, so a test that means people says so. */
const peopleOf = (nodes: FlowNode[]) => nodes.filter((n) => n.type === 'person')

test('a person becomes a positioned person node', () => {
  const node = toFlowNode(person('p1', 10, 20, 'Ada'), view(null), handlers)
  assert.equal(node.id, 'p1')
  assert.equal(node.type, 'person')
  assert.deepEqual(node.position, { x: 10, y: 20 })
  assert.equal(node.data.node.name, 'Ada')
  assert.equal(node.data.selected, false)
})

test('the selected person is marked selected and shows its chips', () => {
  const node = toFlowNode(person('p1'), view('p1'), handlers)
  assert.equal(node.data.selected, true)
  assert.equal(node.data.showChips, true)
})

test('a reader sees the selected person, but not the chips that change them', () => {
  // The ＋ chips are the canvas's edit affordances; someone who may not edit is
  // still selecting people to read them.
  const node = toFlowNode(person('p1'), view('p1', false), handlers)

  assert.equal(node.data.selected, true)
  assert.equal(node.data.showChips, false)
})

test('only the selected person carries what the chips offer', () => {
  // ＋ parent on offer and the new/existing pair open for a child: both belong
  // to whoever is selected, like the chips themselves.
  const open: NodeView = { ...view('p1'), choice: { relative: 'child', picking: false, existingLocked: false } }

  const selected = toFlowNode(person('p1'), open, handlers)
  assert.equal(selected.data.offerParent, true)
  assert.deepEqual(selected.data.choice, { relative: 'child', picking: false, existingLocked: false })

  const other = toFlowNode(person('p2'), open, handlers)
  assert.equal(other.data.offerParent, false)
  assert.equal(other.data.choice, null)
})

test('someone with both parents recorded is not offered ＋ parent', () => {
  const node = toFlowNode(person('p1'), { ...view('p1'), offerParent: false }, handlers)
  assert.equal(node.data.showChips, true)
  assert.equal(node.data.offerParent, false)
})

test('a press on a chip or on one of the two answers is reported with whose it was', () => {
  const heard: string[] = []
  const listening: NodeHandlers = {
    onChip: (id, kind) => heard.push(`chip ${id} ${kind}`),
    onChoice: (id, relative, option) => heard.push(`choice ${id} ${relative} ${option}`),
    onRemove: (id) => heard.push(`remove ${id}`),
  }
  const node = toFlowNode(person('p1'), view('p1'), listening)

  node.data.onChip('sibling')
  node.data.onChoice('parent', 'existing')
  node.data.onRemove()

  assert.deepEqual(heard, ['chip p1 sibling', 'choice p1 parent existing', 'remove p1'])
})

test('with no highlight nobody is dimmed', () => {
  assert.equal(toFlowNode(person('p1'), view(null), handlers).data.dimmed, false)
})

test("a box is handed the photo the editor has fetched for that person, and otherwise nothing", () => {
  const photoOf = (p: PersonNode) => (p.id === 'p1' ? 'blob:ada' : null)
  const withPhotos: NodeView = { ...view(null), photoOf }

  assert.equal(toFlowNode(person('p1'), withPhotos, handlers).data.photo, 'blob:ada')
  assert.equal(toFlowNode(person('p2'), withPhotos, handlers).data.photo, null)
  assert.equal(toFlowNode(person('p1'), view(null), handlers).data.photo, null)
})

test('a highlight dims everyone outside it and nobody inside it', () => {
  const lit = new Set(['p1'])

  assert.equal(toFlowNode(person('p1'), view('p1', true, lit), handlers).data.dimmed, false)
  assert.equal(toFlowNode(person('p2'), view('p1', true, lit), handlers).data.dimmed, true)
})

test('sync carries a highlight onto the nodes that were already there', () => {
  const people = [person('p1'), person('p2')]
  const before = syncFlowNodes([], people, [], view('p1'), handlers)

  const after = peopleOf(syncFlowNodes(before, people, [], view('p1', true, new Set(['p1'])), handlers))

  assert.deepEqual(
    after.map((n) => n.data.dimmed),
    [false, true],
  )
})

test('a marker dims unless both of the people it sits between are lit', () => {
  const people = boxes(person('ann', 0), person('bob', 200))
  const j = junction(['ann', 'bob'], ['cara'])

  const both = toJunctionNodes(people, [j], new Set(['ann', 'bob']))
  const one = toJunctionNodes(people, [j], new Set(['ann']))
  const none = toJunctionNodes(people, [j], null)

  assert.equal(both[0].data.dimmed, false)
  assert.equal(one[0].data.dimmed, true, 'half a couple lit is not the couple')
  assert.equal(none[0].data.dimmed, false)
})

test('sync carries a change of what may be edited onto the nodes', () => {
  const prev = [toFlowNode(person('p1'), view('p1'), handlers)]

  const next = syncFlowNodes(prev, [person('p1')], [], view('p1', false), handlers)

  assert.equal(peopleOf(next)[0].data.showChips, false)
})

test('sync keeps the dimensions React Flow measured', () => {
  const measured = { width: 164, height: 52 }
  const prev: FlowNode[] = [{ ...toFlowNode(person('p1'), view(null), handlers), measured }]

  const next = syncFlowNodes(prev, [person('p1', 5, 5)], [], view(null), handlers)

  assert.deepEqual(peopleOf(next)[0].measured, measured, 'losing measured leaves the node invisible')
  assert.deepEqual(peopleOf(next)[0].position, { x: 5, y: 5 })
})

test('sync keeps the dimensions React Flow measured for a marker too', () => {
  // React Flow throws away a node's handle bounds the moment it is handed a node
  // object with no `measured`, and an edge with no handle bounds at one end is
  // not drawn at all. A marker rebuilt without its dimensions therefore takes the
  // couple's line and their children's trunk off the canvas — and it does not
  // always come back: two syncs in one tick and React Flow never re-measures it.
  const people = [person('ann'), person('bob')]
  const j = junction(['ann', 'bob'], ['cara'])
  const measured = { width: JUNCTION_SIZE, height: JUNCTION_SIZE }
  const prev: FlowNode[] = [
    ...boxes(...people),
    { ...toJunctionNodes(boxes(...people), [j])[0], measured },
  ]

  const next = syncFlowNodes(prev, people, [j], view('ann'), handlers)

  const marker = next.find((n) => n.type === 'junction')
  assert.deepEqual(marker?.measured, measured, 'losing measured takes every line through the marker off the canvas')
})

test('sync does not yank a node out from under an in-flight drag', () => {
  const prev: FlowNode[] = [
    { ...toFlowNode(person('p1'), view(null), handlers), dragging: true, position: { x: 300, y: 80 } },
  ]

  // the tree still holds the pre-drag position; it only learns the new one on drop
  const next = syncFlowNodes(prev, [person('p1', 0, 0)], [], view(null), handlers)

  assert.deepEqual(peopleOf(next)[0].position, { x: 300, y: 80 })
})

test('sync takes the tree position once the drag has finished', () => {
  const prev: FlowNode[] = [
    { ...toFlowNode(person('p1'), view(null), handlers), dragging: false, position: { x: 300, y: 80 } },
  ]

  const next = syncFlowNodes(prev, [person('p1', 300, 80)], [], view(null), handlers)

  assert.deepEqual(peopleOf(next)[0].position, { x: 300, y: 80 })
})

test('sync adds people that appeared and drops people that left', () => {
  const prev = [toFlowNode(person('p1'), view(null), handlers)]

  const next = syncFlowNodes(prev, [person('p2', 1, 2)], [], view(null), handlers)

  assert.deepEqual(
    next.map((n) => n.id),
    ['p2'],
  )
  assert.deepEqual(peopleOf(next)[0].position, { x: 1, y: 2 })
})

test('sync refreshes the person data a node renders', () => {
  const prev = [toFlowNode(person('p1', 0, 0, 'Ada'), view(null), handlers)]

  const next = syncFlowNodes(prev, [person('p1', 0, 0, 'Ada Lovelace')], [], view(null), handlers)

  assert.equal(peopleOf(next)[0].data.node.name, 'Ada Lovelace')
})

// ── Junctions ───────────────────────────────────────────────────

test('a junction sits at the midpoint of the two people it belongs to', () => {
  // Centres are (70, 24) and (470, 24); the marker's own size comes back off so the
  // glyph lands on the line rather than nine pixels under it.
  const [j] = toJunctionNodes(boxes(person('ann', 0, 0), person('bob', 400, 0)), [
    junction(['ann', 'bob']),
  ])

  assert.deepEqual(j.position, {
    x: 270 - JUNCTION_SIZE / 2,
    y: NODE_H / 2 - JUNCTION_SIZE / 2,
  })
})

test('a junction is not a person: it cannot be picked, moved or deleted', () => {
  const [j] = toJunctionNodes(boxes(person('ann'), person('bob')), [junction(['ann', 'bob'])])

  assert.equal(j.type, 'junction')
  assert.equal(j.selectable, false)
  assert.equal(j.draggable, false)
  assert.equal(j.deletable, false)
})

test('a junction never takes a click from the person underneath it', () => {
  // It is positioned between two people rather than laid out around them, so it can
  // land on top of a third. React Flow writes pointer-events onto the node wrapper
  // itself, which is why this is on the node rather than in the stylesheet.
  const [j] = toJunctionNodes(boxes(person('ann'), person('bob')), [junction(['ann', 'bob'])])

  assert.equal(j.style?.pointerEvents, 'none')
})

test('a junction declares its size, or React Flow never shows it', () => {
  // A node with no dimensions renders hidden and has no resolved handles, so the
  // children's line would start from nowhere.
  const [j] = toJunctionNodes(boxes(person('ann'), person('bob')), [junction(['ann', 'bob'])])

  assert.equal(j.width, JUNCTION_SIZE)
  assert.equal(j.height, JUNCTION_SIZE)
})

test('a junction positions against the size React Flow measured, not the nominal box', () => {
  const [ann, bob] = boxes(person('ann', 0, 0), person('bob', 400, 0))
  const measured = { width: 200, height: 100 }

  const [j] = toJunctionNodes([{ ...ann, measured }, { ...bob, measured }], [
    junction(['ann', 'bob']),
  ])

  assert.deepEqual(j.position, { x: 300 - JUNCTION_SIZE / 2, y: 50 - JUNCTION_SIZE / 2 })
})

/**
 * A person with more than one marriage cannot draw all of their marriage lines
 * on the row without them running end to end through the same people — see
 * ./anchors' isLoweredUnion — so every marriage of a remarried person drops to
 * a level of its own, whether or not the other partner happens to be adjacent.
 */
test('every marriage of a remarried person drops a level, not just the crowded one', () => {
  const people = boxes(person('ann', 0, 0), person('bob', 200, 0), person('tyler', 400, 0))
  const [current, former] = [junction(['ann', 'bob']), junction(['ann', 'tyler'])]

  const [j1, j2] = toJunctionNodes(people, [current, former])
  const [soloAnnBob] = toJunctionNodes(boxes(person('ann', 0, 0), person('bob', 200, 0)), [current])

  assert.equal(j1.position.y, soloAnnBob.position.y + LOWERED_OFFSET, 'ann-bob should drop once ann remarries')
  assert.equal(j2.position.y, soloAnnBob.position.y + LOWERED_OFFSET, 'ann-tyler should drop too')
})

test('a couple who only ever married each other stays at the row height', () => {
  const people = boxes(person('ann', 0, 0), person('bob', 400, 0))

  const [j] = toJunctionNodes(people, [junction(['ann', 'bob'])])

  assert.equal(j.position.y, NODE_H / 2 - JUNCTION_SIZE / 2, 'one marriage each is not ambiguous')
})

test('a co-parent marker never drops, however many marriages the parents have', () => {
  const people = boxes(person('ann', 0, 0), person('bob', 200, 0), person('tyler', 400, 0))
  const coparents: Junction = { id: 'j:parents:ann+bob', members: ['ann', 'bob'], children: ['kid'] }

  const [j] = toJunctionNodes(people, [coparents, junction(['ann', 'tyler'])])

  assert.equal(j.position.y, NODE_H / 2 - JUNCTION_SIZE / 2, 'no marriage line means no ambiguity to avoid')
})

test('a junction whose member has no box yet is not drawn', () => {
  assert.deepEqual(toJunctionNodes(boxes(person('ann')), [junction(['ann', 'bob'])]), [])
})

test('a co-parent junction carries no kind, so it draws as a neutral marker', () => {
  const [j] = toJunctionNodes(boxes(person('ann'), person('bob')), [
    { id: 'j:parents:ann+bob', members: ['ann', 'bob'], children: ['kid'] },
  ])

  assert.equal(j.data.unionKind, undefined)
})

test('sync returns the people and their junctions, people first', () => {
  const next = syncFlowNodes(
    [],
    [person('ann', 0, 0), person('bob', 400, 0), person('cara', 200, 200)],
    [junction(['ann', 'bob'], ['cara'])],
    view(null),
    handlers,
  )

  assert.deepEqual(
    next.map((n) => n.type),
    ['person', 'person', 'person', 'junction'],
  )
})

test('sync drops a junction once one of its people leaves', () => {
  const prev = syncFlowNodes([], [person('ann'), person('bob')], [junction(['ann', 'bob'])], view(null), handlers)

  const next = syncFlowNodes(prev, [person('ann')], [junction(['ann', 'bob'])], view(null), handlers)

  assert.deepEqual(
    next.map((n) => n.id),
    ['ann'],
  )
})

test('a junction follows an in-flight drag rather than the committed position', () => {
  const prev: FlowNode[] = [
    { ...toFlowNode(person('ann', 0, 0), view(null), handlers), dragging: true, position: { x: 800, y: 0 } },
    toFlowNode(person('bob', 400, 0), view(null), handlers),
  ]

  const next = syncFlowNodes(prev, [person('ann', 0, 0), person('bob', 400, 0)], [junction(['ann', 'bob'])], view(null), handlers)

  const [j] = next.filter((n) => n.type === 'junction')
  assert.equal(j.position.x, 670 - JUNCTION_SIZE / 2, 'the marker should stay under the cursor')
})

test('repositioning puts a junction back between people React Flow has moved', () => {
  const nodes = syncFlowNodes([], [person('ann', 0, 0), person('bob', 400, 0)], [junction(['ann', 'bob'])], view(null), handlers)

  // what applyNodeChanges leaves behind mid-drag: the person moved, the marker did not
  const dragged = nodes.map((n) => (n.id === 'bob' ? { ...n, position: { x: 800, y: 0 } } : n))

  const [j] = repositionJunctions(dragged).filter((n) => n.type === 'junction')
  assert.equal(j.position.x, 470 - JUNCTION_SIZE / 2)
})

test('repositioning a remarried couple keeps their marker below the row while dragging', () => {
  const nodes = syncFlowNodes(
    [],
    [person('ann', 0, 0), person('bob', 400, 0), person('tyler', 600, 0)],
    [junction(['ann', 'bob']), junction(['ann', 'tyler'])],
    view(null),
    handlers,
  )
  const before = nodes.find((n) => n.type === 'junction' && n.data.members.includes('bob'))!

  // what applyNodeChanges leaves behind mid-drag: the person moved, the marker did not
  const dragged = nodes.map((n) => (n.id === 'bob' ? { ...n, position: { x: 800, y: 0 } } : n))
  const after = repositionJunctions(dragged).find((n) => n.type === 'junction' && n.data.members.includes('bob'))!

  assert.equal(after.position.x, 470 - JUNCTION_SIZE / 2, 'the marker still follows the drag horizontally')
  assert.equal(after.position.y, before.position.y, 'and stays a level below the row throughout')
})

test('repositioning returns the same list when nothing moved', () => {
  // It runs on every pointer move; a fresh array would re-render the whole canvas.
  const nodes = syncFlowNodes([], [person('ann', 0, 0), person('bob', 400, 0)], [junction(['ann', 'bob'])], view(null), handlers)

  assert.equal(repositionJunctions(nodes), nodes)
})

/**
 * What the ordering in ./layout is actually for.
 *
 * A junction is drawn at the midpoint of its two members, so a third person
 * standing between a couple gets the marriage marker drawn on top of them and
 * the children's trunk dropped through them. That is the symptom auto-layout
 * used to produce for someone with two unions: `Tyler, Bob, Ann` instead of
 * `Tyler, Ann, Bob`.
 *
 * This composes the two halves — autoLayout for the positions, toJunctionNodes
 * for the markers — because neither on its own can see the collision.
 */
test('auto-layout leaves no junction marker sitting on top of a person', () => {
  // Ann is with Bob and was previously with Tyler; Cara is Ann and Bob's.
  const people = ['ann', 'bob', 'tyler', 'cara'].map((id) => person(id))
  const edges: RelationEdge[] = [
    { id: 'u-bob', from: 'ann', to: 'bob', kind: 'union', unionKind: 'marriage' },
    { id: 'u-tyler', from: 'ann', to: 'tyler', kind: 'union', unionKind: 'formerMarriage' },
    { id: 'p-cara-ann', from: 'ann', to: 'cara', kind: 'parent' },
    { id: 'p-cara-bob', from: 'bob', to: 'cara', kind: 'parent' },
  ]

  const graph = new FamilyGraph(people, edges)
  const at = autoLayout(graph)
  const placed = people.map((p) => ({ ...p, ...at[p.id] }))

  const markers = toJunctionNodes(boxes(...placed), junctionsOf(new FamilyGraph(placed, edges)))
  assert.ok(markers.length > 0, 'the fixture should produce junction markers')

  for (const marker of markers) {
    const centre = {
      x: marker.position.x + JUNCTION_SIZE / 2,
      y: marker.position.y + JUNCTION_SIZE / 2,
    }
    for (const box of placed) {
      const over =
        centre.x > box.x && centre.x < box.x + NODE_W && centre.y > box.y && centre.y < box.y + NODE_H
      assert.equal(over, false, `${marker.id} was drawn on top of ${box.id}`)
    }
  }
})
