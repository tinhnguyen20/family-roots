/**
 * The sockets one room is talking to, and everything that can go wrong with them.
 *
 * Before this, nothing owned a connected client. `send()` checked `readyState`
 * and stopped there, the client list and the awareness bookkeeping were two
 * containers on the Room, and each fan-out site spelled the skip-the-sender rule
 * out again. What nobody spelled out anywhere is what failed under load: a
 * viewer whose link stalls buffers without limit inside this process, and a
 * half-open socket — one whose TCP connection is gone but whose `close` never
 * arrives — stays in the client list for good.
 *
 * So one module owns a socket's whole story: delivery, backpressure, liveness,
 * and the awareness clientIDs it speaks for.
 *
 * Deliberately knows nothing about Yjs or `ws`: it talks to `ClientSocket`,
 * which the real `WebSocket` satisfies and a test fake can too.
 */

/** The slice of a WebSocket this module uses. `ws.WebSocket` satisfies it. */
export interface ClientSocket {
  readonly readyState: number
  readonly bufferedAmount: number
  send(data: Uint8Array): void
  close(code: number, reason: string): void
  terminate(): void
  ping(): void
  on(event: 'pong', listener: () => void): unknown
}

export interface RoomClientLimits {
  /** Queued bytes past which a socket is considered behind. */
  maxBufferedBytes: number
  /** How long a socket may stay behind before it is disconnected. */
  slowClientGraceMs: number
  /** How often to ping, and to re-check who is behind. */
  pingIntervalMs: number
  /** Pings that may go unanswered before the socket is assumed dead. */
  maxMissedPongs: number
}

/** Who is on the other end of a socket, and until when they may stay. */
export interface ClientIdentity {
  userId: string
  /** When the access token that opened it expires. The socket is closed then. */
  sessionExpiresAt: Date
}

export interface RoomClients {
  /** Start talking to a socket. */
  admit(socket: ClientSocket, identity: ClientIdentity): void
  /** Stop talking to it. Returns the awareness clientIDs it still spoke for. */
  drop(socket: ClientSocket): number[]
  /** To one socket. The same backpressure rules apply. */
  send(socket: ClientSocket, bytes: Uint8Array): void
  /** To everyone but `from`. Pass null to reach everyone. */
  broadcast(bytes: Uint8Array, from: unknown): void
  /** Record which awareness clientIDs a socket announced or withdrew. */
  attribute(from: unknown, added: number[], removed: number[]): void
  /** Close every socket. For a room that is ending with people still in it. */
  closeAll(code: number, reason: string): void
  /** Close every socket one person has open. For someone who has lost access. */
  closeUser(userId: string, code: number, reason: string): void
  /** Sockets currently admitted. */
  readonly size: number
  /** Stop the heartbeat. Called when the room is unloaded. */
  dispose(): void
}

const OPEN = 1

const MAX_TIMEOUT_MS = 2 ** 31 - 1

/**
 * 1013 Try Again Later, not 1008 or a private code: y-websocket reconnects on a
 * close, and a reconnect is exactly the repair this needs — the client comes
 * back and resyncs from the server's state vector.
 */
const CLOSE_TOO_SLOW = 1013

/**
 * No such tree for this person, the one answer whether they were never in it or
 * it has since been deleted. Private, unlike the code above, because this one is
 * final: the client stops reconnecting when it hears it, and one that slept
 * through the delete gets the same answer on its way back in.
 */
export const CLOSE_TREE_UNAVAILABLE = 4003

/**
 * The credentials that opened this socket have expired. Not final: the client
 * asks for a new ticket, which re-checks who it is and whether it is still a
 * member, and comes back. Without this a socket outlived logout, and a removal
 * the relay never delivered, for as long as it stayed up.
 */
export const CLOSE_SESSION_EXPIRED = 4001

/**
 * This person was removed from the tree. Final, like 4003, but the client says
 * so rather than telling them the tree was deleted.
 */
export const CLOSE_ACCESS_REVOKED = 4004

interface Entry {
  socket: ClientSocket
  userId: string
  /** Closes the socket when its session expires. */
  expiryTimer: ReturnType<typeof setTimeout>
  /** Awareness clientIDs this socket announced and has not withdrawn. */
  awarenessIds: Set<number>
  /** When it first went over the buffer mark; null while it is keeping up. */
  behindSince: number | null
  missedPongs: number
}

export function createRoomClients(limits: RoomClientLimits): RoomClients {
  const entries = new Map<ClientSocket, Entry>()

  function deliver(entry: Entry, bytes: Uint8Array) {
    const socket = entry.socket
    if (socket.readyState !== OPEN) return

    if (socket.bufferedAmount > limits.maxBufferedBytes) {
      const now = Date.now()
      if (entry.behindSince === null) {
        entry.behindSince = now
      } else if (now - entry.behindSince > limits.slowClientGraceMs) {
        // Disconnect rather than skip the frame. A Yjs update is a delta, so a
        // frame withheld here is a change this client never learns about — its
        // canvas would quietly disagree with everyone else's for as long as it
        // stayed connected. Cutting it is the honest repair: it reconnects and
        // resyncs. Until the grace is up we keep sending, so a big initial sync
        // draining slowly is not mistaken for a stuck client.
        socket.close(CLOSE_TOO_SLOW, 'Too far behind')
        return
      }
    } else {
      entry.behindSince = null
    }

    socket.send(bytes)
  }

  function sweep() {
    for (const entry of entries.values()) {
      if (entry.missedPongs >= limits.maxMissedPongs) {
        // Half-open: the peer is gone but no close ever arrived. Terminating
        // makes one fire, which is what gives the room's hold back.
        entry.socket.terminate()
        continue
      }
      entry.missedPongs += 1
      entry.socket.ping()
    }
  }

  /**
   * Runs only while somebody is connected.
   *
   * Starting it in the constructor instead would leave a live interval behind
   * every time a room failed to load — the hydration that follows can reject,
   * and the half-built room is then unreachable but still pinging.
   */
  let timer: ReturnType<typeof setInterval> | null = null

  function startHeartbeat() {
    if (timer) return
    timer = setInterval(sweep, limits.pingIntervalMs)
    // Never the reason the process stays alive.
    if (typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref()
    }
  }

  function stopHeartbeat() {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  return {
    admit(socket, identity) {
      if (entries.has(socket)) return
      const expiryTimer = setTimeout(
        () => socket.close(CLOSE_SESSION_EXPIRED, 'Session expired'),
        // Node fires a delay past its maximum after 1ms, not never.
        Math.min(MAX_TIMEOUT_MS, Math.max(0, identity.sessionExpiresAt.getTime() - Date.now())),
      )
      // Never the reason the process stays alive.
      if (typeof (expiryTimer as { unref?: () => void }).unref === 'function') {
        (expiryTimer as { unref: () => void }).unref()
      }
      const entry: Entry = {
        socket,
        userId: identity.userId,
        expiryTimer,
        awarenessIds: new Set(),
        behindSince: null,
        missedPongs: 0,
      }
      entries.set(socket, entry)
      socket.on('pong', () => {
        entry.missedPongs = 0
      })
      startHeartbeat()
    },

    drop(socket) {
      const entry = entries.get(socket)
      if (!entry) return []
      clearTimeout(entry.expiryTimer)
      entries.delete(socket)
      if (entries.size === 0) stopHeartbeat()
      return [...entry.awarenessIds]
    },

    send(socket, bytes) {
      const entry = entries.get(socket)
      if (entry) deliver(entry, bytes)
    },

    broadcast(bytes, from) {
      for (const entry of entries.values()) {
        if (entry.socket === from) continue
        deliver(entry, bytes)
      }
    },

    attribute(from, added, removed) {
      // A non-socket origin — 'redis', null — is simply not in the map, which is
      // the right answer: nothing local speaks for those ids.
      const entry = entries.get(from as ClientSocket)
      if (!entry) return
      for (const clientId of added) entry.awarenessIds.add(clientId)
      for (const clientId of removed) entry.awarenessIds.delete(clientId)
    },

    closeAll(code, reason) {
      for (const entry of entries.values()) entry.socket.close(code, reason)
    },

    closeUser(userId, code, reason) {
      for (const entry of entries.values()) {
        if (entry.userId === userId) entry.socket.close(code, reason)
      }
    },

    get size() {
      return entries.size
    },

    dispose() {
      stopHeartbeat()
      for (const entry of entries.values()) clearTimeout(entry.expiryTimer)
      entries.clear()
    },
  }
}
