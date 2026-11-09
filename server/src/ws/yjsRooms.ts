import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import type { WebSocket } from 'ws'
import { Prisma } from '../generated/prisma/client.js'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { HttpError } from '../middleware/errorHandler.js'
import { applyToDoc, edgeFromDb, type TreeEvent } from '../services/treeEvent.js'
import {
  publishAwareness,
  publishEvent,
  publishMemberRemoved,
  publishTreeDeleted,
  subscribeRoom,
  unsubscribeRoom,
} from './redisRelay.js'
import { createRoomRegistry } from './roomRegistry.js'
import {
  CLOSE_ACCESS_REVOKED,
  CLOSE_TREE_UNAVAILABLE,
  createRoomClients,
  type ClientIdentity,
  type RoomClients,
} from './roomClients.js'
import { MESSAGE_AWARENESS, MESSAGE_SYNC, readClientMessage } from './clientInput.js'
import type { PersonNode, RelationEdge } from './types.js'

interface Room {
  doc: Y.Doc
  awareness: awarenessProtocol.Awareness
  /**
   * Every socket this room talks to, and every rule about talking to them:
   * backpressure, liveness, and the awareness clientIDs each one speaks for.
   * Those ids matter because awareness state outlives the socket that announced
   * it unless someone removes it by id — without that bookkeeping a disconnect
   * leaves a ghost collaborator behind and the avatar row only ever grows.
   */
  clients: RoomClients
  saveTimer: ReturnType<typeof setTimeout> | null
  /**
   * Awareness ids changed since the last flush. Split by where the change came
   * from: everything is broadcast locally, but only what originated here may be
   * published on, or two instances would bounce each other's presence back and
   * forth forever.
   */
  pendingAwareness: { local: Set<number>; remote: Set<number> }
  awarenessTimer: ReturnType<typeof setTimeout> | null
}

function saveDoc(treeId: string, room: Room) {
  const state = Buffer.from(Y.encodeStateAsUpdate(room.doc))
  prisma.yjsDoc
    .upsert({
      where: { treeId },
      update: { state },
      create: { treeId, state },
    })
    .catch((err) => {
      // The tree is the only thing a YjsDoc points at, so this is the tree being
      // gone: a save in flight as the delete committed, or a room on an instance
      // the relay never reached. Either way the room has found out for itself.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        registry.discard(treeId)
        return
      }
      console.error('[yjs] save error:', err)
    })
}

function scheduleDocSave(treeId: string, room: Room) {
  if (room.saveTimer) clearTimeout(room.saveTimer)
  room.saveTimer = setTimeout(() => {
    room.saveTimer = null
    saveDoc(treeId, room)
  }, env.docSaveDebounceMs)
}

/**
 * Gathers awareness changes and sends one frame for the window, rather than one
 * per change.
 *
 * Presence is the chattiest thing in a room: N collaborators moving at once used
 * to cost N encodes, N publishes, and N x (N-1) sends. Coalescing makes that one
 * encode, one publish and N sends, and because the flush reads each id's current
 * state, what it drops is only the intermediate positions nobody would have seen.
 */
function queueAwareness(treeId: string, room: Room, ids: number[], fromRedis: boolean) {
  const bucket = fromRedis ? room.pendingAwareness.remote : room.pendingAwareness.local
  for (const id of ids) bucket.add(id)
  if (room.awarenessTimer) return
  room.awarenessTimer = setTimeout(() => flushAwareness(treeId, room), env.awarenessFlushMs)
}

function flushAwareness(treeId: string, room: Room) {
  room.awarenessTimer = null
  const { local, remote } = room.pendingAwareness

  // meta carries the clock the encoder needs, and it outlives a removed state.
  // An id the room has forgotten entirely would throw, so only encode what it
  // still knows about.
  const changed = [...new Set([...local, ...remote])].filter((id) => room.awareness.meta.has(id))
  const mine = changed.filter((id) => local.has(id))
  local.clear()
  remote.clear()
  if (changed.length === 0) return

  const encoded = awarenessProtocol.encodeAwarenessUpdate(room.awareness, changed)
  const msg = encoding.createEncoder()
  encoding.writeVarUint(msg, MESSAGE_AWARENESS)
  encoding.writeVarUint8Array(msg, encoded)
  // To everyone, sender included: a window can hold changes from several sockets,
  // so there is no one origin to skip. A client applying its own state back is a
  // no-op — same clock, so y-protocols ignores it.
  room.clients.broadcast(encoding.toUint8Array(msg), null)

  // Only what started here. Relaying a remote change back out would put another
  // instance's collaborators on the wire under this instance's name.
  if (mine.length > 0) publishAwareness(treeId, awarenessProtocol.encodeAwarenessUpdate(room.awareness, mine))
}

async function loadRoom(treeId: string): Promise<Room> {
  const doc = new Y.Doc()
  const awareness = new awarenessProtocol.Awareness(doc)
  const room: Room = {
    doc,
    awareness,
    clients: createRoomClients({
      maxBufferedBytes: env.clientMaxBufferedBytes,
      slowClientGraceMs: env.clientSlowGraceMs,
      pingIntervalMs: env.clientPingIntervalMs,
      maxMissedPongs: env.clientMaxMissedPongs,
    }),
    saveTimer: null,
    pendingAwareness: { local: new Set(), remote: new Set() },
    awarenessTimer: null,
  }

  const persisted = await prisma.yjsDoc.findUnique({ where: { treeId } })
  if (persisted) {
    Y.applyUpdate(doc, new Uint8Array(persisted.state as Buffer))
  }

  const tree = await prisma.familyTree.findUnique({
    where: { id: treeId },
    include: { persons: true, edges: true },
  })
  // The membership check in front of this can pass and the tree still be gone by
  // now. Refused here rather than hydrated: a room with no tree behind it would
  // hand its clients an empty canvas and fail every save it tried.
  if (!tree) {
    doc.destroy()
    throw new HttpError(404, 'Tree not found')
  }

  // Postgres fills the gaps the blob has, and only the gaps.
  //
  // A mutation made while nobody was connected never reached a doc —
  // applyTreeEvent has no room to write to — so it lives in Postgres alone,
  // and a room hydrated from the blob would come up without it. Connected
  // clients take this doc as the whole truth, so a gap here is not a stale
  // read for them: it is a person or a relationship deleted off their canvas.
  //
  // Only what the doc has never heard of is filled in. What the doc does hold
  // is newer by construction — it is written before Postgres, not after — so
  // an id the doc knows is left exactly as the doc has it, and a row the doc
  // deleted stays deleted (the materializer clears it within a poll, long
  // before an idle room is dropped and reloaded).
  doc.transact(() => {
    const persons = doc.getMap<PersonNode>('persons')
    for (const p of tree.persons) {
      if (persons.has(p.id)) continue
      persons.set(p.id, { id: p.id, name: p.name, nicknames: p.nicknames, birth: p.birth, death: p.death, notes: p.notes, photoUrl: p.photoUrl, sex: p.sex, x: p.x, y: p.y })
    }
    const edges = doc.getMap<RelationEdge>('edges')
    for (const e of tree.edges) {
      if (edges.has(e.id)) continue
      edges.set(e.id, edgeFromDb(e))
    }
  })

  // Single broadcast handler for the room — registered once, fires for every doc update.
  // Every update is the server's own (a REST event, one relayed from another
  // instance, or hydration): a client's writes are never applied (see
  // readClientMessage), so no origin here is a socket and everyone hears it.
  doc.on('update', (update: Uint8Array, origin: unknown) => {
    const msg = encoding.createEncoder()
    encoding.writeVarUint(msg, MESSAGE_SYNC)
    syncProtocol.writeUpdate(msg, update)
    room.clients.broadcast(encoding.toUint8Array(msg), origin)
  })

  doc.on('update', () => scheduleDocSave(treeId, room))

  // Single awareness handler, registered once, for the same reason the doc has
  // one: it attributes new clientIDs to the socket that announced them, so a
  // disconnect can take them away again, and queues the change for the next
  // flush. A removal encodes as a null state, which is how the other clients
  // learn to drop a collaborator.
  awareness.on(
    'update',
    (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      room.clients.attribute(origin, added, removed)

      const changed = [...added, ...updated, ...removed]
      if (changed.length === 0) return

      // origin 'redis' means this process is only relaying another instance's
      // change — see the subscribe handler below, the only thing that sets it.
      queueAwareness(treeId, room, changed, origin === 'redis')
    },
  )

  // Applies a mutation or an awareness change that happened on another
  // instance. Both funnel through the same local machinery a same-process
  // change would: applyToDoc fires the 'update' handler above (broadcasting
  // to this room's own local clients), and origin 'redis' on the awareness
  // apply is what stops the handler above from relaying it straight back out.
  //
  // Awaited: a room handed out before its subscription lands misses whatever was
  // published in between, and nothing replays it. The registry is what makes this
  // run exactly once per tree.
  //
  // Every branch names its type. A catch-all here once meant "deleted", and any
  // message added later would have ended the room.
  await subscribeRoom(treeId, (msg) => {
    if (msg.type === 'event') applyToDoc(room.doc, msg.event)
    else if (msg.type === 'awareness') awarenessProtocol.applyAwarenessUpdate(room.awareness, msg.update, 'redis')
    else if (msg.type === 'tree-deleted') registry.discard(treeId)
    else if (msg.type === 'member-removed') room.clients.closeUser(msg.userId, CLOSE_ACCESS_REVOKED, 'Removed from tree')
  })

  // Asked again now that the subscription is live, which is what closes the gap:
  // a delete committed before this line is caught here, and one committed after
  // it publishes to a channel this room is already on. The registry cannot do it
  // for us, because this room is not in it yet for a discard to find.
  if ((await prisma.familyTree.count({ where: { id: treeId } })) === 0) {
    unsubscribeRoom(treeId)
    doc.destroy()
    throw new HttpError(404, 'Tree not found')
  }

  // One line per hydration, which is how you tell a herd of joiners converged on
  // a single load rather than each paying for their own.
  console.log(`[yjs] room loaded treeId=${treeId} persons=${doc.getMap<PersonNode>('persons').size}`)
  return room
}

/** Whichever way a room ends, nothing of it may keep running afterwards. */
function stopRoom(treeId: string, room: Room) {
  if (room.saveTimer) clearTimeout(room.saveTimer)
  room.saveTimer = null
  if (room.awarenessTimer) clearTimeout(room.awarenessTimer)
  room.awarenessTimer = null
  // Stops the heartbeat. A room dropped without this leaves an interval pinging
  // sockets nobody is listening to, for the life of the process.
  room.clients.dispose()
  unsubscribeRoom(treeId)
}

/**
 * The room is going away. Persist what it holds now rather than leaving it to a
 * debounce that would fire into a dropped room, and give up the subscription —
 * by this point the registry has already removed this exact room from its map,
 * so the channel this releases is not some newer room's.
 */
function unloadRoom(treeId: string, room: Room) {
  saveDoc(treeId, room)
  stopRoom(treeId, room)
}

/**
 * The tree is gone, so there is nothing to save this into and nobody should stay.
 * The save is what is missing here, not forgotten: unloading a room whose tree has
 * been deleted is an upsert with no row left for it to point at.
 */
function discardRoom(treeId: string, room: Room) {
  room.clients.closeAll(CLOSE_TREE_UNAVAILABLE, 'Tree deleted')
  // A close is a handshake, so a frame already on the wire still arrives after
  // this. Destroying the doc takes every observer with it, the awareness's too,
  // which leaves that frame nothing to broadcast to and no save to arm. Before
  // stopRoom, because the awareness announces its own end and arms the flush.
  room.doc.destroy()
  stopRoom(treeId, room)
}

const registry = createRoomRegistry<Room>({
  load: loadRoom,
  unload: unloadRoom,
  discard: discardRoom,
  evictAfterMs: env.roomIdleEvictMs,
  maxResident: env.roomMaxResident,
})

export async function handleYjsConnection(ws: WebSocket, treeId: string, identity: ClientIdentity) {
  const room = await registry.acquire(treeId)

  // The socket can die during the load — it is two database round trips on a
  // cold tree. The close handler registered below would never fire for it, so
  // the hold taken above would never be given back and the room would stay
  // resident for the life of the process.
  if (ws.readyState !== 1 /* OPEN */) {
    registry.release(treeId)
    return
  }

  room.clients.admit(ws, identity)

  // Sync step 1: send server state vector so client can request missing updates
  const syncStep1 = encoding.createEncoder()
  encoding.writeVarUint(syncStep1, MESSAGE_SYNC)
  syncProtocol.writeSyncStep1(syncStep1, room.doc)
  room.clients.send(ws, encoding.toUint8Array(syncStep1))

  // Send current awareness states to the newly connected client
  const awarenessStates = Array.from(room.awareness.getStates().keys())
  if (awarenessStates.length > 0) {
    const awarenessMsg = encoding.createEncoder()
    encoding.writeVarUint(awarenessMsg, MESSAGE_AWARENESS)
    encoding.writeVarUint8Array(awarenessMsg, awarenessProtocol.encodeAwarenessUpdate(room.awareness, awarenessStates))
    room.clients.send(ws, encoding.toUint8Array(awarenessMsg))
  }

  ws.on('message', (rawData: Buffer) => {
    // ws as origin: the room's awareness handler reads it to learn which
    // clientIDs this socket speaks for, so a disconnect can withdraw them.
    const outcome = readClientMessage(new Uint8Array(rawData), room.doc, room.awareness, ws)
    if (outcome === 'malformed') {
      // 1007, "inconsistent data": a client sending this is broken or probing,
      // and either way gets no further. One such frame used to crash the process.
      ws.close(1007, 'Malformed message')
      return
    }
    if (outcome.reply) room.clients.send(ws, outcome.reply)
  })

  ws.on('close', () => {
    // Off the client list first, so the removal below is not sent to a dead
    // socket; then drop exactly the clientIDs this socket announced. Passing
    // null as origin lets the room's handler queue it for everyone left.
    const owned = room.clients.drop(ws)
    if (owned.length > 0) {
      awarenessProtocol.removeAwarenessStates(room.awareness, owned, null)
    }

    // Whether this was the last socket, how long the room then lingers in case
    // of a reconnect, and what unloading it means are all the registry's.
    registry.release(treeId)
  })
}

// Called by emitTreeEvent to push a mutation into the live doc. Publish is
// unconditional — the REST call that produced this event can land on an
// instance with no local room for this tree at all, and it's the *other*
// instances (the ones with a room subscribed via loadRoom) that need to hear
// about it. Applying locally too, when a room exists here, is just the fast
// path: it skips the Redis round trip for this instance's own clients rather
// than waiting to hear its own publish echo back (which redisRelay filters
// out by origin anyway).
export function applyTreeEvent(treeId: string, event: TreeEvent) {
  publishEvent(treeId, event)
  // peek, not acquire: loading a room nobody is connected to just to apply an
  // event would pay for a hydration no client is waiting for, and the event is
  // already durable in the WAL for whenever the room is next loaded.
  const room = registry.peek(treeId)
  if (room) applyToDoc(room.doc, event)
}

// Called once the delete has committed, not before: a delete that fails must not
// have thrown everybody out of a tree that still exists.
export function closeDeletedTree(treeId: string) {
  publishTreeDeleted(treeId)
  registry.discard(treeId)
}

// Called once the removal has committed. Their sockets may be on any instance, so
// publish as well as closing the ones here. One that misses both still closes when
// its session expires, and the ticket it would need to come back is refused.
export function closeMemberSockets(treeId: string, userId: string) {
  publishMemberRemoved(treeId, userId)
  registry.peek(treeId)?.clients.closeUser(userId, CLOSE_ACCESS_REVOKED, 'Removed from tree')
}

// Whether a person is visible in the live doc. A person created moments ago is
// in the doc and the WAL but not yet materialized into Postgres, so callers
// validating references must ask here before falling back to the database.
export function roomHasPerson(treeId: string, personId: string): boolean {
  const room = registry.peek(treeId)
  if (!room) return false
  return room.doc.getMap<PersonNode>('persons').has(personId)
}
