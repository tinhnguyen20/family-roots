import type { EdgeKind, RelationEdge } from './types'

/**
 * The partnership vocabulary of a Tree, and its one extension point.
 *
 * Adding a kind of partnership is an entry in UNION_KINDS and nothing else: the
 * picker lists it, the canvas styles it, and the server stores the string
 * without knowing what it means. No migration, no server deploy, no call site
 * that branches on the set.
 *
 * The set is deliberately small. A Tree records lineage and the partnerships
 * lineage runs through, so the vocabulary is marriage and the marriage that
 * ended — not every arrangement two people might be in. Every kind here implies
 * raising children together, which is why nothing asks a union whether it does.
 *
 * `dash` is the SVG stroke pattern for the canvas; '' draws solid. `phrase` is
 * what a person's entry writes in front of the partner's name — spelled out per
 * kind rather than built from the label, because "to" is not the word every
 * kind would take.
 */
export const UNION_KINDS = {
  marriage: { label: 'Married', phrase: 'Married to', short: 'married', dash: '' },
  formerMarriage: {
    label: 'Previously married',
    phrase: 'Previously married to',
    short: 'divorced',
    dash: '6 4',
  },
} as const

export type UnionKind = keyof typeof UNION_KINDS

export const DEFAULT_UNION_KIND: UnionKind = 'marriage'

/** Every kind, in the order the picker offers them. */
export const UNION_KIND_LIST = Object.keys(UNION_KINDS) as UnionKind[]

/**
 * A kind this client does not know is read as the default rather than rejected.
 * Two ways one arrives: a newer client wrote a kind this bundle has not heard of
 * (collaborators share one Y.Doc across versions, and the server stores the
 * string opaquely), or the kind was retired — `partnership` and `engagement`
 * were, and persisted edges still say so. Either way the couple renders as
 * married rather than blank, which is the weaker claim of the two.
 */
export function unionKindOf(raw: string | null | undefined): UnionKind {
  // hasOwnProperty, not `in`: `in` walks the prototype chain, so 'toString' and
  // 'constructor' would pass the guard and be carried around as a UnionKind.
  return raw !== null && raw !== undefined && Object.hasOwn(UNION_KINDS, raw)
    ? (raw as UnionKind)
    : DEFAULT_UNION_KIND
}

/**
 * How many parents a person may have recorded.
 *
 * Two, because everything downstream reads parentage as a couple: a child's
 * union is the one both its parents are in, the descendants list names the
 * *other* parent, and the layout places a child under a pair. A third parent
 * would have no reading in any of them, so it is declined at the session rather
 * than stored and rendered as whichever two came first.
 *
 * Step-parents are not a third parent: they are a partner of a parent, which
 * the graph already reports without an edge of their own.
 */
export const MAX_RECORDED_PARENTS = 2

/** An edge with both endpoints known, as a transport is asked to create it. */
export interface NewEdge {
  from: string
  to: string
  kind: EdgeKind
  /** Only meaningful when kind is 'union'. */
  unionKind?: UnionKind
  since?: string
  until?: string
}

/** What a caller may change about an existing union. */
export interface UnionPatch {
  unionKind?: UnionKind
  since?: string
  until?: string
}

/** An edge as it arrives from the wire: the REST DTO, or a value in the Y.Doc. */
export interface RawEdge {
  id: string
  from: string
  to: string
  kind: string
  unionKind?: string | null
  since?: string | null
  until?: string | null
}

/**
 * The one place a wire edge becomes a domain edge.
 *
 * Both ingress points — the REST snapshot and the Yjs map — run through here,
 * so the rest of the app never sees a half-known edge. Two shapes it repairs:
 * `kind: 'spouse'`, which is what every edge written before unions existed says
 * (persisted Y.Doc blobs still carry it), and an unrecognised `unionKind`.
 */
export function normalizeEdge(raw: RawEdge): RelationEdge {
  if (raw.kind === 'parent') {
    return { id: raw.id, kind: 'parent', from: raw.from, to: raw.to }
  }
  return {
    id: raw.id,
    kind: 'union',
    from: raw.from,
    to: raw.to,
    unionKind: unionKindOf(raw.unionKind),
    ...(raw.since ? { since: raw.since } : {}),
    ...(raw.until ? { until: raw.until } : {}),
  }
}
