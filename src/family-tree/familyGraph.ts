import { UNION_KINDS, unionKindOf } from './relations'
import type { UnionKind } from './relations'
import type { PersonNode, RelationEdge } from './types'

/**
 * FamilyGraph answers every structural question about a Tree.
 *
 * Those questions used to be `.filter()` calls scattered across their callers —
 * parentsOf/spouseOf inside TreeSession, a kind check inside autoLayout, another
 * inside the Editor's edge builder — so nothing could ask anything harder than
 * "who are this person's parents" without writing a traversal on the spot.
 *
 * Build one from a snapshot and ask it instead:
 *
 *   parentsOf / childrenOf / partnersOf / siblingsOf   adjacency
 *   unionsOf / unionOfChild / childrenOfUnion   relationships, and who came out of them
 *   ancestorsOf / descendantsOf / mrca      traversal
 *   relationshipBetween                     what the traversal means
 *
 * Two facts about this interface that callers depend on:
 *
 *  - It is derived, immutable, and cheap: building it is O(V+E) and every query
 *    afterwards is an index lookup, except the traversals — ancestorsOf,
 *    descendantsOf, mrca, relationshipBetween — which walk from their
 *    arguments. Build it once per snapshot and throw it away when the snapshot
 *    changes; never hold one across an edit.
 *  - Which union a child belongs to is derived, not stored: it is the union both
 *    of the child's parents belong to. Callers ask unionOfChild and never learn
 *    that, so storing it later changes this file and nothing else.
 *
 * Plain TypeScript: no React, no fetch, no TreeSession. Tests build one from
 * two arrays and ask it questions.
 */

/** A relationship, as the graph reports it. */
export interface Union {
  id: string
  /** Id-sorted, so a pair has one spelling however the underlying edge points. */
  members: [string, string]
  kind: UnionKind
  since?: string
  until?: string
}

/** How two people are related. `generations` counts steps, never sides. */
export type Kinship =
  | { kind: 'self' }
  | { kind: 'partner'; union: Union }
  | { kind: 'ancestor'; generations: number }
  | { kind: 'descendant'; generations: number }
  | { kind: 'sibling'; shared: 'full' | 'half' }
  | { kind: 'auntUncle'; generations: number }
  | { kind: 'nieceNephew'; generations: number }
  | { kind: 'cousin'; degree: number; removed: number }
  | { kind: 'stepParent' }
  | { kind: 'stepChild' }
  | { kind: 'stepSibling' }
  | { kind: 'unrelated' }

/** The common ancestry of two people, nearest first. */
export interface Mrca {
  /** Every ancestor tied for nearest — two grandparents both qualify for siblings. */
  ancestors: string[]
  /** Generations up from the first argument, and from the second. */
  depthA: number
  depthB: number
}

function pair(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a]
}

/**
 * The member of a union who is not this person.
 *
 * Exported because a caller holding a Union — the partners list, the add-child
 * picker — needs the other member *and* the union's id, which partnersOf drops.
 */
export function partnerIn(union: Union, personId: string): string {
  return union.members[0] === personId ? union.members[1] : union.members[0]
}

function push(index: Map<string, string[]>, key: string, value: string): void {
  const list = index.get(key)
  if (!list) index.set(key, [value])
  else if (!list.includes(value)) list.push(value)
}

export class FamilyGraph {
  private readonly byId = new Map<string, PersonNode>()
  private readonly order: PersonNode[] = []

  private readonly parents = new Map<string, string[]>()
  private readonly children = new Map<string, string[]>()

  private readonly unions: Union[] = []
  private readonly unionById = new Map<string, Union>()
  private readonly unionsByPerson = new Map<string, Union[]>()

  constructor(persons: PersonNode[], edges: RelationEdge[]) {
    for (const person of persons) {
      if (this.byId.has(person.id)) continue
      this.byId.set(person.id, person)
      this.order.push(person)
    }

    for (const edge of edges) {
      // An edge with an endpoint the snapshot does not carry is not a fact yet.
      if (!this.byId.has(edge.from) || !this.byId.has(edge.to)) continue

      if (edge.kind === 'parent') {
        if (edge.from === edge.to) continue
        push(this.parents, edge.to, edge.from)
        push(this.children, edge.from, edge.to)
        continue
      }

      if (edge.from === edge.to) continue
      const union: Union = {
        id: edge.id,
        members: pair(edge.from, edge.to),
        // Defensive: edges are normalized at ingress, but a graph can also be
        // built straight from a fixture or a test array.
        kind: unionKindOf(edge.unionKind),
        ...(edge.since ? { since: edge.since } : {}),
        ...(edge.until ? { until: edge.until } : {}),
      }
      if (this.unionById.has(union.id)) continue
      this.unions.push(union)
      this.unionById.set(union.id, union)
      for (const member of union.members) {
        const list = this.unionsByPerson.get(member)
        if (list) list.push(union)
        else this.unionsByPerson.set(member, [union])
      }
    }
  }

  // ── Adjacency ───────────────────────────────────────────────────

  people(): PersonNode[] {
    return this.order
  }

  person(personId: string): PersonNode | undefined {
    return this.byId.get(personId)
  }

  parentsOf(personId: string): string[] {
    return this.parents.get(personId) ?? []
  }

  childrenOf(personId: string): string[] {
    return this.children.get(personId) ?? []
  }

  /** Everyone this person is in a union with, in the order the unions were recorded. */
  partnersOf(personId: string): string[] {
    return this.unionsOf(personId).map((union) => partnerIn(union, personId))
  }

  /**
   * Everyone who shares a recorded parent with this person, each listed once.
   *
   * One shared parent is enough: this is who a family would call a brother or
   * sister, and relationshipBetween is still where full is told from half.
   * Nobody is a sibling of someone with no recorded parent — being entered side
   * by side is not a fact about two people.
   */
  siblingsOf(personId: string): string[] {
    const siblings = new Set<string>()
    for (const parentId of this.parentsOf(personId)) {
      for (const childId of this.childrenOf(parentId)) {
        if (childId !== personId) siblings.add(childId)
      }
    }
    return [...siblings]
  }

  /** Every relationship in the tree, in the order they were recorded. */
  allUnions(): Union[] {
    return this.unions
  }

  union(unionId: string): Union | undefined {
    return this.unionById.get(unionId)
  }

  unionsOf(personId: string): Union[] {
    return this.unionsByPerson.get(personId) ?? []
  }

  // ── Unions and their children ───────────────────────────────────

  /**
   * The union both of this child's parents belong to, or null when the child has
   * fewer than two recorded parents, or when its parents are in no union.
   *
   * Derived by intersection: the child is not stored against a union. When one
   * pair holds more than one union, the earliest recorded wins.
   */
  unionOfChild(personId: string): Union | null {
    const parents = this.parentsOf(personId)
    if (parents.length < 2) return null
    const set = new Set(parents)
    return this.unions.find((u) => set.has(u.members[0]) && set.has(u.members[1])) ?? null
  }

  /** Children both members share. A child of only one member is not a child of the union. */
  childrenOfUnion(unionId: string): string[] {
    const union = this.unionById.get(unionId)
    if (!union) return []
    const [a, b] = union.members
    const shared = new Set(this.childrenOf(b))
    return this.childrenOf(a).filter((childId) => shared.has(childId))
  }

  // ── Traversal ───────────────────────────────────────────────────

  /**
   * Every ancestor of this person, mapped to the generations between them.
   * Includes the person at 0. A person reachable by two paths is reported at
   * the shorter one, and a cycle in the data terminates instead of hanging.
   */
  ancestorsOf(personId: string): Map<string, number> {
    const depths = new Map<string, number>()
    if (!this.byId.has(personId)) return depths

    depths.set(personId, 0)
    let frontier = [personId]
    let depth = 0

    while (frontier.length > 0) {
      depth++
      const next: string[] = []
      for (const current of frontier) {
        for (const parent of this.parentsOf(current)) {
          if (depths.has(parent)) continue
          depths.set(parent, depth)
          next.push(parent)
        }
      }
      frontier = next
    }
    return depths
  }

  /**
   * Every descendant of this person, mapped to the generations between them.
   * The mirror of ancestorsOf, and subject to the same rules: the person sits at
   * 0, someone reachable by two paths is reported at the shorter one, and a
   * cycle in the data terminates instead of hanging.
   *
   * Partners are not descendants: this walks parentage only, so the person a
   * child married is not in the answer.
   */
  descendantsOf(personId: string): Map<string, number> {
    const depths = new Map<string, number>()
    if (!this.byId.has(personId)) return depths

    depths.set(personId, 0)
    let frontier = [personId]
    let depth = 0

    while (frontier.length > 0) {
      depth++
      const next: string[] = []
      for (const current of frontier) {
        for (const child of this.childrenOf(current)) {
          if (depths.has(child)) continue
          depths.set(child, depth)
          next.push(child)
        }
      }
      frontier = next
    }
    return depths
  }

  /**
   * The most recent common ancestor of two people: the shared ancestor with the
   * fewest generations between them, breaking ties toward the more balanced
   * pair. Null when they share no ancestry.
   *
   * Union kind never affects this — ancestry is parentage only. Unions matter
   * for reporting the answer (`ancestors` collapses to one couple) and for
   * relationshipBetween, where they separate half from step.
   */
  mrca(a: string, b: string): Mrca | null {
    const up = this.ancestorsOf(a)
    const down = this.ancestorsOf(b)
    let best: Mrca | null = null

    for (const [personId, depthA] of up) {
      const depthB = down.get(personId)
      if (depthB === undefined) continue

      if (!best) {
        best = { ancestors: [personId], depthA, depthB }
        continue
      }

      const total = depthA + depthB
      const bestTotal = best.depthA + best.depthB
      if (total < bestTotal || (total === bestTotal && Math.max(depthA, depthB) < Math.max(best.depthA, best.depthB))) {
        best = { ancestors: [personId], depthA, depthB }
      } else if (depthA === best.depthA && depthB === best.depthB) {
        best.ancestors.push(personId)
      }
    }
    return best
  }

  /**
   * What b is to a: `relationshipBetween(child, parent)` is an ancestor.
   *
   * Blood relations are read off the mrca; step-relations are only consulted
   * when there is no blood tie. Every kind of union counts for them, because
   * every kind a Tree records is one people raise children across — a parent's
   * former spouse who is not your parent was your step-parent.
   */
  relationshipBetween(a: string, b: string): Kinship {
    if (!this.byId.has(a) || !this.byId.has(b)) return { kind: 'unrelated' }
    if (a === b) return { kind: 'self' }

    const union = this.unionsOf(a).find((u) => u.members.includes(b))
    if (union) return { kind: 'partner', union }

    const blood = this.mrca(a, b)
    if (blood) {
      const { depthA, depthB } = blood
      if (depthA === 0) return { kind: 'descendant', generations: depthB }
      if (depthB === 0) return { kind: 'ancestor', generations: depthA }

      if (depthA === 1 && depthB === 1) {
        const shared = new Set(this.parentsOf(b))
        const count = this.parentsOf(a).filter((p) => shared.has(p)).length
        return { kind: 'sibling', shared: count >= 2 ? 'full' : 'half' }
      }
      if (depthA === 1) return { kind: 'nieceNephew', generations: depthB - depthA }
      if (depthB === 1) return { kind: 'auntUncle', generations: depthA - depthB }

      return { kind: 'cousin', degree: Math.min(depthA, depthB) - 1, removed: Math.abs(depthA - depthB) }
    }

    if (this.isStepParent(b, a)) return { kind: 'stepParent' }
    if (this.isStepParent(a, b)) return { kind: 'stepChild' }
    if (this.sharesAStepParent(a, b)) return { kind: 'stepSibling' }

    return { kind: 'unrelated' }
  }

  /** A partner of a parent of the child, who is not a parent of the child. */
  private isStepParent(candidate: string, childId: string): boolean {
    const parents = this.parentsOf(childId)
    if (parents.includes(candidate)) return false
    return parents.some((parent) => this.partnersOf(parent).includes(candidate))
  }

  private sharesAStepParent(a: string, b: string): boolean {
    const theirs = new Set(this.parentsOf(b))
    return this.parentsOf(a).some((parent) =>
      this.partnersOf(parent).some((partner) => theirs.has(partner)),
    )
  }
}

// ── Putting a Kinship into words ──────────────────────────────────

const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']

function ordinal(n: number): string {
  return ORDINALS[n] ?? `${n}th`
}

function removedBy(n: number): string {
  if (n === 0) return ''
  if (n === 1) return ' once removed'
  if (n === 2) return ' twice removed'
  return ` ${n} times removed`
}

/** `great-`, `great-great-`, … for a relation n generations further out than the base. */
function greats(n: number): string {
  return 'great-'.repeat(Math.max(0, n))
}

export function describeKinship(kinship: Kinship): string {
  switch (kinship.kind) {
    case 'self':
      return 'the same person'
    case 'partner':
      return UNION_KINDS[kinship.union.kind].label.toLowerCase()
    case 'ancestor':
      if (kinship.generations === 1) return 'parent'
      return `${greats(kinship.generations - 2)}grandparent`
    case 'descendant':
      if (kinship.generations === 1) return 'child'
      return `${greats(kinship.generations - 2)}grandchild`
    case 'sibling':
      return kinship.shared === 'full' ? 'sibling' : 'half-sibling'
    case 'auntUncle':
      return `${greats(kinship.generations - 1)}aunt or uncle`
    case 'nieceNephew':
      return `${greats(kinship.generations - 1)}niece or nephew`
    case 'cousin':
      return `${ordinal(kinship.degree)} cousin${removedBy(kinship.removed)}`
    case 'stepParent':
      return 'step-parent'
    case 'stepChild':
      return 'step-child'
    case 'stepSibling':
      return 'step-sibling'
    case 'unrelated':
      return 'no recorded relation'
  }
}
