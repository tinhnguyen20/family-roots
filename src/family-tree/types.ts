import type { Role } from './permissions'
import type { UnionKind } from './relations'
import type { Sex } from './sex'

export type Route = 'landing' | 'create' | 'login' | 'forgot' | 'confirm' | 'reset' | 'dashboard' | 'editor'

export type EdgeKind = 'union' | 'parent'

export interface PersonNode {
  id: string
  name: string
  /** Other names this person goes by — nicknames, pet names, "also known as". */
  nicknames: string[]
  birth: string
  death: string
  notes: string
  photoUrl: string
  sex: Sex
  x: number
  y: number
}

/** A parent → child link. Direction is meaningful: `from` is the parent. */
export interface Parentage {
  id: string
  from: string
  to: string
  kind: 'parent'
}

/**
 * A partnership between two people — a marriage, or one that has ended.
 * Undirected: `from`/`to` are the pair, in no significant order.
 */
export interface UnionEdge {
  id: string
  from: string
  to: string
  kind: 'union'
  unionKind: UnionKind
  since?: string
  until?: string
}

export type RelationEdge = Parentage | UnionEdge

export interface Viewport {
  x: number
  y: number
  zoom: number
}

export interface TreeState {
  route: Route
  treeName: string
  treeId: string
  /** What the signed-in person may do here, or null until the tree has loaded. */
  role: Role | null
  /** The share screen is showing a tree made a moment ago, not one that was already there. */
  newTree: boolean
  /** The share dialog is open over the editor. */
  sharing: boolean
  /** The role a freshly minted invite link grants — not this person's own. */
  inviteRole: Role
  /** A freshly minted invite link is a quiz link. Off until someone turns it on. */
  inviteQuiz: boolean
  /**
   * This tree was opened by joining through a quiz link, and the quiz has not
   * ended. In memory only: a reload, another tree or leaving the editor drops it.
   */
  quizPending: boolean
  selectedId: string | null
  viewport?: Viewport
  nodes: PersonNode[]
  edges: RelationEdge[]
  /**
   * The tree's first snapshot has not come in: its read has not started yet, or
   * is under way. Until then there are no people, no role and no marks to go by.
   */
  loading: boolean
  error: string | null
  /**
   * The tree went while it was open here: deleted, or this person was removed
   * from it. Null while it is still theirs.
   */
  treeGone: 'deleted' | 'removed' | null
  /** Who is marked as whom, as far as this member may know. */
  marks: Marks
}

/**
 * The "This is me" marks a member is told about when a tree opens: their own,
 * and the bare list of people other members have marked. Who marked whom is
 * between a member and the admins, so `taken` never says by whom. Membership
 * data, not tree content: no event, no undo.
 */
export interface Marks {
  /** The person this member has marked as themselves, or null. */
  mine: string | null
  /** People other members have marked. */
  taken: readonly string[]
}

/** Before a tree has loaded, and on a server older than marks: nobody has marked anybody. */
export const NO_MARKS: Marks = { mine: null, taken: [] }

export const NODE_W = 140
/** Tall enough for a name over two lines plus the dates under it. */
export const NODE_H = 58

/**
 * The marker between two parents is square and much smaller than a person. It has
 * to be a number here rather than CSS alone: React Flow keeps a node hidden until it
 * has dimensions, and the children's line starts at this node's handle.
 */
export const JUNCTION_SIZE = 18
