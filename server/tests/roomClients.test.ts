import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRoomClients, type RoomClients } from '../src/ws/roomClients.js'
import { createFakeSocket, CLOSED, type FakeSocket } from './fakes/fakeSocket.js'

const LIMITS = {
  maxBufferedBytes: 1000,
  slowClientGraceMs: 10_000,
  pingIntervalMs: 30_000,
  maxMissedPongs: 2,
}

const frame = (n: number) => new Uint8Array([n])

function harness(over: Partial<typeof LIMITS> = {}): { clients: RoomClients; sockets: FakeSocket[] } {
  const clients = createRoomClients({ ...LIMITS, ...over })
  return { clients, sockets: [] }
}

describe('room clients', () => {
  it('broadcasts to everyone but the sender', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    const b = createFakeSocket()
    const c = createFakeSocket()
    for (const s of [a, b, c]) clients.admit(s)

    clients.broadcast(frame(7), a)

    assert.deepEqual(a.sent, [], 'no echo to the origin')
    assert.deepEqual(b.sent, [frame(7)])
    assert.deepEqual(c.sent, [frame(7)])
  })

  it('reaches everyone when the origin is null', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    const b = createFakeSocket()
    clients.admit(a)
    clients.admit(b)

    clients.broadcast(frame(1), null)

    assert.equal(a.sent.length, 1)
    assert.equal(b.sent.length, 1)
  })

  it('never sends to a socket that is no longer open', () => {
    const { clients } = harness()
    const gone = createFakeSocket()
    clients.admit(gone)
    gone.setReadyState(CLOSED)

    clients.broadcast(frame(1), null)

    assert.deepEqual(gone.sent, [])
  })

  it('keeps sending to a client that is behind but still draining', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const slow = createFakeSocket()
    clients.admit(slow)

    slow.setBuffered(5000)
    clients.broadcast(frame(1), null)
    t.mock.timers.tick(9000)
    clients.broadcast(frame(2), null)

    assert.equal(slow.sent.length, 2, 'inside the grace, frames still go out')
    assert.deepEqual(slow.closes, [])
  })

  it('disconnects a client that stays behind past the grace', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const stuck = createFakeSocket()
    clients.admit(stuck)

    stuck.setBuffered(5000)
    clients.broadcast(frame(1), null)
    t.mock.timers.tick(11_000)
    clients.broadcast(frame(2), null)

    assert.equal(stuck.sent.length, 1, 'the second frame was not queued onto a hopeless socket')
    assert.deepEqual(stuck.closes, [{ code: 1013, reason: 'Too far behind' }])
  })

  it('forgives a client that catches up', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const recovering = createFakeSocket()
    clients.admit(recovering)

    recovering.setBuffered(5000)
    clients.broadcast(frame(1), null)
    t.mock.timers.tick(9000)
    recovering.setBuffered(0)
    clients.broadcast(frame(2), null)
    t.mock.timers.tick(30_000)
    recovering.setBuffered(5000)
    clients.broadcast(frame(3), null)

    assert.equal(recovering.sent.length, 3)
    assert.deepEqual(recovering.closes, [], 'the clock restarted when it drained')
  })

  it('a slow client does not stop the others being served', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const stuck = createFakeSocket()
    const healthy = createFakeSocket()
    clients.admit(stuck)
    clients.admit(healthy)

    stuck.setBuffered(5000)
    clients.broadcast(frame(1), null)
    t.mock.timers.tick(11_000)
    clients.broadcast(frame(2), null)

    assert.deepEqual(stuck.closes.length, 1)
    assert.equal(healthy.sent.length, 2)
  })

  it('pings on the heartbeat and terminates a socket that stops answering', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const quiet = createFakeSocket()
    clients.admit(quiet)

    t.mock.timers.tick(30_000)
    assert.equal(quiet.pings, 1)
    assert.equal(quiet.terminated, false)

    t.mock.timers.tick(30_000)
    assert.equal(quiet.pings, 2)
    assert.equal(quiet.terminated, false, 'two missed pongs is the limit, not one')

    t.mock.timers.tick(30_000)
    assert.equal(quiet.terminated, true)
  })

  it('leaves a socket alone while it answers', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const live = createFakeSocket()
    clients.admit(live)

    for (let i = 0; i < 10; i++) {
      t.mock.timers.tick(30_000)
      live.pong()
    }

    assert.equal(live.terminated, false)
    assert.equal(live.pings, 10)
  })

  it('hands back the awareness ids a socket spoke for, once', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    const b = createFakeSocket()
    clients.admit(a)
    clients.admit(b)

    clients.attribute(a, [11, 12], [])
    clients.attribute(b, [21], [])
    clients.attribute(a, [], [11])

    assert.deepEqual(clients.drop(a), [12], 'the withdrawn id is not returned')
    assert.deepEqual(clients.drop(a), [], 'dropping twice frees nothing twice')
    assert.deepEqual(clients.drop(b), [21])
  })

  it('ignores attribution from an origin that is not a socket', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    clients.admit(a)

    clients.attribute('redis', [99], [])
    clients.attribute(null, [98], [])

    assert.deepEqual(clients.drop(a), [], 'no local socket speaks for a relayed id')
  })

  it('stops talking to a dropped socket', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    clients.admit(a)
    clients.drop(a)

    clients.broadcast(frame(1), null)
    clients.send(a, frame(2))

    assert.deepEqual(a.sent, [])
    assert.equal(clients.size, 0)
  })

  it('admitting twice does not double-serve', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    clients.admit(a)
    clients.admit(a)

    clients.broadcast(frame(1), null)

    assert.equal(a.sent.length, 1)
    assert.equal(clients.size, 1)
  })

  it('closes every socket at once, with the reason it was given', () => {
    const { clients } = harness()
    const a = createFakeSocket()
    const b = createFakeSocket()
    clients.admit(a)
    clients.admit(b)

    clients.closeAll(4003, 'Tree deleted')

    assert.deepEqual(a.closes, [{ code: 4003, reason: 'Tree deleted' }])
    assert.deepEqual(b.closes, [{ code: 4003, reason: 'Tree deleted' }])
  })

  it('has nobody left to talk to once closed and disposed', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const a = createFakeSocket()
    clients.admit(a)

    clients.closeAll(4003, 'Tree deleted')
    clients.dispose()
    clients.broadcast(frame(1), null)
    t.mock.timers.tick(300_000)

    assert.deepEqual(a.sent, [])
    assert.equal(a.pings, 0)
    assert.deepEqual(clients.drop(a), [], 'the close handler finding nothing is the expected path')
  })

  it('dispose stops the heartbeat', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const { clients } = harness()
    const a = createFakeSocket()
    clients.admit(a)

    clients.dispose()
    t.mock.timers.tick(300_000)

    assert.equal(a.pings, 0)
    assert.equal(a.terminated, false)
    assert.equal(clients.size, 0)
  })
})

describe('room clients heartbeat lifetime', () => {
  it('does not tick until somebody is connected', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const clients = createRoomClients(LIMITS)

    // A room can fail to hydrate after this point; an interval started eagerly
    // would outlive the half-built room and ping nothing, forever.
    t.mock.timers.tick(300_000)

    const late = createFakeSocket()
    clients.admit(late)
    t.mock.timers.tick(30_000)

    assert.equal(late.pings, 1, 'the first tick came after the first socket')
  })

  it('stops ticking once the last socket leaves, and starts again on the next', (t) => {
    t.mock.timers.enable({ apis: ['setInterval', 'Date'] })
    const clients = createRoomClients(LIMITS)
    const first = createFakeSocket()
    clients.admit(first)
    t.mock.timers.tick(30_000)
    assert.equal(first.pings, 1)

    clients.drop(first)
    t.mock.timers.tick(300_000)
    assert.equal(first.pings, 1, 'a dropped socket is never pinged again')

    const second = createFakeSocket()
    clients.admit(second)
    t.mock.timers.tick(30_000)
    assert.equal(second.pings, 1, 'the heartbeat came back with the next socket')
  })
})
