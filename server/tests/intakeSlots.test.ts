/**
 * The intake slots: how many photo intakes one instance runs at once
 * (docs/specs/person-photos.md, "Photo intake": "Intake is bounded per instance").
 *
 * An upload that finds every slot busy waits briefly; if none frees in that time
 * it is turned away (the route answers 503 with when to try again).
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createIntakeSlots } from '../src/photos/intakeSlots.js'

const WAIT_MS = 40
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('the intake slots', () => {
  it('grants as many intakes at once as there are slots, straight away', async () => {
    const slots = createIntakeSlots(2)
    const first = await slots.acquire(WAIT_MS)
    const second = await slots.acquire(WAIT_MS)
    assert.equal(typeof first, 'function')
    assert.equal(typeof second, 'function')
  })

  it('turns away an intake that finds every slot busy for the whole wait', async () => {
    const slots = createIntakeSlots(2)
    await slots.acquire(WAIT_MS)
    await slots.acquire(WAIT_MS)
    const started = Date.now()
    const third = await slots.acquire(WAIT_MS)
    assert.equal(third, null)
    assert.ok(Date.now() - started >= WAIT_MS - 5, 'it waited before giving up')
  })

  it('hands a slot freed during the wait to the intake that was waiting', async () => {
    const slots = createIntakeSlots(1)
    const release = (await slots.acquire(WAIT_MS))!
    const waiting = slots.acquire(1000)
    await sleep(5)
    release()
    assert.equal(typeof (await waiting), 'function')
  })

  it('serves waiting intakes in the order they arrived', async () => {
    const slots = createIntakeSlots(1)
    const release = (await slots.acquire(WAIT_MS))!
    const order: string[] = []
    const a = slots.acquire(1000).then((r) => { order.push('a'); return r })
    const b = slots.acquire(1000).then((r) => { order.push('b'); return r })
    release()
    ;(await a)!()
    await b
    assert.deepEqual(order, ['a', 'b'])
  })

  it('frees a slot only once, however many times its release is called', async () => {
    const slots = createIntakeSlots(1)
    const release = (await slots.acquire(WAIT_MS))!
    release()
    release()
    assert.equal(typeof (await slots.acquire(WAIT_MS)), 'function')
    assert.equal(await slots.acquire(WAIT_MS), null)
  })

  it('does not give a slot to an intake that has already been turned away', async () => {
    const slots = createIntakeSlots(1)
    const release = (await slots.acquire(WAIT_MS))!
    assert.equal(await slots.acquire(10), null)
    release()
    // The slot is free, not held for the intake that gave up.
    assert.equal(typeof (await slots.acquire(10)), 'function')
  })
})
