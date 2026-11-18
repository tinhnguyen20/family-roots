import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { intakePhoto, type IntakeLimits } from '../src/photos/intake.js'
import { keepPhoto } from '../src/photos/store.js'
import { createMemoryPhotoStore } from './fakes/memoryPhotoStore.js'

const LIMITS: IntakeLimits = {
  maxBytes: 2 * 1024 * 1024,
  maxPixels: 4_000_000,
  storedSide: 320,
  storedMaxBytes: 64 * 1024,
}

const picture = (width = 200, height = 200) =>
  sharp({ create: { width, height, channels: 3, background: { r: 30, g: 140, b: 90 } } }).jpeg().toBuffer()

const upload = async (treeId: string, bytes?: Buffer, declaredType = 'image/jpeg') => ({
  treeId,
  uploaderId: 'u1',
  bytes: bytes ?? (await picture()),
  declaredType,
})

describe('keeping a photo', () => {
  it('stores the picture intake made, readable back byte for byte at its address', async () => {
    const store = createMemoryPhotoStore()
    const bytes = await picture(500, 300)

    const kept = await keepPhoto(store, LIMITS, await upload('t1', bytes))

    assert.ok(kept.ok)
    assert.match(kept.address, /^\/trees\/t1\/photos\/[A-Za-z0-9_-]{1,64}$/)
    assert.equal(kept.address, `/trees/t1/photos/${kept.photoId}`)
    const made = await intakePhoto(bytes, 'image/jpeg', LIMITS)
    assert.ok(made.ok)
    assert.deepEqual(await store.get('t1', kept.photoId), made.jpeg)
  })

  it('records who uploaded it and its size', async () => {
    const store = createMemoryPhotoStore()

    const kept = await keepPhoto(store, LIMITS, await upload('t1', await picture(500, 300)))

    assert.ok(kept.ok)
    const record = store.record(kept.photoId)
    assert.equal(record?.uploaderId, 'u1')
    assert.equal(record?.treeId, 't1')
    assert.deepEqual([record?.width, record?.height], [300, 300])
    assert.equal(record?.byteSize, (await store.get('t1', kept.photoId))?.length)
  })

  it('stores nothing for a refused picture, and says why', async () => {
    const store = createMemoryPhotoStore()

    const kept = await keepPhoto(store, LIMITS, await upload('t1', Buffer.from('GIF89a not really'), 'image/gif'))

    assert.deepEqual(kept, { ok: false, code: 'not-jpeg-or-png' })
    assert.deepEqual(store.photoIds('t1'), [])
  })

  it('gives each photo its own address', async () => {
    const store = createMemoryPhotoStore()

    const first = await keepPhoto(store, LIMITS, await upload('t1'))
    const second = await keepPhoto(store, LIMITS, await upload('t1'))

    assert.ok(first.ok && second.ok)
    assert.notEqual(first.photoId, second.photoId)
  })

  it('does not hand out a photo under another tree', async () => {
    const store = createMemoryPhotoStore()

    const kept = await keepPhoto(store, LIMITS, await upload('t1'))

    assert.ok(kept.ok)
    assert.equal(await store.get('t2', kept.photoId), null)
    assert.equal(await store.get('t1', 'no-such-photo'), null)
  })

  it('removing a tree removes all of its photos and no other tree’s', async () => {
    const store = createMemoryPhotoStore()
    const a = await keepPhoto(store, LIMITS, await upload('t1'))
    const b = await keepPhoto(store, LIMITS, await upload('t1'))
    const other = await keepPhoto(store, LIMITS, await upload('t2'))
    assert.ok(a.ok && b.ok && other.ok)

    await store.removeTree('t1')

    assert.equal(await store.get('t1', a.photoId), null)
    assert.equal(await store.get('t1', b.photoId), null)
    assert.deepEqual(store.photoIds('t1'), [])
    assert.ok(await store.get('t2', other.photoId), 'the other tree keeps its photo')
  })
})
