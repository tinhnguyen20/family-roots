import dagre from '@dagrejs/dagre'
import { anchorsOf } from './anchors'
import type { Anchor } from './anchors'
import type { FamilyGraph } from './familyGraph'
import { NODE_H, NODE_W } from './types'

/**
 * Rank people by generation, then give every branch a strip of its own.
 *
 * Dagre decides the rows and nothing else. Children do not hang off their parents
 * directly: every sibling group hangs off a shared anchor (see ./anchors), one rank
 * between the parents and the children, and that is what puts a couple on one row
 * with their children a row below — including the awkward cases, like a partner
 * with no recorded parents being pulled down onto their spouse's generation.
 * ./generationGuides reads those rows back, so they are not ours to change.
 *
 * Left to right is ours. Dagre spaces a rank as a row of unrelated boxes, so it
 * would put grandchildren under a great-uncle and let one brother's family run
 * through another's. Here a person's whole branch — their descendants, and whoever
 * those descendants married — is one block instead:
 *
 *  - People who share a row and a marker are a *household*: a couple, co-parents,
 *    or a remarried person strung out between their partners. A household is laid
 *    out as a unit and never has a stranger inside it. That is not cosmetic —
 *    ./flowNodes draws a marker at the midpoint of its two members, so a third
 *    person in the gap gets the marriage marker drawn on top of them and the
 *    children's trunk dropped through them.
 *  - A household hangs under the household of its parents, so the tree is a tree
 *    of households, and each one owns a vertical strip as wide as its own row or
 *    its children's strips side by side, whichever is wider. Nothing from outside
 *    a strip is ever placed inside it, so a branch reads straight down.
 *  - Each row sits over its children: a couple's marker over the middle of their
 *    sibling group. Someone with several marriages has a sibling group for each,
 *    side by side in the order their partners stand, and the row stands where the
 *    groups meet with every marker clear of the group next door. A marker is not
 *    always over the middle of its own group then — its trunk may reach sideways
 *    to it — and the partners only step apart where the row is too narrow to
 *    keep the markers clear any other way.
 *  - A couple can only hang under one set of parents. When both partners have
 *    parents in the tree, their two families are stood next to each other with the
 *    couple on the seam, so the other partner's line home is a short one.
 *
 * Which sibling comes first is the canvas's call, not this module's: siblings,
 * partners either side of someone, and separate trees all keep the left-to-right
 * order they already have. Drag one past another and lay out again to reorder
 * them; lay out twice and nothing moves. The one exception is a marriage between
 * two families, which is placed by who married whom (see `joinFamilies`).
 */

/**
 * Half the visual gap: every parent→child path is two ranks.
 *
 * Also the ceiling on how far a remarried person's marker can drop toward the
 * next generation (see ./flowNodes) before its own lines, or the trunk below it,
 * run out of room to bend cleanly — see the comment on `LOWERED_OFFSET` there for
 * the arithmetic this and `NODE_H`/`JUNCTION_SIZE` have to clear.
 */
/** Exported so ./generationGuides can match its grid to the gap this actually produces. */
export const RANK_SEP = 55

/**
 * Between two people in one household. Wide enough for their marker and a visible line either side.
 * Exported so ./familyView draws grandparents it brings into view a couple apart the way this does.
 */
export const PARTNER_GAP = 50
/** Between two siblings who have no children of their own. */
const SIBLING_GAP = 40
/** Between two strips when either holds a family, so cousins read as two groups rather than one row. */
const BRANCH_GAP = 60
/** Between trees that share no parentage. */
const TREE_GAP = 100
const MARGIN = 20
/**
 * How far a marker keeps from the nearest child of the sibling group next door:
 * clear of the box, and half a gap more.
 */
const CLEARANCE = NODE_W / 2 + SIBLING_GAP / 2

/** From one member of a household to the next. */
const PITCH = NODE_W + PARTNER_GAP

type Point = { x: number; y: number }
type Placed = Record<string, Point>

/** People who share a row and are laid out as one unit, with everything that hangs off them. */
interface Household {
  /** Left to right. */
  members: string[]
  y: number
  /** Whose row this one hangs under, and by which of its members. Null at the top of a tree. */
  hangs: { under: Household; by: string } | null
  /** The sibling groups hanging off this row, each under the anchor its children share. */
  groups: Map<Anchor, Household[]>
  /** How wide a strip this household and everything under it needs. */
  width: number
  /** Where each member's box starts inside that strip, in step with `members`. */
  at: number[]
  /** Where the strip starts inside its parent's. */
  offset: number
}

/** A couple hanging under one partner's parents while the other's are elsewhere in the tree. */
interface Seam {
  household: Household
  /** The partner whose parents the household does *not* hang under. */
  partner: string
  /** Where those parents are. */
  family: Household
}

type Side = 'left' | 'right'
const across = (side: Side): Side => (side === 'left' ? 'right' : 'left')

type MatesOf = (id: string) => string[]
type Order = (l: string, r: string) => number

export function autoLayout(graph: FamilyGraph): Placed {
  const people = graph.people()
  const anchors = anchorsOf(graph)
  const rows = rowsOf(graph, anchors)
  const rowOf = (id: string) => rows.get(id) ?? 0

  // Where everyone stands now, as one ordering: by x, and by the order they were
  // recorded where that does not separate them.
  const standing = new Map(
    people
      .map((person, recorded) => ({ person, recorded }))
      .sort((l, r) => l.person.x - r.person.x || l.recorded - r.recorded)
      .map(({ person }, position) => [person.id, position]),
  )
  const recorded = new Map(people.map((person, position) => [person.id, position]))
  const positionIn = (order: Map<string, number>) => (id: string) => order.get(id) ?? 0
  const standingOf = positionIn(standing)
  const recordedOf = positionIn(recorded)
  const leftToRight = (l: string, r: string) => standingOf(l) - standingOf(r)

  // ── Households ──────────────────────────────────────────────────

  const mates = new Map<string, string[]>()
  const pair = (a: string, b: string) => {
    for (const [from, to] of [[a, b], [b, a]]) {
      const list = mates.get(from)
      if (!list) mates.set(from, [to])
      else if (!list.includes(to)) list.push(to)
    }
  }
  for (const anchor of anchors.values()) {
    for (let i = 1; i < anchor.members.length; i++) {
      const [a, b] = [anchor.members[i - 1], anchor.members[i]]
      // A couple dagre ranked a generation apart cannot share a row; each is
      // laid out with their own generation and the line between them spans it.
      if (rowOf(a) === rowOf(b)) pair(a, b)
    }
  }

  const matesOf = (id: string) => mates.get(id) ?? []
  const households: Household[] = strungOut(
    people.map((person) => person.id),
    matesOf,
    leftToRight,
  ).map((members) => ({
    members,
    y: rowOf(members[0]),
    hangs: null,
    groups: new Map(),
    width: 0,
    at: abreast(members, matesOf),
    offset: 0,
  }))

  const householdOf = new Map<string, Household>()
  for (const household of households) {
    for (const member of household.members) householdOf.set(member, household)
  }

  // ── The tree of households ──────────────────────────────────────

  // Whose row a sibling group hangs off: its parents', or the deeper parent's
  // when the two were ranked apart.
  const parentage = new Map<string, { anchor: Anchor; home: Household }>()
  for (const anchor of anchors.values()) {
    const deepest = [...anchor.members].sort((l, r) => rowOf(r) - rowOf(l))[0]
    const home = householdOf.get(deepest)
    if (!home) continue
    for (const child of anchor.children) parentage.set(child, { anchor, home })
  }

  const roots: Household[] = []
  const seams: Seam[] = []
  for (const household of households) {
    // A household can only hang under a row above it. That is what keeps this a
    // tree whatever the data says: a cycle of parentage has no way back up.
    //
    // With parents on both sides it hangs by whoever was recorded first. That
    // has to be a fact about the tree rather than about the canvas, or laying
    // out twice could hang the couple under the other family the second time.
    const [hangsBy, ...others] = household.members
      .filter((id) => {
        const from = parentage.get(id)
        return from !== undefined && from.home.y < household.y
      })
      .sort((l, r) => recordedOf(l) - recordedOf(r))

    const from = hangsBy === undefined ? undefined : parentage.get(hangsBy)
    if (!from) {
      roots.push(household)
      continue
    }

    household.hangs = { under: from.home, by: hangsBy }
    const siblings = from.home.groups.get(from.anchor)
    if (siblings) siblings.push(household)
    else from.home.groups.set(from.anchor, [household])

    for (const partner of others) {
      const family = parentage.get(partner)?.home
      if (family && family !== from.home) seams.push({ household, partner, family })
    }
  }

  const leftmost = (household: Household) => Math.min(...household.members.map(standingOf))
  roots.sort((l, r) => leftmost(l) - leftmost(r))
  for (const household of households) {
    for (const siblings of household.groups.values()) {
      siblings.sort((l, r) => leftToRight(placedBy(l), placedBy(r)))
    }
  }

  // In the order the partners were recorded, not the order their rows happen to
  // be walked in: where two seams want the same place, which one gets it must not
  // depend on where anybody is standing.
  seams.sort((l, r) => recordedOf(l.partner) - recordedOf(r.partner))
  joinFamilies(roots, seams, (household, member, side) => {
    // Strung out again with that member held to one end, rather than reversed: a
    // row of four turned round is not a row the walk would ever produce, and the
    // next layout, reading it back off the canvas, would string it out differently.
    const outermost = side === 'left' ? -1 : 1
    const [row] = strungOut(household.members, matesOf, (l, r) =>
      l === member ? outermost : r === member ? -outermost : leftToRight(l, r),
    )
    household.members = row
    household.at = abreast(row, matesOf)
  })

  // ── Strips ──────────────────────────────────────────────────────

  const placed: Placed = {}
  const place = (household: Household, left: number) => {
    household.members.forEach((id, i) => {
      placed[id] = { x: left + household.at[i], y: household.y }
    })
    for (const siblings of household.groups.values()) {
      for (const child of siblings) place(child, left + child.offset)
    }
  }

  let left = MARGIN
  for (const root of roots) {
    measure(root, matesOf)
    place(root, left)
    left += root.width + TREE_GAP
  }
  return placed
}

/**
 * Everyone's row, as the y of the top of their box.
 *
 * Dagre lays the whole graph out and only the ranks are kept. Its ordering and
 * spacing treat each rank as a row of unrelated boxes, which is the thing this
 * module exists to do differently.
 */
function rowsOf(graph: FamilyGraph, anchors: Map<string, Anchor>): Map<string, number> {
  const g = new dagre.graphlib.Graph()

  g.setGraph({ rankdir: 'TB', ranksep: RANK_SEP, marginy: MARGIN })
  g.setDefaultEdgeLabel(() => ({}))

  const people = graph.people()
  for (const person of people) {
    g.setNode(person.id, { width: NODE_W, height: NODE_H })
  }

  for (const [key, anchor] of anchors) {
    g.setNode(key, { width: 1, height: 1 })
    for (const member of anchor.members) {
      // A union member the snapshot does not carry would otherwise become a node.
      if (g.hasNode(member)) g.setEdge(member, key)
    }
    for (const childId of anchor.children) {
      g.setEdge(key, childId)
    }
  }

  dagre.layout(g)

  // Anchors are scaffolding: they are never positioned, only people are.
  return new Map(people.map((person) => [person.id, g.node(person.id).y - NODE_H / 2]))
}

/**
 * People joined by `matesOf`, grouped and strung out as rows.
 *
 * Each walk starts at an end of a row and takes the least-partnered mate first,
 * so someone with two unions is emitted *between* their partners rather than at
 * one end. Three or more unions cannot all be adjacent — they still come out
 * interior, which is the best the row allows.
 *
 * `leftToRight` settles every choice the partnerships leave open, so a row that
 * is already laid out is walked back in the order it stands in.
 */
function strungOut(ids: string[], matesOf: MatesOf, leftToRight: Order): string[][] {
  const degree = (id: string) => matesOf(id).length

  const seen = new Set<string>()
  const rows: string[][] = []

  for (const start of [...ids].sort((l, r) => degree(l) - degree(r) || leftToRight(l, r))) {
    if (seen.has(start)) continue

    const row: string[] = []
    const stack = [start]
    while (stack.length) {
      const current = stack.pop()
      if (current === undefined || seen.has(current)) continue
      seen.add(current)
      row.push(current)
      // Pushed most-partnered and rightmost first, so the least-partnered,
      // leftmost mate is popped first.
      for (const mate of [...matesOf(current)].sort((l, r) => degree(r) - degree(l) || leftToRight(r, l))) {
        if (!seen.has(mate)) stack.push(mate)
      }
    }
    rows.push(row)
  }
  return rows
}

/**
 * Stand two families next to each other where a marriage joins them.
 *
 * A couple hangs under one partner's parents; the other partner's parents are in
 * some other strip, and the line home to them is as long as whatever stands in
 * between. So the two strips are made neighbours, everything on the way down to
 * the couple is moved to the end of its sibling row that faces the other family,
 * and the couple is turned so each partner is on their own family's side:
 *
 *     his parents              her parents
 *      ┌───┴────┬───────┐     ┌────┴───┐
 *     son      son    groom ═ bride   daughter  daughter
 *
 * This overrides the order siblings and trees stand in on the canvas, and it is
 * the only thing that does: who married whom is in the tree, and where they
 * happen to stand is not.
 *
 * Best effort. A family can have a neighbour on each side and no more, so the
 * first two marriages to ask for a place get one each, and a later one is left
 * where it stands rather than undoing them.
 */
function joinFamilies(
  roots: Household[],
  seams: Seam[],
  turn: (household: Household, member: string, side: Side) => void,
): void {
  /** Households an earlier seam has given a place, moved or not, which a later one must leave there. */
  const settled = new Set<Household>()
  /** Which of a household's sides an earlier seam has already turned toward another family. */
  const facing = new Map<Household, Set<Side>>()
  const turned = new Set<Household>()

  const faces = (household: Household, side: Side) => facing.get(household)?.has(side) ?? false
  const face = (household: Household, side: Side) => {
    const sides = facing.get(household)
    if (sides) sides.add(side)
    else facing.set(household, new Set([side]))
  }

  const siblingsOf = (household: Household): Household[] => {
    for (const siblings of household.hangs?.under.groups.values() ?? []) {
      if (siblings.includes(household)) return siblings
    }
    return roots
  }

  /** Everything from a household up to the top of its tree, itself first. */
  const lineOf = (household: Household): Household[] => {
    const line = [household]
    for (let up = household.hangs?.under; up; up = up.hangs?.under) line.push(up)
    return line
  }

  /** As far toward one end of its sibling row as the households already facing that way allow. */
  const pull = (household: Household, side: Side) => {
    if (settled.has(household)) return
    const siblings = siblingsOf(household)
    siblings.splice(siblings.indexOf(household), 1)

    let to = side === 'left' ? 0 : siblings.length
    if (side === 'left') while (to < siblings.length && faces(siblings[to], side)) to++
    else while (to > 0 && faces(siblings[to - 1], side)) to--
    siblings.splice(to, 0, household)

    settled.add(household)
    face(household, side)
  }

  for (const { household, partner, family } of seams) {
    const mine = lineOf(household)
    const theirs = lineOf(family)
    // Marrying back into one's own line: the other family is already overhead.
    if (mine.includes(family)) continue

    while (mine.length > 1 && theirs.length > 1 && mine.at(-1) === theirs.at(-1)) {
      mine.pop()
      theirs.pop()
    }
    // The two strips to bring together, and everything below each on the way to the couple.
    const [here, there] = [mine.pop(), theirs.pop()]
    if (!here || !there || here === there) continue

    const siblings = siblingsOf(here)
    // Hanging off two different marriages of one person: their order follows the row above.
    if (siblings !== siblingsOf(there)) continue

    // Whichever of the two strips is still free to move goes and stands against
    // the other, on the side it is already on if that side is free, and on the
    // far side if another family got there first — which is how a family that
    // married into two others ends up between them.
    const freeSideOf = (household: Household, preferred: Side): Side | null => {
      if (!faces(household, preferred)) return preferred
      return faces(household, across(preferred)) ? null : across(preferred)
    }
    const standBeside = (mover: Household, fixed: Household, side: Side) => {
      siblings.splice(siblings.indexOf(mover), 1)
      siblings.splice(siblings.indexOf(fixed) + (side === 'left' ? 0 : 1), 0, mover)
    }

    // Which side of the couple's own family the other one is on.
    let side: Side = siblings.indexOf(there) < siblings.indexOf(here) ? 'left' : 'right'
    if (!settled.has(there)) {
      const free = freeSideOf(here, side)
      if (free) {
        side = free
        standBeside(there, here, side)
      }
    } else if (!settled.has(here)) {
      const free = freeSideOf(there, across(side))
      if (free) {
        side = across(free)
        standBeside(here, there, free)
      }
    }
    settled.add(here)
    settled.add(there)
    face(here, side)
    face(there, across(side))

    for (const below of mine) pull(below, side)
    for (const below of theirs) pull(below, across(side))

    // Each partner on their own family's side. Once: a second seam through the
    // same row must not turn it back.
    if (turned.has(household)) continue
    turned.add(household)
    turn(household, partner, side)
  }
}

/**
 * Where each member of a row stands, measured from the first: shoulder to
 * shoulder, except where that would hide a marker.
 */
function abreast(members: string[], matesOf: MatesOf): number[] {
  const at: number[] = []
  members.forEach((_, i) => {
    at[i] = i === 0 ? 0 : at[i - 1] + PITCH
    stepClear(at, members, matesOf, i, 1)
  })
  return at
}

/**
 * Step one member of a row further out, until none of their markers is under
 * somebody else.
 *
 * A marker is drawn midway between its two people. With three partners, one of
 * them stands two places from the person they married, and midway between those
 * two is exactly where the partner in between is standing — the marker would sit
 * under that partner and read as theirs. One more place further out and it falls
 * in a gap instead.
 *
 * `outward` is the way this member steps: 1 for rightward, away from mates on
 * their left, and -1 for the mirror image.
 */
function stepClear(at: number[], members: string[], matesOf: MatesOf, i: number, outward: 1 | -1): void {
  for (let mate = i - 2 * outward; mate >= 0 && mate < members.length; mate -= outward) {
    if (!matesOf(members[i]).includes(members[mate])) continue
    for (let between = mate + outward; between !== i; between += outward) {
      if (Math.abs((at[mate] + at[i]) / 2 - at[between]) < PITCH / 2) {
        at[i] = 2 * at[between] + outward * PITCH - at[mate]
      }
    }
  }
}

/**
 * The member a household is placed by: the one whose parents it hangs under.
 * At the top of a tree nobody is, and the first member stands in.
 */
const placedBy = (household: Household) => household.hangs?.by ?? household.members[0]

/** Where a member's box is centred, measured from the left of their household's strip. */
const centreIn = (household: Household, id: string) => household.at[household.members.indexOf(id)] + NODE_W / 2

const hasChildren = (household: Household) => household.groups.size > 0

/** Two childless siblings stand close; a strip holding a family is set apart from its neighbours. */
const gapBetween = (l: Household, r: Household) => (hasChildren(l) || hasChildren(r) ? BRANCH_GAP : SIBLING_GAP)

/** The children of one anchor, as a block: where it is, and what its line has to reach. */
interface SiblingGroup {
  siblings: Household[]
  /** Which members of the row above are its parents, as places in that row. */
  parents: number[]
  /** Where each sibling's strip starts, from the left of the block. */
  starts: number[]
  width: number
  /** The centres of the first and the last sibling themselves, from the left of the block. */
  first: number
  last: number
  /** Where the block starts, among the other groups under the same row. */
  left: number
}

/**
 * Work out the strip a household needs, and where its row and its children's
 * strips sit inside it. Bottom-up: a strip's width is only known once its
 * children's are.
 */
function measure(household: Household, matesOf: MatesOf): void {
  const { members } = household
  const at = [...household.at]
  const centreOf = (member: number) => at[member] + NODE_W / 2
  const markerOf = (group: SiblingGroup) =>
    group.parents.reduce((total, parent) => total + centreOf(parent), 0) / group.parents.length
  // Midway between the first and the last sibling themselves, not their strips:
  // a sibling's spouse and children are not part of the group the trunk reaches.
  const middleOf = (group: SiblingGroup) => group.left + (group.first + group.last) / 2

  const groups = [...household.groups].map(([anchor, siblings]): SiblingGroup => {
    for (const sibling of siblings) measure(sibling, matesOf)

    // Siblings shoulder to shoulder, each in a strip of their own.
    let width = 0
    const starts = siblings.map((sibling, i) => {
      if (i > 0) width += gapBetween(siblings[i - 1], sibling)
      const start = width
      width += sibling.width
      return start
    })
    const siblingAt = (i: number) => starts[i] + centreIn(siblings[i], placedBy(siblings[i]))

    return {
      siblings,
      parents: anchor.members.map((id) => members.indexOf(id)).filter((i) => i >= 0),
      starts,
      width,
      first: siblingAt(0),
      last: siblingAt(siblings.length - 1),
      left: 0,
    }
  })
  // In the order their markers fall along the row.
  groups.sort((l, r) => markerOf(l) - markerOf(r))

  // The groups side by side. Narrow ones are set as far apart as their markers
  // are, so that two half-siblings each stand straight under their own parents
  // rather than a few pixels to one side.
  groups.forEach((group, i) => {
    if (i === 0) return
    const before = groups[i - 1]
    const shoulderToShoulder = before.left + before.width + gapBetween(before.siblings.at(-1)!, group.siblings[0])
    const inStep = middleOf(before) + markerOf(group) - markerOf(before) - (group.first + group.last) / 2
    group.left = Math.max(shoulderToShoulder, inStep)
  })

  if (groups.length > 0) {
    // Every marker's trunk turns at the same height, so a marker that stands over
    // the group next door has its line run along that group's: one line on the
    // canvas, and nothing to say whose children are whose. Each marker is kept
    // between its neighbours' nearest children instead.
    const leftmostFor = (g: number) => (g === 0 ? -Infinity : groups[g - 1].left + groups[g - 1].last + CLEARANCE)
    const rightmostFor = (g: number) =>
      g === groups.length - 1 ? Infinity : groups[g + 1].left + groups[g + 1].first - CLEARANCE

    // The group the rest of the row is placed around: the middle one, or the
    // nearest to it whose parents stand side by side. Parents with someone
    // between them cannot be moved without moving that person's marker too.
    const middle = Math.floor((groups.length - 1) / 2)
    const sideBySide = (group: SiblingGroup) => Math.max(...group.parents) - Math.min(...group.parents) <= 1
    const pivot =
      groups
        .map((_, g) => g)
        .sort((l, r) => Math.abs(l - middle) - Math.abs(r - middle))
        .find((g) => sideBySide(groups[g])) ?? middle

    // First, the whole row as it stands: over the middle of its groups, as near
    // as keeping every marker in bounds allows.
    const wishes = groups.map((group) => middleOf(group) - markerOf(group))
    const least = Math.max(...groups.map((group, g) => leftmostFor(g) - markerOf(group)))
    const most = Math.min(...groups.map((group, g) => rightmostFor(g) - markerOf(group)))
    const shift =
      least <= most
        ? Math.min(most, Math.max(least, wishes.reduce((total, wish) => total + wish, 0) / wishes.length))
        : wishes[pivot]
    at.forEach((x, i) => (at[i] = x + shift))

    // Then, where no place for the row keeps them all in bounds — three
    // marriages, and a middle family wider than the row — the partners either
    // side step outward, one at a time, until their markers are clear. A marker
    // is midway between its pair, so a partner moves twice as far as their
    // marker has to. Where the row already fits, this moves nobody.
    //
    // Best effort past three marriages: a partner is only ever moved away from
    // the pivot, so a marker with a bound on both sides can be left over one.
    const stepOut = (i: number, outward: 1 | -1) => {
      at[i] = at[i - outward] + outward * PITCH
      groups.forEach((group, g) => {
        const outermost = outward > 0 ? Math.max(...group.parents) : Math.min(...group.parents)
        if (outermost !== i) return

        const bound = outward > 0 ? leftmostFor(g) : rightmostFor(g)
        const others = group.parents.filter((parent) => parent !== i)
        const needed =
          group.parents.length * bound - others.reduce((total, parent) => total + centreOf(parent), 0) - NODE_W / 2
        at[i] = outward > 0 ? Math.max(at[i], needed) : Math.min(at[i], needed)
      })
      stepClear(at, members, matesOf, i, outward)
    }
    for (let i = Math.max(...groups[pivot].parents) + 1; i < members.length; i++) stepOut(i, 1)
    for (let i = Math.min(...groups[pivot].parents) - 1; i >= 0; i--) stepOut(i, -1)
  }

  const stripLeft = Math.min(0, ...at)
  const stripRight = Math.max(...at.map((x) => x + NODE_W), ...groups.map((group) => group.left + group.width))

  household.width = stripRight - stripLeft
  household.at = at.map((x) => x - stripLeft)
  for (const group of groups) {
    group.siblings.forEach((sibling, i) => {
      sibling.offset = group.left + group.starts[i] - stripLeft
    })
  }
}
