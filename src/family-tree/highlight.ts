import type { FamilyGraph } from './familyGraph'
import { SEXES, sexOf } from './sex'

/**
 * Which of a person's relatives the canvas lights up, and who that leaves dim.
 *
 * A tree of any size is a wall of boxes: the question "who belongs to whom" is
 * the one it answers worst. So a selected person can put one of a few readings
 * over the canvas — their immediate family, or one side of their family — and
 * everyone outside it fades back.
 *
 * Every function here is a pure question to a FamilyGraph and an answer as a set
 * of ids. Nothing is stored, nothing is sent: a highlight is one viewer's way of
 * looking at the tree for a moment, never a fact about the family, so it reaches
 * neither the Tree nor the collaborators sharing it.
 *
 * Two judgements live in this file and nowhere else:
 *
 *  - *Immediate family* stops at one step out — parents, partners, children,
 *    siblings. Not grandparents, not cousins, not a child's partner.
 *  - *A side* is a parent's whole line: that parent and their ancestors,
 *    everyone descended from any of them, and the people those blood relatives
 *    partnered with. Partners are taken one step only. That is what makes an
 *    aunt's husband part of Mom's side; it also, deliberately, makes Dad part of
 *    Mom's side, since he is her partner. Both come from the same rule, and the
 *    alternative — special-casing the other parent out — would read as the
 *    canvas disagreeing with itself about who is in-law and who is not.
 */

export type HighlightChoice =
  | { kind: 'immediate' }
  | { kind: 'side'; parentId: string }

export interface HighlightOption {
  /** Stable across renders, and the hook the panel and its specs key on. */
  id: string
  label: string
  choice: HighlightChoice
}

/** The id of the option a choice belongs to, so the panel can match the two. */
export function optionIdOf(choice: HighlightChoice): string {
  return choice.kind === 'immediate' ? 'immediate' : `side:${choice.parentId}`
}

/**
 * What this person can be asked about: immediate family, then one option per
 * recorded parent — at most two, per MAX_RECORDED_PARENTS.
 *
 * A side is labelled off the parent's sex where it is recorded, and off their
 * name where it is not. Both parents sharing a sex falls back to names too: two
 * options both reading "Mom's side" would be a worse answer than either name.
 * Nobody the tree does not carry is offered anything.
 */
export function highlightOptionsFor(graph: FamilyGraph, personId: string): HighlightOption[] {
  if (!graph.person(personId)) return []

  const options: HighlightOption[] = [
    { id: 'immediate', label: 'Immediate family', choice: { kind: 'immediate' } },
  ]

  const parents = graph.parentsOf(personId)
  // Through sexOf, not straight off the person: people arrive from the shared
  // Y.Doc without passing the wire normalizer, so a value a newer client wrote is
  // a value this lookup has never heard of. Unrecorded is the safe reading, and a
  // raw index here would be undefined and take the canvas down.
  const roleOf = (parentId: string) => SEXES[sexOf(graph.person(parentId)?.sex)].parent

  for (const parentId of parents) {
    const parent = graph.person(parentId)
    const role = roleOf(parentId)
    // A role only names a parent while it tells them apart: two parents of the
    // same sex would both read "Mom's side", so both go by name instead. An
    // unrecorded parent has no role to use and is named on their own — the other
    // parent keeps theirs, since one known half is still worth saying.
    const shared = parents.some((otherId) => otherId !== parentId && roleOf(otherId) === role)
    const label = role && !shared ? `${role}'s side` : `${parent?.name ?? 'Unknown'}'s side`
    options.push({ id: optionIdOf({ kind: 'side', parentId }), label, choice: { kind: 'side', parentId } })
  }

  return options
}

/** Who stays lit for this choice. Everyone else on the canvas dims. */
export function highlightedIds(graph: FamilyGraph, personId: string, choice: HighlightChoice): Set<string> {
  if (choice.kind === 'immediate') return immediateFamilyOf(graph, personId)

  const side = sideOf(graph, choice.parentId)
  // Whoever is selected is never dimmed, whatever the traversal says. They are
  // already in the set as a descendant of the parent — unless the parentage
  // changed under a live highlight, which is exactly when it matters.
  if (side.size > 0 && graph.person(personId)) side.add(personId)
  return side
}

/**
 * The household, one step out: this person, their parents, their partners, their
 * children, and their siblings.
 *
 * Siblings are the children of this person's parents, so a half-sibling counts —
 * they are as immediate as a full one. A parent's partner who is not a parent is
 * not: the step-relations the graph can describe are a reading of their own, and
 * this is the one every family means by "immediate".
 */
export function immediateFamilyOf(graph: FamilyGraph, personId: string): Set<string> {
  const lit = new Set<string>()
  if (!graph.person(personId)) return lit

  lit.add(personId)
  for (const partnerId of graph.partnersOf(personId)) lit.add(partnerId)
  for (const childId of graph.childrenOf(personId)) lit.add(childId)
  for (const parentId of graph.parentsOf(personId)) {
    lit.add(parentId)
    for (const siblingId of graph.childrenOf(parentId)) lit.add(siblingId)
  }
  return lit
}

/**
 * Everyone on one parent's side: that parent, their ancestors, everyone
 * descended from any of those, and the partners of all of them.
 *
 * Blood first, partners after, and never partners of partners — that second walk
 * would cross into the other side through the couple at the top and come back
 * with the whole tree.
 */
export function sideOf(graph: FamilyGraph, parentId: string): Set<string> {
  if (!graph.person(parentId)) return new Set()

  const blood = new Set<string>()
  for (const ancestorId of graph.ancestorsOf(parentId).keys()) {
    for (const descendantId of graph.descendantsOf(ancestorId).keys()) blood.add(descendantId)
  }

  const lit = new Set(blood)
  for (const memberId of blood) {
    for (const partnerId of graph.partnersOf(memberId)) lit.add(partnerId)
  }
  return lit
}
