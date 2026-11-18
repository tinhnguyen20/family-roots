import { canAddParent, candidacyOf } from './candidacy'
import { FamilyGraph } from './familyGraph'
import { GENERATION_GAP, generationsOf, neighbouringLineY } from './generationGuides'
import { autoLayout } from './layout'
import { can, mayChangePhoto, type Permission, type Role } from './permissions'
import { photoAddressFor } from './photoAddress'
import { photoFailureSentence } from './photoCheck'
import {
  DEFAULT_UNION_KIND,
  type NewEdge,
  type UnionKind,
  type UnionPatch,
} from './relations'
import { NODE_H, NODE_W, type EdgeKind, type PersonNode, type RelationEdge } from './types'

/**
 * TreeSession owns the Tree graph and is the only thing that writes it.
 *
 * Three writers used to race over the same nodes array — the initial REST load,
 * optimistic local edits, and Yjs pushes from collaborators — with a draggedPos
 * ref patching over the collisions. They now enter through one interface:
 *
 *   load()              the REST snapshot
 *   apply(command)      local intent
 *   reconcile(remote)   collaborators, via Yjs
 *
 * Local commands that have not yet been acknowledged are held as pending ops
 * and re-applied on top of whatever remote state arrives, so a collaborator's
 * update can no longer revert an edit you are still making.
 *
 * Reads go the other way: TreeSession writes the Tree, and graph() hands out a
 * FamilyGraph over the current snapshot for anything structural — ancestry,
 * unions, kinship.
 *
 * Plain TypeScript: no React, no fetch. The transport is injected, so tests
 * drive a real session against an in-memory adapter.
 */

export type PersonPatch = Partial<Omit<PersonNode, 'id'>>
export type RelativeKind = 'parent' | 'child' | 'partner' | 'sibling'
export type Position = { x: number; y: number }

/** An edge to create alongside a person; null endpoint means "the new person". */
export interface EdgeSpec {
  from: string | null
  to: string | null
  kind: EdgeKind
  /** Only meaningful when kind is 'union'. */
  unionKind?: UnionKind
  since?: string
  until?: string
}

export type TreeCommand =
  | { kind: 'addPerson'; at: Position }
  | { kind: 'addRelative'; personId: string; relative: RelativeKind; unionKind?: UnionKind }
  | { kind: 'updatePerson'; personId: string; patch: PersonPatch }
  | { kind: 'updatePersonField'; personId: string; patch: PersonPatch }
  /**
   * A person's photo field and nothing else, written at once: what a photo
   * change, a photo removal and the undo of either all are. A command of its own
   * because it is gated by "may change this person's photo", not by editPerson.
   */
  | { kind: 'setPhoto'; personId: string; photoUrl: string }
  | { kind: 'removePerson'; personId: string }
  | { kind: 'restorePerson'; person: PersonPatch; edges: EdgeSpec[] }
  | { kind: 'setUnionKind'; unionId: string; unionKind: UnionKind }
  | { kind: 'addUnion'; a: string; b: string; unionKind: UnionKind; since?: string; until?: string }
  | { kind: 'removeUnion'; unionId: string }
  | { kind: 'addChildToUnion'; unionId: string }
  | { kind: 'addChildToPerson'; personId: string }
  | { kind: 'addParent'; childId: string; parentId: string }
  | { kind: 'removeParent'; childId: string; parentId: string }
  | { kind: 'setPositions'; positions: Record<string, Position> }
  | { kind: 'rename'; name: string }
  | { kind: 'autoLayout' }

export type TreeStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface TreeSnapshot {
  nodes: PersonNode[]
  edges: RelationEdge[]
  treeName: string
  /**
   * What the signed-in person may do to this tree (see ./permissions), or null
   * while the load has not said yet. Readers should treat null as "no", so a
   * reader is never briefly offered controls that are about to disappear.
   */
  role: Role | null
  status: TreeStatus
  error: string | null
  canUndo: boolean
  /** The tree has gone from under this session. What is here can be read, and nothing can be written. */
  gone: boolean
  /** Why: the tree was deleted, or this person was removed from it. Null while it is still here. */
  goneReason: GoneReason | null
  /** The person this member has marked as themselves ("This is me"), or null. */
  myPersonId: string | null
  /** People other members have marked. Who marked them is never known here. */
  takenPersonIds: string[]
}

export type GoneReason = 'deleted' | 'removed'

export interface TreeTransport {
  load(): Promise<{
    name: string
    nodes: PersonNode[]
    edges: RelationEdge[]
    role: Role
    /** The person this member has marked as themselves, or null. */
    myPersonId: string | null
    /** People other members have marked, without saying who marked them. */
    takenPersonIds: string[]
  }>
  createPerson(patch: PersonPatch): Promise<PersonNode>
  updatePerson(personId: string, patch: PersonPatch): Promise<void>
  updatePositions(positions: Record<string, Position>): Promise<void>
  deletePerson(personId: string): Promise<void>
  createEdge(edge: NewEdge): Promise<RelationEdge>
  updateEdge(edgeId: string, patch: UnionPatch): Promise<void>
  deleteEdge(edgeId: string): Promise<void>
  rename(name: string): Promise<void>
  /** Store a picture in this tree. Resolves with its photo address. */
  uploadPhoto(picture: Blob): Promise<string>
  /** Mark a person as this member, or nobody. Resolves with the person now marked. */
  markSelf(personId: string | null): Promise<string | null>
}

export interface TreeSessionOptions {
  /**
   * The tree this session edits. A photo field is only ever an address in this
   * tree (./photoAddress), so the session has to know which one it is in.
   */
  treeId: string
  /** Debounce before a rename reaches the transport. */
  renameDebounceMs?: number
  /** Debounce before a field edit (name/birth/death/notes/...) reaches the transport. */
  fieldDebounceMs?: number
  /** Cap on the undo stack. */
  historyLimit?: number
}

/** A local change awaiting acknowledgement, layered over remote state. */
type PendingOp =
  | { kind: 'patch'; personId: string; patch: PersonPatch }
  | { kind: 'patchEdge'; edgeId: string; patch: UnionPatch }
  | { kind: 'removeEdge'; edgeId: string }
  | { kind: 'removePerson'; personId: string }
  | { kind: 'rename'; name: string }

const NEW_PERSON_NAME = 'New person'
const COLLISION_RADIUS = 30
/** How far along a row the next person is put: a sibling, a partner, or whoever found their spot taken. */
const ROW_STEP = 200
/** The least room two boxes on one row are left with, edge to edge. */
const ROW_GAP = 20

/**
 * What a command needs before it is allowed to run. Commands are this file's
 * vocabulary and permissions are ./permissions', so the mapping between them
 * lives here — and being a total record, a command added without an answer to
 * "who may do this" does not compile.
 *
 * Positions travel as updatePerson, and autoLayout/setPositions write the same
 * field, so arranging a tree is editPerson rather than a permission of its own.
 */
const PERMISSION_FOR: Record<Exclude<TreeCommand['kind'], 'setPhoto'>, Permission> = {
  addPerson: 'editPerson',
  addRelative: 'editRelationships',
  updatePerson: 'editPerson',
  updatePersonField: 'editPerson',
  removePerson: 'editPerson',
  restorePerson: 'editPerson',
  setUnionKind: 'editRelationships',
  addUnion: 'editRelationships',
  removeUnion: 'editRelationships',
  addChildToUnion: 'editRelationships',
  addChildToPerson: 'editRelationships',
  addParent: 'editRelationships',
  removeParent: 'editRelationships',
  setPositions: 'editPerson',
  rename: 'renameTree',
  autoLayout: 'editPerson',
}

function assertNever(command: never): never {
  throw new Error(`Unhandled TreeCommand: ${JSON.stringify(command)}`)
}

const EMPTY_SNAPSHOT: TreeSnapshot = {
  nodes: [],
  edges: [],
  treeName: '',
  role: null,
  status: 'idle',
  error: null,
  canUndo: false,
  gone: false,
  goneReason: null,
  myPersonId: null,
  takenPersonIds: [],
}

export class TreeSession {
  private readonly transport: TreeTransport
  private readonly treeId: string
  private readonly renameDebounceMs: number
  private readonly fieldDebounceMs: number
  private readonly historyLimit: number

  private remote = {
    persons: new Map<string, PersonNode>(),
    edges: new Map<string, RelationEdge>(),
    name: '',
    // null until the load answers: unknown is not the same as viewer. The UI
    // reads it as "no" and offers nothing; the gate below has nothing to check
    // against, and the server stays the only enforcement until it does.
    role: null as Role | null,
    // Membership data read with the role, never tree content: no event, no undo.
    myPersonId: null as string | null,
    takenPersonIds: [] as string[],
  }

  private pending = new Map<number, PendingOp>()
  private seq = 0

  private history: TreeCommand[] = []
  private status: TreeStatus = 'idle'
  private error: string | null = null

  private renameTimer: ReturnType<typeof setTimeout> | null = null
  private renameToken: number | null = null
  private renamePending: string | null = null
  /** One coalesced edit per person: a burst of field changes settles on one write. */
  private fieldTimers = new Map<string, { timer: ReturnType<typeof setTimeout>; token: number; patch: PersonPatch }>()
  private listeners = new Set<() => void>()
  private cached: TreeSnapshot | null = EMPTY_SNAPSHOT
  private graphCache: FamilyGraph | null = null
  private disposed = false
  private gone = false
  private goneReason: GoneReason | null = null

  constructor(transport: TreeTransport, options: TreeSessionOptions) {
    this.transport = transport
    this.treeId = options.treeId
    this.renameDebounceMs = options.renameDebounceMs ?? 500
    this.fieldDebounceMs = options.fieldDebounceMs ?? 500
    this.historyLimit = options.historyLimit ?? 40
  }

  // ── Read surface (the React adapter binds to these two) ─────────

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Stable reference until something actually changes. */
  snapshot = (): TreeSnapshot => {
    if (!this.cached) this.cached = this.computeSnapshot()
    return this.cached
  }

  // ── The three writers ───────────────────────────────────────────

  async load(): Promise<void> {
    this.status = 'loading'
    this.error = null
    this.changed()

    try {
      const detail = await this.transport.load()
      if (this.disposed) return
      // Pending ops are deliberately kept: anything issued while the load was
      // in flight is still unacknowledged, and re-applies over the new remote.
      this.remote = {
        persons: new Map(detail.nodes.map((n) => [n.id, n])),
        edges: new Map(detail.edges.map((e) => [e.id, e])),
        name: detail.name,
        role: detail.role,
        myPersonId: detail.myPersonId,
        takenPersonIds: detail.takenPersonIds,
      }
      this.status = 'ready'
    } catch {
      if (this.disposed) return
      this.status = 'error'
      this.error = 'Could not load this tree'
    }
    this.changed()
  }

  /** Remote truth from collaborators. Pending local ops survive it. */
  reconcile(remote: { nodes?: PersonNode[]; edges?: RelationEdge[] }): void {
    if (this.disposed) return
    if (remote.nodes) {
      this.remote.persons = new Map(remote.nodes.map((n) => [n.id, n]))
      this.forgetMarksOfRemoved()
    }
    if (remote.edges) this.remote.edges = new Map(remote.edges.map((e) => [e.id, e]))
    this.changed()
  }

  /**
   * Removing a person clears whatever mark was on them, as the database does. The
   * marks are not in the live document, so nothing else would say so until the
   * next load: mirrored here when a removal lands, by this member or another.
   */
  private forgetMarksOfRemoved(): void {
    const persons = this.remote.persons
    if (this.remote.myPersonId !== null && !persons.has(this.remote.myPersonId)) this.remote.myPersonId = null
    if (this.remote.takenPersonIds.some((id) => !persons.has(id))) {
      this.remote.takenPersonIds = this.remote.takenPersonIds.filter((id) => persons.has(id))
    }
  }

  /** Local intent. Resolves to the id of any person the command created. */
  apply(command: TreeCommand): Promise<string | null> {
    return this.run(command, true)
  }

  /**
   * Upload a picture and make it this person's photo. Answers whether it worked,
   * so the crop can stay open when it did not; why is in the snapshot's error.
   *
   * Two steps (docs/specs/person-photos.md, "How a photo reaches a person"): the
   * upload, then the existing immediate person update carrying the address alone.
   * Nothing is uploaded for someone who may not change this photo, and nothing is
   * written for a person who went while the upload was in flight.
   */
  async setPhotoFromPicture(personId: string, picture: Blob): Promise<boolean> {
    const command = { kind: 'setPhoto', personId, photoUrl: '' } as const
    if (!this.allows(command) || !this.personShown(personId)) return false

    let address: string | null
    try {
      address = photoAddressFor(await this.transport.uploadPhoto(picture), this.treeId)
    } catch (err) {
      this.fail(photoFailureSentence(err, this.photoAttempt()))
      return false
    }
    if (this.disposed) return false
    if (address === null) {
      this.fail(photoFailureSentence(null, this.photoAttempt()))
      return false
    }
    // Asked again: the role, the mark or the tree may have gone meanwhile. A
    // person who has gone is runSetPhoto's to decline: the address is dropped.
    if (!this.allows(command)) return false
    return this.runSetPhoto(personId, address, true)
  }

  /** Take a person's photo away, at once. Undo puts it back. */
  removePhoto(personId: string): void {
    void this.apply({ kind: 'setPhoto', personId, photoUrl: '' })
  }

  /**
   * Say which person in the tree is this member ("This is me"), or that none is.
   * Membership data, not a tree edit: it goes over HTTP alone, the session's
   * record changes only once the server agrees, and undo never touches it.
   * 'taken' is the 409: someone else has just said this is them.
   */
  async markSelf(personId: string | null): Promise<'ok' | 'taken' | 'failed'> {
    const role = this.remote.role
    if (this.gone || role === null || !can(role, 'markSelf')) return 'failed'
    try {
      const marked = await this.transport.markSelf(personId)
      if (this.disposed) return 'failed'
      this.remote.myPersonId = marked
      this.changed()
      return 'ok'
    } catch (err) {
      this.fail(photoFailureSentence(err, 'mark'))
      return (err as { status?: unknown } | null)?.status === 409 ? 'taken' : 'failed'
    }
  }

  undo(): Promise<string | null> {
    const inverse = this.history[this.history.length - 1]
    // Asked before the step is popped: an undo the role no longer allows is
    // refused, and refusing it must not consume the step it refused to take.
    if (!inverse || !this.allows(inverse)) return Promise.resolve(null)
    this.history.pop()
    this.changed()
    return this.run(inverse, false)
  }

  dispose(): void {
    this.disposed = true
    // Flush rather than drop: cancelling these timers outright would silently
    // lose an edit typed moments before navigating away. Fire-and-forget is
    // safe here — every async completion handler already guards on `disposed`.
    if (this.renameTimer) {
      clearTimeout(this.renameTimer)
      this.renameTimer = null
      if (this.renamePending !== null) void this.transport.rename(this.renamePending)
    }
    for (const [personId, { timer, patch }] of this.fieldTimers) {
      clearTimeout(timer)
      void this.transport.updatePerson(personId, patch)
    }
    this.fieldTimers.clear()
    this.listeners.clear()
  }

  /**
   * The tree has been deleted out from under this session.
   *
   * What is on screen stays, edits still in their debounce included: nothing can
   * bring a deleted tree back, so this may be the last copy of it anyone can read.
   * What stops is everything bound for the server. Those timers are cancelled
   * here rather than left for dispose() to flush at a tree that would answer 404,
   * and `allows` refuses every write from now on.
   */
  treeGone(reason: GoneReason = 'deleted'): void {
    if (this.disposed || this.gone) return
    this.gone = true
    this.goneReason = reason
    if (this.renameTimer) clearTimeout(this.renameTimer)
    this.renameTimer = null
    this.renamePending = null
    for (const { timer } of this.fieldTimers.values()) clearTimeout(timer)
    this.fieldTimers.clear()
    this.history = []
    this.changed()
  }

  // ── Graph queries ───────────────────────────────────────────────

  /**
   * The structural view of the current snapshot. Rebuilt whenever the snapshot
   * changes, so ask for it at the point of use rather than holding one across
   * an edit.
   */
  graph = (): FamilyGraph => {
    if (!this.graphCache) {
      const snap = this.snapshot()
      this.graphCache = new FamilyGraph(snap.nodes, snap.edges)
    }
    return this.graphCache
  }

  parentsOf(personId: string): string[] {
    return this.graph().parentsOf(personId)
  }

  // ── Command execution ───────────────────────────────────────────

  /**
   * Whether this session's role allows a command. One gate for every write, so a
   * control the UI forgot to hide — or a role changed under a session that is
   * still open — cannot put a change on a tree the server would refuse it on.
   *
   * A role that is not known yet allows everything: the tree you have just
   * created is renamed while its first load is still in flight, and refusing
   * that would be guessing in the other direction. The server refuses what it
   * must, and the UI offers nothing until the role arrives.
   *
   * A tree that has gone allows nothing, whatever the role was.
   */
  private allows(command: TreeCommand): boolean {
    if (this.gone) return false
    const role = this.remote.role
    // A photo is decided by who this member is as well as by their role, and
    // neither is known before the load: nothing offers one until then.
    if (command.kind === 'setPhoto') return role !== null && mayChangePhoto(role, command.personId, this.remote.myPersonId)
    return role === null || can(role, PERMISSION_FOR[command.kind])
  }

  /** Which reading of a refused photo save applies: lost the role, or lost the mark. */
  private photoAttempt(): 'photo' | 'own-photo' {
    return this.remote.role !== null && can(this.remote.role, 'editPerson') ? 'photo' : 'own-photo'
  }

  /**
   * A patch as it may be sent. The server takes a photo field only when it is
   * empty or an address in this tree, and rows from before that rule can hold
   * anything (a link to anywhere): sent back unchanged, by an undo or an update,
   * that would be refused outright. So whatever ./photoAddress does not accept
   * goes out, and is shown, as no photo.
   */
  private writable<P extends PersonPatch>(patch: P): P {
    if (!('photoUrl' in patch)) return patch
    return { ...patch, photoUrl: photoAddressFor(patch.photoUrl, this.treeId) ?? '' }
  }

  private personShown(personId: string): boolean {
    return this.snapshot().nodes.some((n) => n.id === personId)
  }

  private async run(command: TreeCommand, record: boolean): Promise<string | null> {
    // Silent, like the session's other refusals: a reader is not told off for a
    // button they should never have been offered.
    if (!this.allows(command)) return null

    switch (command.kind) {
      case 'addPerson':
        return this.createPerson({ ...this.freePosition(command.at), name: NEW_PERSON_NAME }, [], record)

      case 'addRelative':
        return this.runAddRelative(command, record)

      case 'restorePerson':
        return this.createPerson(command.person, command.edges, record)

      case 'updatePerson':
        return this.runUpdatePerson(command.personId, command.patch, record)

      case 'updatePersonField':
        return this.runUpdatePersonField(command.personId, command.patch, record)

      case 'setPhoto':
        await this.runSetPhoto(command.personId, command.photoUrl, record)
        return null

      case 'removePerson':
        return this.runRemovePerson(command.personId, record)

      case 'setUnionKind':
        return this.runSetUnionKind(command.unionId, command.unionKind, record)

      case 'addUnion':
        return this.runAddUnion(command, record)

      case 'removeUnion':
        return this.runRemoveUnion(command.unionId, record)

      case 'addChildToUnion':
        return this.runAddChildToUnion(command.unionId, record)

      case 'addChildToPerson':
        return this.runAddChildToPerson(command.personId, record)

      case 'addParent':
        return this.runAddParent(command.childId, command.parentId, record)

      case 'removeParent':
        return this.runRemoveParent(command.childId, command.parentId, record)

      case 'setPositions':
        return this.runSetPositions(command.positions, record)

      case 'autoLayout':
        return this.runSetPositions(autoLayout(this.graph()), record)

      case 'rename':
        return this.runRename(command.name, record)

      default:
        return assertNever(command)
    }
  }

  private async runAddRelative(
    command: { personId: string; relative: RelativeKind; unionKind?: UnionKind },
    record: boolean,
  ): Promise<string | null> {
    const anchor = this.snapshot().nodes.find((n) => n.id === command.personId)
    if (!anchor) return null

    const specs: EdgeSpec[] = []
    let at: Position

    switch (command.relative) {
      case 'child': {
        specs.push({ from: anchor.id, to: null, kind: 'parent' })
        // Co-parent only when there is no question who the other parent is.
        // Someone with two partners is asked which, through the Descendants
        // section — guessing here would file the child under the wrong couple,
        // and nothing on screen would say so.
        const graph = this.graph()
        const partners = graph.partnersOf(anchor.id)
        const coParent = partners.length === 1 ? graph.person(partners[0]) : undefined
        if (coParent) specs.push({ from: coParent.id, to: null, kind: 'parent' })
        // Below both of them when it is a couple's child, and under the person
        // the chip was pressed on, where this has always put it.
        at = this.onGenerationLine(coParent ? [anchor, coParent] : [anchor], 1, anchor.x)
        break
      }
      case 'parent':
        // The cap holds wherever a parent comes from, so the panel and the
        // canvas chip cannot disagree about whether a third one is allowed.
        if (!canAddParent(this.graph(), anchor.id)) return null
        at = this.onGenerationLine([anchor], -1, anchor.x)
        specs.push({ from: null, to: anchor.id, kind: 'parent' })
        break
      case 'partner':
        at = this.freePosition({ x: this.freePartnerX(anchor), y: anchor.y })
        specs.push({
          from: anchor.id,
          to: null,
          kind: 'union',
          unionKind: command.unionKind ?? DEFAULT_UNION_KIND,
        })
        break
      case 'sibling':
        at = this.freePosition({ x: anchor.x + ROW_STEP, y: anchor.y })
        for (const parent of this.parentsOf(anchor.id)) {
          specs.push({ from: parent, to: null, kind: 'parent' })
        }
        break
    }

    return this.createPerson({ ...at, name: NEW_PERSON_NAME }, specs, record)
  }

  /**
   * The transport mints the id, so a create cannot be applied optimistically;
   * it lands in remote state once acknowledged.
   */
  private async createPerson(
    patch: PersonPatch,
    specs: EdgeSpec[],
    record: boolean,
  ): Promise<string | null> {
    try {
      const person = await this.transport.createPerson(this.writable(patch))
      if (this.disposed) return null
      this.remote.persons.set(person.id, person)

      for (const spec of specs) {
        const edge = await this.transport.createEdge({
          ...spec,
          from: spec.from ?? person.id,
          to: spec.to ?? person.id,
        })
        if (this.disposed) return null
        this.remote.edges.set(edge.id, edge)
      }

      if (record) this.record({ kind: 'removePerson', personId: person.id })
      this.changed()
      return person.id
    } catch {
      this.fail('Could not add that person')
      return null
    }
  }

  private async runUpdatePerson(
    personId: string,
    asked: PersonPatch,
    record: boolean,
  ): Promise<null> {
    const patch = this.writable(asked)
    const before = this.snapshot().nodes.find((n) => n.id === personId)
    if (!before) return null

    if (record) {
      const inverse: PersonPatch = {}
      for (const key of Object.keys(patch) as (keyof PersonPatch)[]) {
        Object.assign(inverse, { [key]: before[key] })
      }
      this.record({ kind: 'updatePerson', personId, patch: inverse })
    }

    // Visible immediately; survives any remote state that arrives meanwhile.
    const token = this.addPending({ kind: 'patch', personId, patch })

    try {
      await this.transport.updatePerson(personId, patch)
      if (this.disposed) return null
      const current = this.remote.persons.get(personId)
      if (current) this.remote.persons.set(personId, { ...current, ...patch })
      this.resolvePending(token)
    } catch {
      this.resolvePending(token)
      this.fail('Could not save that change')
    }
    return null
  }

  /**
   * Write a photo field, alone and at once: never down the debounced path typed
   * fields take, so a removal goes out when it is pressed. Undo replays the same
   * command with what was there before, so whoever may change this photo may
   * also take the change back, and every write carries the photo field only.
   */
  private async runSetPhoto(personId: string, photoUrl: string, record: boolean): Promise<boolean> {
    const before = this.snapshot().nodes.find((n) => n.id === personId)
    if (!before) return false

    if (record) this.record({ kind: 'setPhoto', personId, photoUrl: before.photoUrl })

    const patch = this.writable({ photoUrl })
    const token = this.addPending({ kind: 'patch', personId, patch })
    try {
      await this.transport.updatePerson(personId, patch)
      if (this.disposed) return false
      const current = this.remote.persons.get(personId)
      if (current) this.remote.persons.set(personId, { ...current, ...patch })
      this.resolvePending(token)
      return true
    } catch (err) {
      this.resolvePending(token)
      this.fail(photoFailureSentence(err, this.photoAttempt()))
      return false
    }
  }

  /**
   * The debounced twin of runUpdatePerson, for continuous field edits (typing
   * a name, notes, ...): a burst of keystrokes settles on one write, the same
   * way runRename settles a burst of tree-name keystrokes.
   *
   * Keyed by personId rather than one tree-wide slot, since several people's
   * edits can be mid-debounce at once. The undo inverse is recorded as this
   * same command kind — not updatePerson — so an undo re-enters this method
   * and cancels/replaces any still-pending forward timer for that person,
   * instead of writing immediately while a stale timer is left armed to
   * overwrite it moments later.
   */
  private runUpdatePersonField(personId: string, asked: PersonPatch, record: boolean): null {
    const patch = this.writable(asked)
    const before = this.snapshot().nodes.find((n) => n.id === personId)
    if (!before) return null

    if (record) {
      const inverse: PersonPatch = {}
      for (const key of Object.keys(patch) as (keyof PersonPatch)[]) {
        Object.assign(inverse, { [key]: before[key] })
      }
      this.record({ kind: 'updatePersonField', personId, patch: inverse })
    }

    const existing = this.fieldTimers.get(personId)
    if (existing) {
      this.pending.delete(existing.token)
      clearTimeout(existing.timer)
    }

    const mergedPatch = { ...existing?.patch, ...patch }
    const token = this.addPending({ kind: 'patch', personId, patch: mergedPatch })

    const timer = setTimeout(() => {
      this.fieldTimers.delete(personId)
      void this.transport
        .updatePerson(personId, mergedPatch)
        .then(() => {
          if (this.disposed) return
          const current = this.remote.persons.get(personId)
          if (current) this.remote.persons.set(personId, { ...current, ...mergedPatch })
          this.resolvePending(token)
        })
        .catch(() => {
          this.resolvePending(token)
          this.fail('Could not save that change')
        })
    }, this.fieldDebounceMs)

    this.fieldTimers.set(personId, { timer, token, patch: mergedPatch })
    return null
  }

  private async runRemovePerson(personId: string, record: boolean): Promise<null> {
    const person = this.snapshot().nodes.find((n) => n.id === personId)
    if (!person) return null

    if (record) {
      const { id, ...fields } = person
      const specs: EdgeSpec[] = this.snapshot()
        .edges.filter((e) => e.from === id || e.to === id)
        .map((e) => ({
          from: e.from === id ? null : e.from,
          to: e.to === id ? null : e.to,
          kind: e.kind,
          // Restoring a person must restore what their relationships were, not
          // just that they had some.
          ...(e.kind === 'union' ? { unionKind: e.unionKind, since: e.since, until: e.until } : {}),
        }))
      this.record({ kind: 'restorePerson', person: fields, edges: specs })
    }

    const token = this.addPending({ kind: 'removePerson', personId })

    try {
      await this.transport.deletePerson(personId)
      if (this.disposed) return null
      this.remote.persons.delete(personId)
      this.forgetMarksOfRemoved()
      for (const [edgeId, edge] of this.remote.edges) {
        if (edge.from === personId || edge.to === personId) this.remote.edges.delete(edgeId)
      }
      this.resolvePending(token)
    } catch {
      this.resolvePending(token)
      this.fail('Could not remove that person')
    }
    return null
  }

  /**
   * Link two people who are both already on the canvas. Silently declines a pair
   * that is already linked, so a double-click cannot produce two relationships
   * between the same two people.
   */
  private async runAddUnion(
    spec: { a: string; b: string; unionKind: UnionKind; since?: string; until?: string },
    record: boolean,
  ): Promise<null> {
    const graph = this.graph()
    if (spec.a === spec.b) return null
    if (!graph.person(spec.a) || !graph.person(spec.b)) return null
    if (graph.unionsOf(spec.a).some((u) => u.members.includes(spec.b))) return null

    try {
      const edge = await this.transport.createEdge({
        from: spec.a,
        to: spec.b,
        kind: 'union',
        unionKind: spec.unionKind,
        ...(spec.since ? { since: spec.since } : {}),
        ...(spec.until ? { until: spec.until } : {}),
      })
      if (this.disposed) return null
      this.remote.edges.set(edge.id, edge)
      if (record) this.record({ kind: 'removeUnion', unionId: edge.id })
      this.changed()
    } catch {
      this.fail('Could not add that relationship')
    }
    return null
  }

  /**
   * End a relationship. The two people and any children they share stay exactly
   * where they are — only the relationship between them goes.
   */
  private async runRemoveUnion(unionId: string, record: boolean): Promise<null> {
    const union = this.snapshot().edges.find((e) => e.id === unionId)
    if (!union || union.kind !== 'union') return null

    if (record) {
      // A restored union is minted fresh, so it comes back with what it was
      // rather than with the id it had.
      this.record({
        kind: 'addUnion',
        a: union.from,
        b: union.to,
        unionKind: union.unionKind,
        ...(union.since ? { since: union.since } : {}),
        ...(union.until ? { until: union.until } : {}),
      })
    }

    const token = this.addPending({ kind: 'removeEdge', edgeId: unionId })

    try {
      await this.transport.deleteEdge(unionId)
      if (this.disposed) return null
      this.remote.edges.delete(unionId)
      this.resolvePending(token)
    } catch {
      this.resolvePending(token)
      this.fail('Could not remove that relationship')
    }
    return null
  }

  /**
   * A child of this couple, rather than of whoever happens to be selected. This
   * is what lets a second family read back correctly: the child is parented onto
   * both members of the union asked for, not onto the person's first partner.
   */
  private async runAddChildToUnion(unionId: string, record: boolean): Promise<string | null> {
    const union = this.graph().union(unionId)
    if (!union) return null
    return this.createChild(union.members, record)
  }

  /**
   * A child with one recorded parent. Choosing this over a couple is a statement
   * — an only-known parent, or a child from outside the recorded partnerships —
   * so no second parent is inferred, not even when the person has exactly one
   * partner who could have been it.
   */
  private async runAddChildToPerson(personId: string, record: boolean): Promise<string | null> {
    if (!this.graph().person(personId)) return null
    return this.createChild([personId], record)
  }

  /** Place a new person a generation below the given parents, and parent them onto it. */
  private async createChild(parentIds: readonly string[], record: boolean): Promise<string | null> {
    const graph = this.graph()
    const parents = parentIds.map((id) => graph.person(id)).filter((parent) => parent !== undefined)
    if (parents.length === 0 || parents.length !== parentIds.length) return null

    const between = parents.reduce((sum, parent) => sum + parent.x, 0) / parents.length
    const specs: EdgeSpec[] = parentIds.map((id) => ({ from: id, to: null, kind: 'parent' as const }))

    return this.createPerson({ ...this.onGenerationLine(parents, 1, between), name: NEW_PERSON_NAME }, specs, record)
  }

  /**
   * Record someone already on the canvas as a parent of someone else.
   *
   * The other half of "＋ parent", which mints a new person: a tree grows
   * outwards from whoever was added first, so by the time the second parent
   * exists — a partner added to the first, a person entered from their own side
   * — the only way to say they are the same child's parent is to link the two
   * people that are already there.
   *
   * Declines rather than throws, the way addUnion does, so a double-click cannot
   * record a parent twice. Four answers are refusals: a person is not their own
   * parent, an unknown person is not a fact, someone below the child in the tree
   * would close ancestry into a loop, and a third parent has no reading (see
   * MAX_RECORDED_PARENTS).
   */
  private async runAddParent(childId: string, parentId: string, record: boolean): Promise<null> {
    // ./candidacy is the one statement of which parentages can be recorded. The
    // editor asks it before it offers anybody, and this asks it before writing,
    // so what is offered and what is accepted are the same rule and not two
    // copies of it. Ancestry in particular has to stay acyclic: every traversal
    // above the child — mrca, kinship, the layout's generations — reads a loop
    // as nonsense.
    if (!candidacyOf(this.graph(), childId, 'parent', parentId).ok) return null

    try {
      const edge = await this.transport.createEdge({ from: parentId, to: childId, kind: 'parent' })
      if (this.disposed) return null
      this.remote.edges.set(edge.id, edge)
      if (record) this.record({ kind: 'removeParent', childId, parentId })
      this.changed()
    } catch {
      this.fail('Could not add that relationship')
    }
    return null
  }

  /**
   * Unrecord a parentage. Both people stay exactly where they are — only the
   * claim that one is the other's parent goes.
   *
   * Every edge saying so goes, not just the first: a pair can hold more than one
   * parent edge (two collaborators recording it at once), and the graph reads
   * those as a single parent, so leaving one behind would look like nothing
   * happened.
   */
  private async runRemoveParent(childId: string, parentId: string, record: boolean): Promise<null> {
    const edges = this.snapshot().edges.filter(
      (e) => e.kind === 'parent' && e.from === parentId && e.to === childId,
    )
    if (edges.length === 0) return null

    if (record) this.record({ kind: 'addParent', childId, parentId })

    // Off the canvas immediately, and it survives remote state arriving meanwhile.
    const tokens = edges.map((edge) => this.addPending({ kind: 'removeEdge', edgeId: edge.id }))

    try {
      await Promise.all(edges.map((edge) => this.transport.deleteEdge(edge.id)))
      if (this.disposed) return null
      for (const edge of edges) this.remote.edges.delete(edge.id)
      for (const token of tokens) this.resolvePending(token)
    } catch {
      for (const token of tokens) this.resolvePending(token)
      this.fail('Could not remove that relationship')
    }
    return null
  }

  /** Change what a union is — married, previously married — in place. */
  private async runSetUnionKind(
    unionId: string,
    unionKind: UnionKind,
    record: boolean,
  ): Promise<null> {
    const before = this.snapshot().edges.find((e) => e.id === unionId)
    if (!before || before.kind !== 'union') return null
    if (before.unionKind === unionKind) return null

    if (record) this.record({ kind: 'setUnionKind', unionId, unionKind: before.unionKind })

    // Visible immediately, and it survives remote state arriving meanwhile.
    const token = this.addPending({ kind: 'patchEdge', edgeId: unionId, patch: { unionKind } })

    try {
      await this.transport.updateEdge(unionId, { unionKind })
      if (this.disposed) return null
      const current = this.remote.edges.get(unionId)
      if (current?.kind === 'union') this.remote.edges.set(unionId, { ...current, unionKind })
      this.resolvePending(token)
    } catch {
      this.resolvePending(token)
      this.fail('Could not change that relationship')
    }
    return null
  }

  private async runSetPositions(
    positions: Record<string, Position>,
    record: boolean,
  ): Promise<null> {
    const nodes = this.snapshot().nodes.filter((n) => positions[n.id])
    if (nodes.length === 0) return null

    if (record) {
      const before: Record<string, Position> = {}
      for (const node of nodes) before[node.id] = { x: node.x, y: node.y }
      this.record({ kind: 'setPositions', positions: before })
    }

    // One request for the whole batch, not one per node: an auto-layout of N
    // nodes would otherwise be N WAL rows and N broadcasts in one UI action.
    const tokens = nodes.map((n) => this.addPending({ kind: 'patch', personId: n.id, patch: positions[n.id] }))

    try {
      await this.transport.updatePositions(positions)
      if (this.disposed) return null
      for (const n of nodes) {
        const current = this.remote.persons.get(n.id)
        if (current) this.remote.persons.set(n.id, { ...current, ...positions[n.id] })
      }
      for (const token of tokens) this.resolvePending(token)
    } catch {
      for (const token of tokens) this.resolvePending(token)
      this.fail('Could not save positions')
    }
    return null
  }

  private async runRename(name: string, record: boolean): Promise<null> {
    if (record) this.record({ kind: 'rename', name: this.snapshot().treeName })

    // One pending slot, not one per keystroke, so a burst of typing stays bounded.
    if (this.renameToken !== null) this.pending.delete(this.renameToken)
    this.renameToken = this.addPending({ kind: 'rename', name })
    this.renamePending = name

    if (this.renameTimer) clearTimeout(this.renameTimer)
    this.renameTimer = setTimeout(() => {
      this.renameTimer = null
      this.renamePending = null
      const token = this.renameToken
      void this.transport
        .rename(name)
        .then(() => {
          if (this.disposed) return
          this.remote.name = name
          if (token !== null && token === this.renameToken) {
            this.renameToken = null
            this.resolvePending(token)
          }
        })
        .catch(() => this.fail('Could not rename this tree'))
    }, this.renameDebounceMs)

    return null
  }

  // ── Pending-op bookkeeping ──────────────────────────────────────

  private addPending(op: PendingOp): number {
    const token = ++this.seq
    this.pending.set(token, op)
    this.changed()
    return token
  }

  private resolvePending(token: number): void {
    this.pending.delete(token)
    this.changed()
  }

  private record(inverse: TreeCommand): void {
    this.history.push(inverse)
    if (this.history.length > this.historyLimit) this.history.shift()
  }

  private fail(message: string): void {
    if (this.disposed) return
    this.error = message
    this.changed()
  }

  private changed(): void {
    this.cached = null
    this.graphCache = null
    for (const listener of this.listeners) listener()
  }

  // ── Snapshot assembly: remote, then pending on top ──────────────

  private computeSnapshot(): TreeSnapshot {
    const persons = new Map(this.remote.persons)
    const removed = new Set<string>()
    const removedEdges = new Set<string>()
    const edgePatches = new Map<string, UnionPatch>()
    let name = this.remote.name

    for (const op of this.pending.values()) {
      if (op.kind === 'patch') {
        const current = persons.get(op.personId)
        if (current) persons.set(op.personId, { ...current, ...op.patch })
      } else if (op.kind === 'removePerson') {
        persons.delete(op.personId)
        removed.add(op.personId)
      } else if (op.kind === 'patchEdge') {
        edgePatches.set(op.edgeId, { ...edgePatches.get(op.edgeId), ...op.patch })
      } else if (op.kind === 'removeEdge') {
        removedEdges.add(op.edgeId)
      } else {
        name = op.name
      }
    }

    // An edge is only real when both endpoints are, so a removed person never
    // leaves a dangling edge behind for the canvas to render.
    const edges: RelationEdge[] = []
    for (const edge of this.remote.edges.values()) {
      if (removedEdges.has(edge.id)) continue
      if (removed.has(edge.from) || removed.has(edge.to)) continue
      if (!persons.has(edge.from) || !persons.has(edge.to)) continue
      const patch = edgePatches.get(edge.id)
      edges.push(patch && edge.kind === 'union' ? { ...edge, ...patch } : edge)
    }

    return {
      nodes: Array.from(persons.values()),
      edges,
      treeName: name,
      role: this.remote.role,
      status: this.status,
      error: this.error,
      canUndo: this.history.length > 0,
      gone: this.gone,
      goneReason: this.goneReason,
      myPersonId: this.remote.myPersonId,
      takenPersonIds: this.remote.takenPersonIds,
    }
  }

  /**
   * Which side of someone a new partner goes on: one nothing is on yet.
   *
   * A couple is drawn as two people with their marker between them, so a second
   * partner placed on the same side as the first puts that marker in the middle
   * of the first couple's line — the line then runs behind a heart it has
   * nothing to do with, and through whoever is standing there. Partners flank
   * the person instead. Past two there is no arrangement on one row that avoids
   * it; the emptier side is the best of them, and auto-layout sorts the rest.
   */
  private freePartnerX(anchor: PersonNode): number {
    const graph = this.graph()
    const partners = graph
      .partnersOf(anchor.id)
      .map((id) => graph.person(id))
      .filter((person): person is PersonNode => Boolean(person))

    const right = partners.filter((person) => person.x >= anchor.x)
    const left = partners.filter((person) => person.x < anchor.x)
    if (right.length === 0) return anchor.x + ROW_STEP
    if (left.length === 0) return anchor.x - ROW_STEP

    // Both sides taken: out past the outermost on the emptier one.
    return left.length <= right.length
      ? Math.min(...left.map((person) => person.x)) - ROW_STEP
      : Math.max(...right.map((person) => person.x)) + ROW_STEP
  }

  /**
   * Where a new parent (`step` -1) or child (`step` 1) of these people stands: on
   * the generation line above or below the one they are standing on, at `x` or
   * as near to its right as there is room.
   *
   * The lines are the grid ./generationGuides draws. Which of them these people
   * are on is read off where they stand (see `neighbouringLineY` for why it is
   * not read off the tree's shape), so the new person is always on the far side
   * of them: a child is never put above its parent. For a couple it is the lower
   * of the two that counts, since a child stands below both parents.
   *
   * Sideways is the only way a taken spot is avoided. freePosition's diagonal
   * nudge is right for a person with no row to keep and wrong here: one step of
   * it and the new person is between two generations.
   */
  private onGenerationLine(people: readonly PersonNode[], step: -1 | 1, x: number): Position {
    const nodes = this.snapshot().nodes
    const centres = people.map((person) => person.y + NODE_H / 2)
    const from = step > 0 ? Math.max(...centres) : Math.min(...centres)
    // No grid means nobody is in the tree, and then nobody is being added to.
    // The gap is still the gap.
    const line = neighbouringLineY(nodes, generationsOf(this.graph()), from, step) ?? from + step * GENERATION_GAP
    const y = line - NODE_H / 2

    let free = x
    // A box can stand in the way of two neighbouring slots, so twice the people
    // is the most this can take before one is clear.
    for (let guard = 0; guard <= nodes.length * 2; guard++) {
      const taken = nodes.some((n) => Math.abs(n.x - free) < NODE_W + ROW_GAP && Math.abs(n.y - y) < NODE_H)
      if (!taken) break
      free += ROW_STEP
    }
    return { x: free, y }
  }

  /** Nudge a new person clear of anything already sitting at that point. */
  private freePosition(at: Position): Position {
    const nodes = this.snapshot().nodes
    let { x, y } = at
    for (let guard = 0; guard < 10; guard++) {
      const occupied = nodes.some(
        (n) => Math.abs(n.x - x) < COLLISION_RADIUS && Math.abs(n.y - y) < COLLISION_RADIUS,
      )
      if (!occupied) break
      x += 28
      y += 12
    }
    return { x, y }
  }
}
