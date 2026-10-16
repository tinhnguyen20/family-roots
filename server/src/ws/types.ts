export interface PersonNode {
  id: string
  name: string
  /** Other names this person goes by — nicknames, pet names, "also known as". */
  nicknames: string[]
  birth: string
  death: string
  notes: string
  photoUrl: string
  /**
   * '', 'female' or 'male' — a string here rather than a union, like unionKind:
   * the client owns the vocabulary and nothing on this side reads the value.
   */
  sex: string
  x: number
  y: number
}

export type EdgeKind = 'union' | 'parent'

/**
 * An edge as the Y.Doc and the WAL spell it.
 *
 * The server stores a union's kind and dates without interpreting them: which
 * kinds exist, what they mean and how they render is the client's business, so
 * this stays one flat shape rather than a discriminated pair.
 */
export interface RelationEdge {
  id: string
  from: string
  to: string
  kind: EdgeKind
  unionKind?: string
  since?: string
  until?: string
}

/** What may change about an existing union. */
export interface EdgePatch {
  unionKind?: string
  since?: string
  until?: string
}
