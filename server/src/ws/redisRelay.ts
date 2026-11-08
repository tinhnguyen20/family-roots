import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import { env } from '../env.js'
import type { TreeEvent } from '../services/treeEvent.js'

/**
 * Fans TreeEvents and awareness updates out to every server process holding a
 * room for the same tree. Without this, `rooms` in yjsRooms.ts is invisible
 * past one process: a REST call answered by instance A never reaches a
 * client connected to instance B, and two collaborators split across
 * instances simply never see each other.
 *
 * A REST mutation can land on an instance with no local room at all for that
 * tree (no client of that tree happens to be connected to it) — so
 * publishing has to work independent of whether this process holds a room,
 * and every instance that *does* hold one has to be listening regardless of
 * which instance the mutation actually arrived on. One Redis channel per
 * tree is the seam: publish is unconditional, subscribe is tied to a room's
 * lifecycle.
 *
 * Best-effort: an unreachable Redis logs and degrades to today's
 * single-instance behavior (each instance still applies its own local
 * mutations directly) rather than taking the server down over it.
 */

const INSTANCE_ID = randomUUID()

export type RelayMessage =
  | { type: 'event'; event: TreeEvent }
  | { type: 'awareness'; update: Uint8Array }
  | { type: 'tree-deleted' }
  | { type: 'member-removed'; userId: string }

type WireMessage =
  | { type: 'event'; originId: string; event: TreeEvent }
  | { type: 'awareness'; originId: string; update: string }
  | { type: 'tree-deleted'; originId: string }
  | { type: 'member-removed'; originId: string; userId: string }

const channelOf = (treeId: string) => `yjs:tree:${treeId}`

/**
 * Who may be in the room, on a channel of its own. A server from before removals
 * existed reads any message on the room channel it does not know as a delete, so
 * during a rolling deploy one removal there would end the room on every old
 * instance and tell everyone in it, finally, that the tree was gone.
 */
const accessChannelOf = (treeId: string) => `yjs:tree-access:${treeId}`

const PREFIXES = ['yjs:tree:', 'yjs:tree-access:']
const treeIdOf = (channel: string) => {
  const prefix = PREFIXES.find((p) => channel.startsWith(p))
  return prefix ? channel.slice(prefix.length) : null
}

/**
 * Every Redis client in the process goes through here, for the error listener:
 * without one, ioredis's connection-error events throw and take the process
 * down with them — exactly the outage this module is meant to survive.
 */
export function createRedisClient(label: string): Redis {
  const client = new Redis(env.redisUrl, { retryStrategy: (times) => Math.min(times * 200, 5000) })
  client.on('error', (err) => console.error(`[redis:${label}] ${err.message}`))
  return client
}

const pub = createRedisClient('pub')
const sub = createRedisClient('sub')

const handlers = new Map<string, (msg: RelayMessage) => void>()

sub.on('message', (channel: string, raw: string) => {
  const treeId = treeIdOf(channel)
  const handler = treeId ? handlers.get(treeId) : undefined
  if (!handler) return

  let msg: WireMessage
  try {
    msg = JSON.parse(raw)
  } catch {
    return
  }
  // Published by this same process: already applied via the direct local
  // call that triggered the publish, so this arrival would double it.
  if (msg.originId === INSTANCE_ID) return

  handler(msg.type === 'awareness' ? { type: 'awareness', update: Buffer.from(msg.update, 'base64') } : msg)
})

/**
 * One handler per tree this process holds a room for — call once, from loadRoom.
 *
 * Await it before the room is handed to anybody. `sub.subscribe` is a round trip,
 * and a room published before it lands misses those events for good: there is no
 * catch-up, so a person created on another instance in that window simply never
 * appears on this one. Still resolves on failure — an unreachable Redis degrades
 * to single-instance behavior rather than keeping a tree from opening.
 */
export async function subscribeRoom(treeId: string, onMessage: (msg: RelayMessage) => void): Promise<void> {
  handlers.set(treeId, onMessage)
  try {
    await sub.subscribe(channelOf(treeId), accessChannelOf(treeId))
  } catch (err) {
    console.error('[redis:sub] subscribe failed:', err)
  }
}

/** Call once the room is actually dropped — not just when the last client leaves, in case of a reconnect. */
export function unsubscribeRoom(treeId: string): void {
  handlers.delete(treeId)
  sub.unsubscribe(channelOf(treeId), accessChannelOf(treeId)).catch((err) => console.error('[redis:sub] unsubscribe failed:', err))
}

/**
 * Reaches every instance with a room for this tree, including one with no
 * local clients — publish is unconditional, unlike the room lookup it
 * accompanies in applyTreeEvent.
 */
export function publishEvent(treeId: string, event: TreeEvent): void {
  const msg: WireMessage = { type: 'event', originId: INSTANCE_ID, event }
  pub.publish(channelOf(treeId), JSON.stringify(msg)).catch((err) => console.error('[redis:pub] publish failed:', err))
}

/**
 * Unconditional for the same reason publishEvent is: the delete can land on an
 * instance with no room for this tree, and its collaborators are on the others.
 */
export function publishTreeDeleted(treeId: string): void {
  const msg: WireMessage = { type: 'tree-deleted', originId: INSTANCE_ID }
  pub.publish(channelOf(treeId), JSON.stringify(msg)).catch((err) => console.error('[redis:pub] publish failed:', err))
}

/** Unconditional, like publishTreeDeleted: the removed member's sockets can be on any instance. */
export function publishMemberRemoved(treeId: string, userId: string): void {
  const msg: WireMessage = { type: 'member-removed', originId: INSTANCE_ID, userId }
  pub.publish(accessChannelOf(treeId), JSON.stringify(msg)).catch((err) => console.error('[redis:pub] publish failed:', err))
}

/** Only ever called by the instance actually holding the socket the update came from. */
export function publishAwareness(treeId: string, update: Uint8Array): void {
  const msg: WireMessage = { type: 'awareness', originId: INSTANCE_ID, update: Buffer.from(update).toString('base64') }
  pub.publish(channelOf(treeId), JSON.stringify(msg)).catch((err) => console.error('[redis:pub] publish failed:', err))
}
