import { nameInSentence } from './candidacy'
import { familyBox, familyMembers, familyOfChild, inWords, type Family, type FamilyBox } from './families'
import type { FamilyGraph } from './familyGraph'
import { partnerIn } from './familyGraph'
import { PARTNER_GAP, RANK_SEP } from './layout'
import { NODE_H, NODE_W } from './types'

/**
 * A family as the canvas shows it, with or without the people round it.
 *
 * The family browser frames one family: its parents and its children. Two
 * switches bring more of the tree in beside them:
 *
 *  - *Grandparents*: each parent's own recorded parents. These often stand far
 *    off to one side — a couple with many children is laid out wide — so they
 *    are drawn in the row directly above their child instead. Only drawn there:
 *    the answer names a position for this screen, and nothing about it is ever
 *    committed, sent or seen by anyone else.
 *  - *Partners*: each child's current partner (married, not formerly). They
 *    usually stand beside the child already, so they are lit where they are and
 *    the frame widens to them.
 *
 * A narrow screen also *stacks* the children: three or more in a row are wider
 * than a phone at a readable size, so they are drawn two across under their
 * parents. Drawn only, like the grandparents.
 *
 * Every function is a pure question to a FamilyGraph, off its committed
 * positions, so a drag in flight changes nothing. Nothing walks further than
 * two steps from the family, so a cycle in the parentage cannot hang it.
 */

/** Which of the two the viewer has turned on. A display preference, never tree data. */
export interface ViewSwitches {
  grandparents: boolean
  partners: boolean
}

export const SWITCHES_OFF: ViewSwitches = { grandparents: false, partners: false }

export interface Point {
  x: number
  y: number
}

export interface FamilyView {
  /** Everyone at full strength: the family, and whoever the switches brought in. */
  lit: Set<string>
  /** Where someone is drawn on this screen instead of where they stand. Never committed. */
  drawnAt: Map<string, Point>
  /** Faded people a drawn-up box would sit on, put out of sight while it does. */
  hidden: Set<string>
  /** The children drawn two across, whose lines run down between the columns. Empty unless stacked. */
  stacked: Set<string>
  /** The box holding everyone lit, as drawn: what the canvas frames. */
  box: FamilyBox
  /** The grandparents brought in, one list per parent who has any, in the order the parents stand. */
  grandparents: string[][]
  /** The children's partners brought in, in the order the children stand. */
  partners: string[]
}

/** One parent's parents, and where they are drawn as a group. */
interface Side {
  people: string[]
  /** Already standing where they would be drawn: lit, never moved. */
  inPlace: boolean
  left: number
}

/** Two people of a couple drawn side by side, the way auto-layout spaces them. */
const PITCH = NODE_W + PARTNER_GAP

/** How wide this many people stand as one couple. */
const rowWidth = (count: number) => count * NODE_W + (count - 1) * PARTNER_GAP

const overlaps = (a: FamilyBox, b: FamilyBox) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const boxAt = (at: Point): FamilyBox => ({ x: at.x, y: at.y, width: NODE_W, height: NODE_H })

/**
 * How far one generation stands above the next, read off this family: from the
 * parents' row to the children's. A family drawn by hand with its children
 * level with its parents falls back to auto-layout's spacing.
 */
function generationStep(graph: FamilyGraph, family: Family): number {
  const top = (ids: string[]) => Math.min(...ids.map((id) => graph.person(id)?.y ?? 0))
  const step = top(family.children) - top(family.parents)
  return step > NODE_H ? step : NODE_H + 2 * RANK_SEP
}

/**
 * Each parent's parents, placed in one row above the family's parents: centred
 * over their child, or left standing where they are when they are already in
 * that row and over the family. Two sides that would overlap are pushed apart,
 * the one that was already in place staying put.
 */
function grandparentSides(
  graph: FamilyGraph,
  family: Family,
  taken: Set<string>,
  drawn: Map<string, Point>,
): { sides: Side[]; row: number } {
  // Where each parent is drawn, which is not where they stand once they have been brought in.
  const parentAt = (id: string) => drawn.get(id) ?? graph.person(id)
  const parentsTop = Math.min(...family.parents.map((id) => parentAt(id)?.y ?? 0))
  const row = parentsTop - generationStep(graph, family)
  const span = drawn.size === 0 ? familyBox(graph, family) : familyBoxAsDrawn(graph, family, drawn)
  const overFamily = (id: string) => {
    const p = graph.person(id)
    if (!p) return false
    const centre = p.x + NODE_W / 2
    return Math.abs(p.y - row) < NODE_H / 2 && centre >= span.x && centre <= span.x + span.width
  }

  const sides: Side[] = []
  for (const parentId of family.parents) {
    const above = familyOfChild(graph, parentId)
    if (!above) continue
    // Someone already in the family, or already drawn for the other parent (two
    // parents who share a parent), is shown once, where they already are.
    const people = above.parents.filter((id) => !taken.has(id))
    if (people.length === 0) continue
    for (const id of people) taken.add(id)

    const inPlace = people.every(overFamily)
    const centre = (parentAt(parentId)?.x ?? 0) + NODE_W / 2
    const left = inPlace
      ? Math.min(...people.map((id) => graph.person(id)?.x ?? 0))
      : centre - rowWidth(people.length) / 2
    sides.push({ people, inPlace, left })
  }

  // Left to right, and apart: no box of one side on a box of the next.
  sides.sort((a, b) => a.left - b.left)
  for (let i = 1; i < sides.length; i++) {
    const before = sides[i - 1]
    const side = sides[i]
    const need = before.left + rowWidth(before.people.length) + PARTNER_GAP - side.left
    if (need <= 0) continue
    if (before.inPlace && side.inPlace) continue
    if (before.inPlace) side.left += need
    else if (side.inPlace) before.left -= need
    else {
      before.left -= need / 2
      side.left += need / 2
    }
  }
  return { sides, row }
}

/** The box holding a family with some of it drawn elsewhere. */
function familyBoxAsDrawn(graph: FamilyGraph, family: Family, drawn: Map<string, Point>): FamilyBox {
  const boxes = [...familyMembers(family)]
    .map((id) => drawn.get(id) ?? graph.person(id))
    .filter((at) => at !== undefined)
    .map(boxAt)
  const left = Math.min(...boxes.map((b) => b.x))
  const top = Math.min(...boxes.map((b) => b.y))
  return {
    x: left,
    y: top,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - left,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - top,
  }
}

/**
 * Where the parents are drawn when they stand far from their children: side by
 * side over the middle of the children, on the row they stand on.
 *
 * A parent with several marriages stands among their partners, and their
 * children by one of them stand in a sibling group of their own, so the two
 * can be a screen apart. Framing both would shrink the family to nothing.
 *
 * Also when the parents are not side by side: a previous partner standing
 * between them reads as though the children were theirs too.
 *
 * Otherwise only when drawing them together saves at least a box, so a family
 * whose parents are side by side over their children is left exactly as it
 * stands.
 */
function parentsBroughtIn(graph: FamilyGraph, family: Family): Map<string, Point> {
  const kids = family.children.map((id) => graph.person(id)).filter((at) => at !== undefined)
  const kidsLeft = Math.min(...kids.map((k) => k.x))
  const kidsRight = Math.max(...kids.map((k) => k.x + NODE_W))
  const left = (kidsLeft + kidsRight) / 2 - rowWidth(family.parents.length) / 2

  const natural = familyBox(graph, family)
  const together = Math.max(kidsRight, left + rowWidth(family.parents.length)) - Math.min(kidsLeft, left)
  const xs = family.parents.map((id) => graph.person(id)?.x ?? 0)
  // Room for someone between two of them. Close enough is a couple: hand-placed
  // pairs are rarely exactly auto-layout's distance apart.
  const sideBySide = xs.every((x, i) => i === 0 || x - xs[i - 1] < 1.5 * PITCH)
  if (sideBySide && natural.width - together < NODE_W) return new Map()

  return new Map(family.parents.map((id, i) => [id, { x: left + i * PITCH, y: graph.person(id)?.y ?? 0 }]))
}

/** Between the two columns of stacked children: room for the line that runs down between them. */
const COLUMN_GAP = 32
/** Between one row of stacked children and the next. */
const STACK_GAP = 16

/**
 * Where each child stands when stacked: two across, in the order they stand,
 * centred under their parents (where their line comes down from).
 */
function stackedPlaces(graph: FamilyGraph, family: Family, drawn: Map<string, Point>): Map<string, Point> {
  const centres = family.parents.map((id) => (drawn.get(id) ?? graph.person(id))!.x + NODE_W / 2)
  const trunk = centres.reduce((total, x) => total + x, 0) / centres.length
  const top = Math.min(...family.children.map((id) => graph.person(id)?.y ?? 0))
  return new Map(
    family.children.map((id, i) => [
      id,
      {
        x: i % 2 === 0 ? trunk - COLUMN_GAP / 2 - NODE_W : trunk + COLUMN_GAP / 2,
        y: top + Math.floor(i / 2) * (NODE_H + STACK_GAP),
      },
    ]),
  )
}

export function familyViewOf(
  graph: FamilyGraph,
  family: Family,
  switches: ViewSwitches,
  { narrow = false }: { narrow?: boolean } = {},
): FamilyView {
  const lit = familyMembers(family)
  const drawnAt = new Map<string, Point>()
  const grandparents: string[][] = []
  const partners: string[] = []

  for (const [id, at] of parentsBroughtIn(graph, family)) drawnAt.set(id, at)

  if (switches.grandparents) {
    const { sides, row } = grandparentSides(graph, family, new Set(lit), drawnAt)
    for (const side of sides) {
      grandparents.push(side.people)
      side.people.forEach((id, i) => {
        lit.add(id)
        if (!side.inPlace) drawnAt.set(id, { x: side.left + i * PITCH, y: row })
      })
    }
  }

  if (switches.partners) {
    for (const childId of family.children) {
      for (const union of graph.unionsOf(childId)) {
        if (union.kind !== 'marriage') continue
        const partnerId = partnerIn(union, childId)
        if (lit.has(partnerId) || !graph.person(partnerId)) continue
        lit.add(partnerId)
        partners.push(partnerId)
      }
    }
  }

  // Not with children of their own below them, or partners lit beside them:
  // two columns have no room for either's lines.
  const stack =
    narrow &&
    family.children.length > 2 &&
    partners.length === 0 &&
    family.children.every((id) => graph.childrenOf(id).length === 0)
  const stacked = new Set(stack ? family.children : [])
  if (stack) for (const [id, at] of stackedPlaces(graph, family, drawnAt)) drawnAt.set(id, at)

  const drawnBoxOf = (id: string): FamilyBox | null => {
    const at = drawnAt.get(id) ?? graph.person(id)
    return at ? boxAt(at) : null
  }

  const drawnBoxes = [...drawnAt.values()].map(boxAt)
  const hidden = new Set<string>()
  if (drawnBoxes.length > 0) {
    for (const person of graph.people()) {
      if (lit.has(person.id)) continue
      if (drawnBoxes.some((box) => overlaps(box, boxAt(person)))) hidden.add(person.id)
    }
  }

  const boxes = [...lit].map(drawnBoxOf).filter((b) => b !== null)
  const left = Math.min(...boxes.map((b) => b.x))
  const top = Math.min(...boxes.map((b) => b.y))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const bottom = Math.max(...boxes.map((b) => b.y + b.height))

  return {
    lit,
    drawnAt,
    hidden,
    stacked,
    box: { x: left, y: top, width: right - left, height: bottom - top },
    grandparents,
    partners,
  }
}

/** Anything with two ends on the canvas: a line between people, markers, or both. */
export interface Line {
  id: string
  source: string
  target: string
}

/**
 * The markers and lines a view leaves off the canvas.
 *
 * A line with one end drawn somewhere other than where it stands and the other
 * end outside the view would stretch across the canvas to where that other end
 * really is — a drawn-up grandmother's line to an aunt, to her own parents, to
 * a second husband. Those are left out while the view lasts, and so is a marker
 * that would hang between a drawn-up person and somebody unlit. Anything joined
 * to a hidden person goes with them.
 *
 * A marker is read through the couple it sits between, as the highlight reads it.
 */
export function leftOutOf(
  view: Pick<FamilyView, 'lit' | 'drawnAt' | 'hidden'>,
  junctions: { id: string; members: string[] }[],
  lines: Line[],
): { markers: Set<string>; lines: Set<string> } {
  const markers = new Set<string>()
  const out = new Set<string>()
  if (view.drawnAt.size === 0 && view.hidden.size === 0) return { markers, lines: out }

  const membersOf = new Map(junctions.map((j) => [j.id, j.members]))
  const endsOf = (endpoint: string) => membersOf.get(endpoint) ?? [endpoint]
  const moved = (endpoint: string) => endsOf(endpoint).some((id) => view.drawnAt.has(id))
  const gone = (endpoint: string) => markers.has(endpoint) || endsOf(endpoint).some((id) => view.hidden.has(id))
  const isLit = (endpoint: string) => endsOf(endpoint).every((id) => view.lit.has(id))

  for (const junction of junctions) {
    if ((moved(junction.id) && !isLit(junction.id)) || junction.members.some((id) => view.hidden.has(id))) {
      markers.add(junction.id)
    }
  }

  for (const line of lines) {
    const { source, target } = line
    if (gone(source) || gone(target) || (moved(source) && !isLit(target)) || (moved(target) && !isLit(source))) {
      out.add(line.id)
    }
  }
  return { markers, lines: out }
}

const namesOf = (graph: FamilyGraph, ids: string[]) =>
  inWords(ids.map((id) => nameInSentence(graph.person(id)?.name ?? '')))

/**
 * What turning a switch did, for whoever cannot see who lit up:
 * "Grandparents: Maya and Miguel, Pia and Paul", "No partners recorded",
 * "Grandparents put away".
 */
export function switchedInWords(
  graph: FamilyGraph,
  view: Pick<FamilyView, 'grandparents' | 'partners'>,
  which: keyof ViewSwitches,
  on: boolean,
): string {
  const label = which === 'grandparents' ? 'Grandparents' : 'Partners'
  if (!on) return `${label} put away`
  if (which === 'grandparents') {
    if (view.grandparents.length === 0) return 'No grandparents recorded'
    return `Grandparents: ${view.grandparents.map((side) => namesOf(graph, side)).join(', ')}`
  }
  if (view.partners.length === 0) return 'No partners recorded'
  return `Partners: ${namesOf(graph, view.partners)}`
}
