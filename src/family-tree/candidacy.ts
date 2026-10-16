import type { FamilyGraph } from './familyGraph'
import { MAX_RECORDED_PARENTS } from './relations'

/**
 * Who may be picked, out of the people already in a Tree, as somebody's parent
 * or child — and when they may not, why not.
 *
 * This is the one statement of which parentages a Tree can record. The session
 * asks it before it writes (TreeSession's runAddParent) and declines silently
 * when the answer is no; the editor asks it ahead of time, where the reason is
 * worth having, so it offers only what would be accepted: which chips a person
 * gets, who fades while a relative is being chosen, who the search offers, and
 * what a refused click says.
 *
 * One module answers all of those, so no two of them can disagree — which is the
 * bug this exists to prevent: a control that is offered, pressed, and does
 * nothing.
 *
 * Plain TypeScript: no React, no session, no fetch.
 */

/** The relative being chosen for the selected person. */
export type PickedRelative = 'parent' | 'child'

/**
 * Why somebody may not be picked.
 *
 *  - `missing`: one of the two people is not in the tree.
 *  - `self`:    nobody is their own parent or child.
 *  - `already`: that parentage is already recorded.
 *  - `loop`:    it would close ancestry into a loop — a parent picked from at or
 *               below the person, or a child picked from above them.
 *  - `full`:    whoever would be the child already has every parent a person
 *               may have recorded (see MAX_RECORDED_PARENTS).
 */
export type Refusal = 'missing' | 'self' | 'already' | 'loop' | 'full'

export type Candidacy = { ok: true } | { ok: false; reason: Refusal }

const OK: Candidacy = { ok: true }
const no = (reason: Refusal): Candidacy => ({ ok: false, reason })

/**
 * Whether `candidateId` may be recorded as `personId`'s parent or child.
 *
 * Whichever relative is being chosen, the question underneath is the same one —
 * may this parent be recorded for this child — so the two are put the right way
 * round first and asked once.
 */
export function candidacyOf(
  graph: FamilyGraph,
  personId: string,
  relative: PickedRelative,
  candidateId: string,
): Candidacy {
  return verdictOn(graph, personId, relative, candidateId, lineOf(graph, personId, relative))
}

/**
 * Everyone a relative cannot be picked from without closing ancestry into a
 * loop: for a parent, the person and everybody below them; for a child, the
 * person and everybody above. One walk answers it for every candidate, which
 * is why it is taken out of the question and handed in.
 */
function lineOf(graph: FamilyGraph, personId: string, relative: PickedRelative): ReadonlyMap<string, number> {
  return relative === 'parent' ? graph.descendantsOf(personId) : graph.ancestorsOf(personId)
}

function verdictOn(
  graph: FamilyGraph,
  personId: string,
  relative: PickedRelative,
  candidateId: string,
  line: ReadonlyMap<string, number>,
): Candidacy {
  if (!graph.person(personId) || !graph.person(candidateId)) return no('missing')
  if (personId === candidateId) return no('self')

  const parentId = relative === 'parent' ? candidateId : personId
  const childId = relative === 'parent' ? personId : candidateId

  const parents = graph.parentsOf(childId)
  if (parents.includes(parentId)) return no('already')
  // Ancestry has to stay acyclic: someone below the child cannot also be above
  // them.
  if (line.has(candidateId)) return no('loop')
  if (parents.length >= MAX_RECORDED_PARENTS) return no('full')

  return OK
}

/**
 * Whether this person may be given another parent at all — the question behind
 * offering ＋ parent, before anybody in particular is in mind. Someone who is
 * not in the tree is offered nothing.
 */
export function canAddParent(graph: FamilyGraph, personId: string): boolean {
  return graph.person(personId) !== undefined && graph.parentsOf(personId).length < MAX_RECORDED_PARENTS
}

/**
 * Everyone who may be picked as this person's parent or child. Empty when there
 * is nobody — a tree of one, or a person whose parents are both recorded — which
 * is what tells the editor that "existing" has nothing to offer.
 */
export function candidatesFor(graph: FamilyGraph, personId: string, relative: PickedRelative): Set<string> {
  const line = lineOf(graph, personId, relative)
  const candidates = new Set<string>()
  for (const candidate of graph.people()) {
    if (verdictOn(graph, personId, relative, candidate.id, line).ok) candidates.add(candidate.id)
  }
  return candidates
}

/**
 * A refusal as a sentence, for the note that says why a click recorded nothing.
 *
 * It names people rather than roles because the reader is looking at two boxes
 * with names on them. `person` is whoever the relative is being chosen for, and
 * `candidate` is whoever was picked.
 */
export function describeRefusal(
  reason: Refusal,
  relative: PickedRelative,
  names: { person: string; candidate: string },
): string {
  // The two put the right way round, the same way candidacyOf does it.
  const parent = relative === 'parent' ? names.candidate : names.person
  const child = relative === 'parent' ? names.person : names.candidate

  switch (reason) {
    case 'missing':
      return 'that person is no longer in the tree'
    case 'self':
      return `${names.person} cannot be their own ${relative}`
    case 'already':
      return `${names.candidate} is already ${names.person}’s ${relative}`
    case 'loop':
      return `${parent} descends from ${child}, so cannot be their parent`
    case 'full':
      return `${child} already has two parents`
  }
}

/** The two answers to "which parent?" or "which child?": someone new, or someone already here. */
export type ChoiceOption = 'new' | 'existing'

/** How a person is referred to in a sentence when nobody has named them yet. */
export function nameInSentence(name: string): string {
  return name.trim() || 'this person'
}

/**
 * What one half of the new/existing pair does, in full.
 *
 * The pair stands where ＋ parent or ＋ child stood, and once it does nothing on
 * screen says which relative it is about but its position. This is the label a
 * screen reader is given, so "new" is never just "new".
 */
export function describeOption(option: ChoiceOption, relative: PickedRelative, personName: string): string {
  const whose = `${nameInSentence(personName)}’s ${relative}`
  return option === 'new' ? `Add a new person as ${whose}` : `Choose someone already in the tree as ${whose}`
}
