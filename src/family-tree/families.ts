import { anchorsOf } from './anchors'
import { nameInSentence } from './candidacy'
import type { FamilyGraph } from './familyGraph'
import { NODE_H, NODE_W } from './types'

/**
 * Families: one or two recorded parents and the children they share, and the
 * ones at the bottom of a tree that the canvas steps through.
 *
 * A tree of any size is wider than a phone, and the part of it read most is its
 * bottom: one couple and their children, then the next couple and theirs. The
 * canvas frames those one at a time, and everything it needs to know to do that
 * is asked here.
 *
 * Every function is a pure question to a FamilyGraph. Nothing is stored and
 * nothing is sent: which family a viewer is looking at is canvas chrome, never a
 * fact about the tree.
 *
 * A family is a sibling group, and which children hang off which parents is
 * already decided once, by ./anchors — on the couple's union where one is
 * recorded, on the parent set where it is not. This file reads that and never
 * groups children a second way.
 *
 * Four judgements live in this file and nowhere else:
 *
 *  - *A family is two generations, never fewer.* A couple with no children is
 *    not one, and neither is a person joined to nobody.
 *  - *Bottom* means no child of the family has a recorded child. A child's
 *    partner does not change that. So a childless brother or sister of someone
 *    who has children is in no bottom family, deliberately: the stops keep to
 *    the last generation and are reached again only by going up.
 *  - *Who belongs* is the parents and the children. Not a child's partner — the
 *    same line ./highlight draws round an immediate family.
 *  - *Home* is the family a tree opens on for someone who has marked
 *    themselves: the one they head (the furthest left, if they head several),
 *    or failing that the one they were born into.
 *
 * Nothing here walks further than one step from a person, so a cycle in the
 * parentage cannot hang it.
 */

export interface Family {
  /**
   * Its parents, as one spelling of the set. Not a position in a list and not a
   * union's id: the first moves when someone is dragged, and the second appears
   * the day two co-parents are recorded as married. Neither changes whose
   * family this is.
   */
  id: string
  /** One or two people (more only mid-edit), left to right as they stand. */
  parents: string[]
  /** At least one, left to right as they stand. */
  children: string[]
}

/** Where a family stands on the canvas, in the tree's own coordinates. */
export interface FamilyBox {
  x: number
  y: number
  width: number
  height: number
}

/** A person as the parents note names them. */
export interface NotedPerson {
  id: string
  /** As a sentence would say it, the unnamed included. */
  name: string
}

/** One line of the parents note: whose child one parent of a family is. */
export interface ParentLine {
  parent: NotedPerson
  /** The parent's own parents, left to right as they stand. Never empty. */
  childOf: NotedPerson[]
  /** The family that is: where pressing either of those names goes. */
  familyId: string
}

/** The one spelling of a set of parents. */
const identityOf = (parents: string[]) => [...parents].sort().join('+')

/** Where something stands on the canvas, and where it was recorded among its fellows. */
interface Standing {
  x: number
  y: number
  recorded: number
}

/** Left to right, the higher of two in one column first, and the order recorded after that. */
const leftToRight = (a: Standing, b: Standing) => a.x - b.x || a.y - b.y || a.recorded - b.recorded

/**
 * People in the order they stand on the canvas: left to right, the higher of
 * two in one column first, and the order recorded after that. Off the tree's
 * committed positions, so a drag in flight reorders nothing.
 *
 * Exported for the quiz (./quiz), which lists people "in canvas order" by this
 * same rule rather than a second one.
 */
export function asTheyStand(graph: FamilyGraph, ids: string[]): string[] {
  return ids
    .map((id, recorded) => ({ id, recorded, x: graph.person(id)?.x ?? 0, y: graph.person(id)?.y ?? 0 }))
    .sort(leftToRight)
    .map((entry) => entry.id)
}

/**
 * Every family in the tree, in the order recorded.
 *
 * An anchor with at least one child is a family; the empty anchor ./anchors
 * gives a childless couple is not.
 */
export function familiesOf(graph: FamilyGraph): Family[] {
  const families: Family[] = []
  for (const anchor of anchorsOf(graph).values()) {
    if (anchor.children.length === 0) continue
    families.push({
      id: identityOf(anchor.members),
      parents: asTheyStand(graph, anchor.members),
      children: asTheyStand(graph, anchor.children),
    })
  }
  return families
}

/** The family with these parents, or null when they no longer head one. */
export function familyById(graph: FamilyGraph, familyId: string): Family | null {
  return familiesOf(graph).find((family) => family.id === familyId) ?? null
}

/** The family this person is a child of, or null with no recorded parent. */
export function familyOfChild(graph: FamilyGraph, personId: string): Family | null {
  return familiesOf(graph).find((family) => family.children.includes(personId)) ?? null
}

/**
 * The family a tree opens on for someone who has marked themselves: the
 * household they head, or failing that the one they were born into.
 *
 * With children by more than one partner, the one standing furthest left (by
 * its box, then the higher of two, then the order recorded), so the choice
 * stays put however the families were recorded. Null for someone with neither
 * a child nor a parent recorded: there is nobody to frame them with.
 */
export function homeFamilyOf(graph: FamilyGraph, personId: string): Family | null {
  const headed = familiesOf(graph)
    .filter((family) => family.parents.includes(personId))
    .map((family, recorded) => ({ family, recorded, ...familyBox(graph, family) }))
    .sort(leftToRight)
  return headed[0]?.family ?? familyOfChild(graph, personId)
}

/**
 * The families the arrows stop at, left to right.
 *
 * Ordered by where the children stand — the midpoint between the leftmost and
 * the rightmost of them — because the children are what a reader is following
 * along the bottom of the tree. Two families at the same midpoint are taken
 * top first, and two that tie on that too in the order recorded, so the order
 * never depends on chance.
 */
export function bottomFamiliesOf(graph: FamilyGraph): Family[] {
  return familiesOf(graph)
    .filter((family) => family.children.every((childId) => graph.childrenOf(childId).length === 0))
    .map((family, recorded) => {
      const xs = family.children.map((childId) => graph.person(childId)?.x ?? 0)
      return {
        family,
        recorded,
        middle: (Math.min(...xs) + Math.max(...xs)) / 2,
        top: familyBox(graph, family).y,
      }
    })
    .sort((a, b) => a.middle - b.middle || a.top - b.top || a.recorded - b.recorded)
    .map((entry) => entry.family)
}

/** Who is lit for a family: its parents and its children, and nobody else. */
export function familyMembers(family: Family): Set<string> {
  return new Set([...family.parents, ...family.children])
}

/**
 * The box a family occupies: the smallest one holding every member's box, from
 * the tree's committed positions and the fixed size of a person box.
 */
export function familyBox(graph: FamilyGraph, family: Family): FamilyBox {
  const people = [...familyMembers(family)].map((id) => graph.person(id)).filter((p) => p !== undefined)
  const left = Math.min(...people.map((p) => p.x))
  const top = Math.min(...people.map((p) => p.y))
  const right = Math.max(...people.map((p) => p.x + NODE_W))
  const bottom = Math.max(...people.map((p) => p.y + NODE_H))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * What the parents note says for a family: one line per parent who has a
 * recorded parent of their own, in the order the parents stand.
 *
 * A parent with nobody recorded above them gets no line — the note never says
 * "unknown" — so a family whose parents are both at the top of the tree gets no
 * lines at all, and then there is no note.
 */
export function parentsNoteOf(graph: FamilyGraph, family: Family): ParentLine[] {
  const families = familiesOf(graph)
  const noted = (id: string): NotedPerson => ({ id, name: nameInSentence(graph.person(id)?.name ?? '') })

  const lines: ParentLine[] = []
  for (const parentId of family.parents) {
    const above = families.find((candidate) => candidate.children.includes(parentId))
    if (!above) continue
    lines.push({ parent: noted(parentId), childOf: above.parents.map(noted), familyId: above.id })
  }
  return lines
}

/** "Maya", "Maya and Miguel", "Maya, Miguel and Pia". */
export function inWords(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** A line of the note as one sentence: "Mona, child of Maya and Miguel". */
export function parentLineText(line: ParentLine): string {
  return `${line.parent.name}, child of ${inWords(line.childOf.map((person) => person.name))}`
}

/**
 * A family in words, for whoever cannot see which boxes lit up: "Mona and Dave,
 * parents of Kim and Sara".
 */
export function describeFamily(graph: FamilyGraph, family: Family): string {
  const named = (ids: string[]) => inWords(ids.map((id) => nameInSentence(graph.person(id)?.name ?? '')))
  const role = family.parents.length > 1 ? 'parents' : 'parent'
  return `${named(family.parents)}, ${role} of ${named(family.children)}`
}

/**
 * Where the arrows are standing, as the bar says it: "5 families" before the
 * first step, "2 of 5" once there is a place, and "above 2 of 5" while the
 * canvas is on a family reached by going up from it.
 *
 * `place` counts from one. It is null when there is none — nothing pressed yet,
 * or the family it named is no longer at the bottom of the tree.
 */
export function placeInWords(count: number, place: number | null, above: boolean): string {
  if (place === null) return count === 1 ? '1 family' : `${count} families`
  return `${above ? 'above ' : ''}${place} of ${count}`
}
