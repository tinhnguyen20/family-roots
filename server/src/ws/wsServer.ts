import { WebSocketServer } from 'ws'
import type { Server } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { URL } from 'node:url'
import { env } from '../env.js'
import { verifyAccessToken } from '../lib/jwt.js'
import { requireTreeRole } from '../lib/roles.js'
import { HttpError } from '../middleware/errorHandler.js'
import { CLOSE_TREE_UNAVAILABLE } from './roomClients.js'
import { handleYjsConnection } from './yjsRooms.js'

export function attachWsServer(httpServer: Server) {
  // Without a cap the largest frame a client can send sets this process's
  // memory ceiling, and nothing else here bounds it.
  const wss = new WebSocketServer({ noServer: true, maxPayload: env.wsMaxPayloadBytes })

  httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url ?? '', `http://${req.headers.host}`)

    // Only handle /yjs/<treeId> paths
    const match = url.pathname.match(/^\/yjs\/([^/]+)$/)
    if (!match) {
      socket.destroy()
      return
    }

    const treeId = match[1]
    const token = url.searchParams.get('token') ?? ''

    let userId: string
    try {
      const payload = verifyAccessToken(token)
      userId = payload.sub
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      // The client sends its sync step 1 the instant the socket opens, and what
      // follows here is two database round-trips. Without a listener attached
      // synchronously that first frame arrives with nothing listening and is
      // dropped: the server never answers with its state, the client's Y.Doc
      // stays empty, and every later broadcast reaches it as a partial view of
      // the tree — which the editor then reconciles over the real one.
      const buffered: Buffer[] = []
      const buffer = (data: Buffer) => buffered.push(data)
      ws.on('message', buffer)

      // A close during setup would reach the room's handler after it had already
      // fired, leaving this socket in the room's client list for good — and a
      // room whose client list never empties is never dropped.
      let closedDuringSetup = false
      const noteClose = () => { closedDuringSetup = true }
      ws.on('close', noteClose)

      const detachSetupHandlers = () => {
        ws.off('message', buffer)
        ws.off('close', noteClose)
      }

      void (async () => {
        try {
          await requireTreeRole(treeId, userId, 'VIEWER')

          if (closedDuringSetup) return

          await handleYjsConnection(ws, treeId)
          ws.off('close', noteClose)

          // Hand the setup's mail to the handler that has now been registered,
          // in the order it arrived. Synchronous, so nothing can interleave.
          ws.off('message', buffer)
          for (const data of buffered) ws.emit('message', data)
        } catch (err) {
          detachSetupHandlers()

          // Only an HttpError is this user being told no. Everything else here
          // reaches Postgres — the membership lookup, then the room's hydration
          // — so a blip in either used to reject this promise with nothing to
          // catch it. Node turns an unhandled rejection into a process exit, so
          // one failed join took down every other collaborator on the instance.
          if (err instanceof HttpError) {
            ws.close(CLOSE_TREE_UNAVAILABLE, 'Forbidden')
            return
          }

          // 1011 rather than 4003, because the client should come back: this is
          // the server having a bad moment, not a permission it will never get.
          console.error(`[ws] setup failed for tree ${treeId}:`, err)
          ws.close(1011, 'Setup failed')
        }
      })()
    })
  })

  console.log('[ws] WebSocket server attached at /yjs/<treeId>')
}
