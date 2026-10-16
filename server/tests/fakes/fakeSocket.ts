import type { ClientSocket } from '../../src/ws/roomClients.js'

export const OPEN = 1
export const CLOSING = 2
export const CLOSED = 3

export interface FakeSocket extends ClientSocket {
  /** Every frame that actually reached the socket. */
  readonly sent: Uint8Array[]
  readonly pings: number
  readonly closes: Array<{ code: number; reason: string }>
  readonly terminated: boolean
  /** Pretend the kernel buffer is this full. */
  setBuffered(bytes: number): void
  setReadyState(state: number): void
  /** Answer a ping, the way a live peer would. */
  pong(): void
}

/**
 * The in-memory adapter at the RoomClients socket seam. Lets a test hold a
 * client at an arbitrary bufferedAmount, or let it go quiet, without a network.
 */
export function createFakeSocket(): FakeSocket {
  const sent: Uint8Array[] = []
  const closes: Array<{ code: number; reason: string }> = []
  const pongListeners: Array<() => void> = []
  let buffered = 0
  let readyState = OPEN
  let pings = 0
  let terminated = false

  return {
    sent,
    closes,
    get pings() {
      return pings
    },
    get terminated() {
      return terminated
    },
    get readyState() {
      return readyState
    },
    get bufferedAmount() {
      return buffered
    },
    send(data) {
      sent.push(data)
    },
    close(code, reason) {
      closes.push({ code, reason })
      readyState = CLOSING
    },
    terminate() {
      terminated = true
      readyState = CLOSED
    },
    ping() {
      pings += 1
    },
    on(_event, listener) {
      pongListeners.push(listener)
      return undefined
    },
    setBuffered(bytes) {
      buffered = bytes
    },
    setReadyState(state) {
      readyState = state
    },
    pong() {
      for (const listener of pongListeners) listener()
    },
  }
}
