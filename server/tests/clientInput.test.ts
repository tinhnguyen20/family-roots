import { afterEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import { MESSAGE_AWARENESS, MESSAGE_SYNC, parseUpgradeTarget, readClientMessage } from '../src/ws/clientInput.js'
import type { PersonNode } from '../src/ws/types.js'

const person = (id: string, name: string): PersonNode => ({
  id, name, nicknames: [], birth: '', death: '', notes: '', photoUrl: '', sex: '', x: 0, y: 0,
})

// An Awareness runs an interval for as long as it lives, which would keep the
// test process up forever. Each one made here is destroyed after its test.
const awarenesses: awarenessProtocol.Awareness[] = []
function awarenessOf(doc: Y.Doc): awarenessProtocol.Awareness {
  const awareness = new awarenessProtocol.Awareness(doc)
  awarenesses.push(awareness)
  return awareness
}

/** A room's doc and awareness, holding one person. */
function room() {
  const doc = new Y.Doc()
  doc.getMap<PersonNode>('persons').set('ada', person('ada', 'Ada Hoang'))
  return { doc, awareness: awarenessOf(doc) }
}

function frame(write: (e: encoding.Encoder) => void): Uint8Array {
  const e = encoding.createEncoder()
  write(e)
  return encoding.toUint8Array(e)
}

const personIds = (doc: Y.Doc) => [...doc.getMap<PersonNode>('persons').keys()].sort()

describe('readClientMessage', () => {
  afterEach(() => {
    for (const awareness of awarenesses.splice(0)) awareness.destroy()
  })

  it("answers a client's state request with the tree", () => {
    const { doc, awareness } = room()
    const client = new Y.Doc()

    const outcome = readClientMessage(
      frame((e) => { encoding.writeVarUint(e, MESSAGE_SYNC); syncProtocol.writeSyncStep1(e, client) }),
      doc, awareness, null,
    )

    assert.notEqual(outcome, 'malformed')
    const reply = (outcome as { reply: Uint8Array }).reply
    assert.ok(reply, 'a state request is answered')
    const decoder = decoding.createDecoder(reply)
    assert.equal(decoding.readVarUint(decoder), MESSAGE_SYNC)
    syncProtocol.readSyncMessage(decoder, encoding.createEncoder(), client, null)
    assert.deepEqual(personIds(client), ['ada'])
  })

  it('never applies a document change a client sends, whatever the message', () => {
    const { doc, awareness } = room()
    // A client that has synced the tree, then deletes a person and adds one of its own.
    const client = new Y.Doc()
    Y.applyUpdate(client, Y.encodeStateAsUpdate(doc))
    const before = Y.encodeStateVector(client)
    client.getMap<PersonNode>('persons').delete('ada')
    client.getMap<PersonNode>('persons').set('mallory', person('mallory', 'Mallory'))

    const asUpdate = frame((e) => {
      encoding.writeVarUint(e, MESSAGE_SYNC)
      syncProtocol.writeUpdate(e, Y.encodeStateAsUpdate(client, before))
    })
    const asStep2 = frame((e) => { encoding.writeVarUint(e, MESSAGE_SYNC); syncProtocol.writeSyncStep2(e, client) })

    // Both are real writes: the protocol's own reader, which the server used to call, applies them.
    for (const message of [asUpdate, asStep2]) {
      const control = new Y.Doc()
      Y.applyUpdate(control, Y.encodeStateAsUpdate(doc))
      const decoder = decoding.createDecoder(message)
      decoding.readVarUint(decoder)
      syncProtocol.readSyncMessage(decoder, encoding.createEncoder(), control, null)
      assert.deepEqual(personIds(control), ['mallory'])
    }

    for (const message of [asUpdate, asStep2]) {
      // Not malformed: every client sends a step 2, and closing on it would cut them all off.
      assert.deepEqual(readClientMessage(message, doc, awareness, null), { reply: null })
    }
    assert.deepEqual(personIds(doc), ['ada'])
  })

  it('applies awareness under the socket it came from', () => {
    const { doc, awareness } = room()
    const client = awarenessOf(new Y.Doc())
    client.setLocalState({ user: { name: 'Collab User' } })
    const socket = {}
    let origin: unknown
    awareness.on('update', (_change: unknown, o: unknown) => { origin = o })

    const outcome = readClientMessage(
      frame((e) => {
        encoding.writeVarUint(e, MESSAGE_AWARENESS)
        encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(client, [client.clientID]))
      }),
      doc, awareness, socket,
    )

    assert.deepEqual(outcome, { reply: null })
    assert.deepEqual(awareness.getStates().get(client.clientID), { user: { name: 'Collab User' } })
    assert.equal(origin, socket)
  })

  it('ignores message types it does not know', () => {
    const { doc, awareness } = room()
    for (const message of [Uint8Array.from([7]), Uint8Array.from([MESSAGE_SYNC, 9])]) {
      assert.deepEqual(readClientMessage(message, doc, awareness, null), { reply: null })
    }
  })

  it('reports a frame that does not decode instead of throwing', () => {
    const { doc, awareness } = room()
    const garbageAwareness = frame((e) => {
      encoding.writeVarUint(e, MESSAGE_AWARENESS)
      encoding.writeVarUint8Array(e, frame((inner) => {
        encoding.writeVarUint(inner, 1) // one entry
        encoding.writeVarUint(inner, 42) // clientID
        encoding.writeVarUint(inner, 1) // clock
        encoding.writeVarString(inner, '{not json')
      }))
    })

    const cases: Array<[string, Uint8Array]> = [
      ['an empty frame', new Uint8Array()],
      ['a sync frame with no subtype', Uint8Array.from([MESSAGE_SYNC])],
      ['a state request with no state vector', Uint8Array.from([MESSAGE_SYNC, syncProtocol.messageYjsSyncStep1])],
      ['a state vector longer than the frame', Uint8Array.from([MESSAGE_SYNC, syncProtocol.messageYjsSyncStep1, 200])],
      ['an awareness frame with no payload', Uint8Array.from([MESSAGE_AWARENESS])],
      ['awareness that is not JSON', garbageAwareness],
    ]
    for (const [label, message] of cases) {
      assert.equal(readClientMessage(message, doc, awareness, null), 'malformed', label)
    }
    assert.deepEqual(personIds(doc), ['ada'])
  })
})

describe('parseUpgradeTarget', () => {
  it('reads the tree and the ticket', () => {
    assert.deepEqual(parseUpgradeTarget('/yjs/tree1?ticket=abc'), { treeId: 'tree1', ticket: 'abc' })
    assert.deepEqual(parseUpgradeTarget('/yjs/tree1'), { treeId: 'tree1', ticket: '' })
  })

  it('does not read an access token: the token no longer travels in the url', () => {
    assert.deepEqual(parseUpgradeTarget('/yjs/tree1?token=eyJhbGciOi'), { treeId: 'tree1', ticket: '' })
  })

  it('refuses anything that is not a room', () => {
    for (const target of [undefined, '/', '/yjs/', '/yjs/a/b', '/api/trees']) {
      assert.equal(parseUpgradeTarget(target), null, String(target))
    }
  })

  it('refuses a target URL cannot parse, instead of throwing', () => {
    // Node delivers these as they are; each made `new URL` throw in the upgrade listener.
    for (const target of ['//[', '//[/yjs/t', 'http://[/yjs/t']) {
      assert.equal(parseUpgradeTarget(target), null, target)
    }
  })
})
