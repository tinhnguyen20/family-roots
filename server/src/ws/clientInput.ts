import type * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'

/**
 * Everything a WebSocket client sends the server is read here, and none of it is
 * trusted: the bytes are whatever the other end chose. Neither function throws.
 * Both run inside socket event listeners, where an exception is uncaught and
 * takes the whole process down, and with it every collaborator on the instance.
 */

export const MESSAGE_SYNC = 0
export const MESSAGE_AWARENESS = 1

/**
 * The tree an upgrade request asks for and the ticket it offers, or null for
 * anything that is not a well-formed `/yjs/<treeId>`. The ticket is a one-time
 * pass from POST /api/trees/:id/ws-ticket; an access token here is not read.
 *
 * The base URL is fixed because only the path and query are read, and the Host
 * header is the client's to choose (`Host: [` used to be enough to crash the
 * server). A fixed base is not enough on its own, though: `GET //[` reaches
 * here as is and still makes `new URL` throw.
 */
export function parseUpgradeTarget(requestTarget: string | undefined): { treeId: string; ticket: string } | null {
  let url: URL
  try {
    url = new URL(requestTarget ?? '', 'http://localhost')
  } catch {
    return null
  }
  const match = url.pathname.match(/^\/yjs\/([^/]+)$/)
  if (!match) return null
  return { treeId: match[1], ticket: url.searchParams.get('ticket') ?? '' }
}

/** What became of one frame: the reply to send back, if any, or a frame that did not decode. */
export type ClientMessageOutcome = { reply: Uint8Array | null } | 'malformed'

/**
 * Reads one frame from a client.
 *
 * Of the sync protocol, only a client's state request is answered. Its document
 * updates (sync step 2, and updates) are dropped, never applied: clients mutate
 * through REST, where the role check, validation and the WAL are. An update
 * applied here skipped all three. It reached every collaborator and the persisted
 * YjsDoc, and no EventLog row could undo it. Membership was the only check, so a
 * VIEWER could rewrite the tree. Every client still sends a step 2 in reply to
 * the server's step 1, so a dropped one is ordinary, not malformed.
 *
 * Awareness is applied with `origin` as the transaction origin: the room's
 * awareness handler reads that to learn which clientIDs this socket speaks for.
 */
export function readClientMessage(
  data: Uint8Array,
  doc: Y.Doc,
  awareness: awarenessProtocol.Awareness,
  origin: unknown,
): ClientMessageOutcome {
  try {
    const decoder = decoding.createDecoder(data)
    const messageType = decoding.readVarUint(decoder)

    if (messageType === MESSAGE_SYNC) {
      if (decoding.readVarUint(decoder) !== syncProtocol.messageYjsSyncStep1) return { reply: null }
      const reply = encoding.createEncoder()
      encoding.writeVarUint(reply, MESSAGE_SYNC)
      syncProtocol.readSyncStep1(decoder, reply, doc)
      return { reply: encoding.toUint8Array(reply) }
    }

    if (messageType === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(decoder), origin)
    }
    return { reply: null }
  } catch {
    return 'malformed'
  }
}
