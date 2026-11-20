import type { Node } from '@xyflow/react'
import { isLoweredUnion, type Junction } from './anchors'
import type { ChoiceOption, PickedRelative } from './candidacy'
import type { ChipChoice, PersonNodeFlowData } from './PersonNode'
import { UNION_KINDS } from './relations'
import type { RelativeKind } from './TreeSession'
import { JUNCTION_SIZE, NODE_H, NODE_W, type PersonNode as PersonNodeData } from './types'
import type { JunctionFlowData } from './UnionJunctionNode'

export type PersonFlowNode = Node<PersonNodeFlowData, 'person'>

/**
 * What React Flow's own wrapper round every node says to a screen reader:
 * nothing. It calls each one a "node", which means nothing to a family, and
 * says it on a plain div the canvas never lets the keyboard reach (see
 * nodesFocusable in the Editor). The person's box is a button inside, with a
 * name of its own; the marker between a couple is an image with its own.
 * One object for every node, so a sync never sees it change.
 */
const QUIET_WRAPPER: Node['domAttributes'] = { 'aria-roledescription': undefined }
export type JunctionFlowNode = Node<JunctionFlowData, 'junction'>

/**
 * The canvas holds two kinds of node, and `type` is what tells them apart: people,
 * which come from the Tree, and junctions, which are derived here and exist only so
 * a sibling group has one point to hang off. Every handler that acts on a person —
 * select, drag, remove — narrows on `type === 'person'` first.
 */
export type FlowNode = PersonFlowNode | JunctionFlowNode

export interface NodeHandlers {
  /**
   * A chip was pressed. What that means is the editor's call, not the node's:
   * ＋ partner and ＋ sibling add someone, ＋ parent and ＋ child first ask whether
   * that someone is new.
   */
  onChip: (id: string, kind: RelativeKind) => void
  /** One of the two answers to that question was pressed. */
  onChoice: (id: string, relative: PickedRelative, option: ChoiceOption) => void
  onRemove: (id: string) => void
}

/** What the canvas shows about a person beyond the person themselves. */
export interface NodeView {
  selectedId: string | null
  /**
   * Whether this person may change the tree. The chips beside a selected node
   * are its edit affordances — ＋ parent, ＋ child, the bin — so a reader selects a
   * person and gets the person, not the controls.
   */
  canEdit: boolean
  /**
   * Whether the selected person may be given another parent. False once two are
   * recorded, and then ＋ parent is not among their chips at all: a control that
   * can only be declined is not offered. Asked of ./candidacy by the editor.
   */
  offerParent: boolean
  /**
   * The pair standing in for the selected person's ＋ parent or ＋ child, or null
   * while neither has been pressed. It belongs to whoever is selected, like the
   * chips it replaces.
   */
  choice: ChipChoice | null
  /**
   * Who a highlight has lit, or null for no highlight at all — which is not the
   * same as an empty set: null dims nobody, empty dims everybody. See ./highlight.
   */
  highlighted: Set<string> | null
  /**
   * The photo the editor has already fetched for this person, as something an
   * image can show, or null for their initial. The box only draws what it is
   * handed: it never fetches, and never reads the photo field itself.
   */
  photoOf?: (person: PersonNodeData) => string | null
  /**
   * Who is drawn somewhere other than where they stand, by the family view
   * (./familyView). Their position here is borrowed for this screen, so they
   * cannot be dragged: a drop would commit it.
   */
  drawnUp?: Set<string>
  /**
   * People and markers put out of sight while the family view lasts: faded
   * people a drawn-up box would sit on, and markers that would hang between a
   * drawn-up person and somebody unlit.
   */
  hidden?: Set<string>
}

/** Whether a highlight leaves this person faded. No highlight fades nobody. */
function isDimmed(view: NodeView, personId: string): boolean {
  return view.highlighted !== null && !view.highlighted.has(personId)
}

export function toFlowNode(
  person: PersonNodeData,
  view: NodeView,
  handlers: NodeHandlers,
): PersonFlowNode {
  const selected = person.id === view.selectedId
  return {
    id: person.id,
    type: 'person',
    position: { x: person.x, y: person.y },
    selectable: true,
    // Always both keys, even when they say nothing: syncFlowNodes spreads this
    // over the node React Flow holds, and a key left out would keep the old
    // value. Undefined, not true, so the canvas's own nodesDraggable still
    // decides for everyone else — true here would let a viewer drag.
    draggable: view.drawnUp?.has(person.id) ? false : undefined,
    hidden: view.hidden?.has(person.id) ?? false,
    domAttributes: QUIET_WRAPPER,
    data: {
      node: person,
      selected,
      dimmed: isDimmed(view, person.id),
      showChips: selected && view.canEdit,
      offerParent: selected && view.offerParent,
      choice: selected ? view.choice : null,
      photo: view.photoOf?.(person) ?? null,
      onChip: (kind) => handlers.onChip(person.id, kind),
      onChoice: (relative, option) => handlers.onChoice(person.id, relative, option),
      onRemove: () => handlers.onRemove(person.id),
    },
  }
}

/** The centre of a node's box, measured if React Flow has measured it yet. */
function centreOf(node: FlowNode): { x: number; y: number } {
  const width = node.measured?.width ?? node.width ?? NODE_W
  const height = node.measured?.height ?? node.height ?? NODE_H
  return { x: node.position.x + width / 2, y: node.position.y + height / 2 }
}

/**
 * How far a remarried person's marker drops below their row (see `isLoweredUnion`).
 *
 * ./flowEdges wires that marker's lines to a person's `bottom` handle and its own
 * `top` handle, drawn with React Flow's `smoothstep`. That algorithm has a hard
 * floor: give it less than 40px of vertical room between the two handles and it
 * cannot bend once and stop — it overshoots past the target, turns back the way it
 * came, and only then turns down again, which is the "hump" a short drop produces.
 * 40 is not a tuned guess; it is `getSmoothStepPath`'s own default corner offset
 * (20) doubled, one 20 needed to leave the source cleanly and one to arrive at the
 * target cleanly, confirmed empirically against the library itself.
 *
 * The marker sits between two such connections — a partner above it and, when it
 * has children, the trunk line below it — so both gaps need their own clear 40px,
 * and the marker (18px) sits in between. `NODE_H`/2 + `JUNCTION_SIZE`/2 (38px) of
 * this offset is spent just reaching the marker's own centre from the row's, so
 * clearing the first 40px needs at least 78; ./layout's `RANK_SEP` is chosen to
 * leave enough of the gap to a couple's children that the second 40px still clears
 * once this offset is spent.
 */
export const LOWERED_OFFSET = 84

/**
 * A marriage belonging to someone with more than one drops a level below the row
 * (see `isLoweredUnion`), by `LOWERED_OFFSET` — and ./flowEdges routes their lines
 * as a smoothstep elbow to match.
 */
function junctionPosition(a: FlowNode, b: FlowNode, lowered: boolean): { x: number; y: number } {
  const ca = centreOf(a)
  const cb = centreOf(b)
  // React Flow positions a node by its top-left but anchors edges on handle centres,
  // so the glyph only lands on the line once its own size is taken back off.
  return {
    x: (ca.x + cb.x) / 2 - JUNCTION_SIZE / 2,
    y: (ca.y + cb.y) / 2 + (lowered ? LOWERED_OFFSET : 0) - JUNCTION_SIZE / 2,
  }
}

/**
 * One marker per sibling group, positioned between the two people it belongs to.
 *
 * Positions come off the *flow* nodes rather than the Tree so the marker tracks a
 * drag in flight: React Flow writes the live position into the list it owns, and the
 * Tree only learns it on drop.
 */
export function toJunctionNodes(
  people: FlowNode[],
  junctions: Junction[],
  highlighted: Set<string> | null = null,
  hidden: Set<string> | null = null,
): JunctionFlowNode[] {
  const byId = new Map(people.map((n) => [n.id, n]))
  const nodes: JunctionFlowNode[] = []

  for (const junction of junctions) {
    const [a, b] = junction.members.map((id) => byId.get(id))
    // A member with no box yet would leave the marker floating at the origin.
    if (!a || !b) continue

    nodes.push({
      id: junction.id,
      type: 'junction',
      position: junctionPosition(a, b, isLoweredUnion(junction, junctions)),
      // React Flow renders a node hidden until it has dimensions, and an unmeasured
      // node has no resolved handles for the children's line to start from.
      width: JUNCTION_SIZE,
      height: JUNCTION_SIZE,
      // Not a person: it cannot be picked, moved or deleted, whatever the canvas
      // allows for people.
      selectable: false,
      draggable: false,
      deletable: false,
      focusable: false,
      connectable: false,
      domAttributes: QUIET_WRAPPER,
      // A marker is positioned between two people rather than laid out around them,
      // so it can land on top of a third. Inline, because React Flow writes
      // pointer-events onto the node wrapper itself and a stylesheet cannot reach it.
      style: { pointerEvents: 'none' },
      hidden: hidden?.has(junction.id) ?? false,
      data: {
        members: junction.members,
        // Half a couple lit is not the couple: the mark means the two of them,
        // so it only stays full-strength while both of them do.
        dimmed: highlighted !== null && !junction.members.every((id) => highlighted.has(id)),
        ...(junction.unionKind ? { unionKind: junction.unionKind } : {}),
        title: junction.unionKind ? UNION_KINDS[junction.unionKind].short : 'shared children',
      },
    })
  }

  return nodes
}

/**
 * Put every junction back between its two members.
 *
 * This runs on every pointer move of a drag, so it returns the nodes it was given
 * whenever nothing moved: a fresh array would re-render the whole canvas per frame.
 */
export function repositionJunctions(nodes: FlowNode[]): FlowNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const junctionData = nodes.filter((n): n is JunctionFlowNode => n.type === 'junction').map((n) => n.data)
  let moved = false

  const next = nodes.map((node) => {
    if (node.type !== 'junction') return node

    const [a, b] = node.data.members.map((id) => byId.get(id))
    if (!a || !b) return node

    const position = junctionPosition(a, b, isLoweredUnion(node.data, junctionData))
    if (position.x === node.position.x && position.y === node.position.y) return node

    moved = true
    return { ...node, position }
  })

  return moved ? next : nodes
}

/**
 * Reconcile React Flow's node list with the tree's people and their junctions.
 *
 * React Flow owns the node list once `onNodesChange` is wired: it writes live drag
 * positions and measured dimensions into it. Rebuilding that list from scratch on
 * every render would throw both away — dropping `measured` leaves nodes invisible,
 * and dropping the drag position makes the node snap back mid-gesture. So carry the
 * React Flow-owned fields across, and only take the position from the tree for nodes
 * that are not currently being dragged.
 *
 * A junction's *position* is rebuilt rather than carried: it is derived from where
 * the people ended up, so it is only correct once the people in this list are. Its
 * dimensions are a different matter, and are carried like anyone else's — see below.
 */
export function syncFlowNodes(
  prev: FlowNode[],
  people: PersonNodeData[],
  junctions: Junction[],
  view: NodeView,
  handlers: NodeHandlers,
): FlowNode[] {
  const before = new Map(prev.map((n) => [n.id, n]))

  const persons: FlowNode[] = people.map((person) => {
    const old = before.get(person.id)
    const next = toFlowNode(person, view, handlers)
    if (!old || old.type !== 'person') return next

    return {
      ...old,
      ...next,
      // a drag in flight is the newer truth; the tree only learns the position on drop
      position: old.dragging ? old.position : next.position,
    }
  })

  /**
   * A marker's dimensions are not ours to discard.
   *
   * React Flow reads `measured` as "this node has been through the DOM": handed a
   * node without it, it drops that node's handle bounds, and an edge with no handle
   * bounds at one end is not drawn at all. Every line on this canvas that means
   * anything about a couple ends on a marker — both halves of their line, and the
   * trunk down to their children — so a marker rebuilt bare takes all of them off
   * the canvas at once, leaving only the lines from a lone parent to a child.
   *
   * It does not reliably come back, either. React Flow re-measures a node when it
   * notices the bounds go missing, but only on the render that first notices; two
   * syncs in one tick and the second sees them already missing, asks for nothing,
   * and the lines stay gone until the page is reloaded.
   */
  const markers = toJunctionNodes(persons, junctions, view.highlighted, view.hidden).map((marker) => {
    const old = before.get(marker.id)
    return old?.measured ? { ...marker, measured: old.measured } : marker
  })

  // People first: React Flow paints in list order, so the marker sits over the line.
  return [...persons, ...markers]
}
