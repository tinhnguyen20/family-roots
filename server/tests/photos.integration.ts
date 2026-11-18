/**
 * Photos of the people in a tree, against real instances
 * (docs/specs/person-photos.md, "Seam 4"; the mark and person-write policy from ticket 02)
 *
 * Verifies:
 *   1. A new tree's creator is marked as its starting person
 *   2. The bytes column's storage is EXTERNAL, read from the catalogue
 *   3. A preflight is cached for the longest browsers honour (two hours)
 *   4. The upload checks who is asking before it reads a byte: a viewer with no
 *      person sending too much gets a 403, not a 413; then type, size, intake
 *   5. A photo is served as a JPEG, locked down and cached privately for good,
 *      whatever was uploaded; a refused read is a 404 that is never cached, for a
 *      non-member and for another tree's photo id alike
 *   6. A person's photo is '' or an address of a photo in the same tree, on create
 *      and on update
 *   7. Marks: taken is 409, another person moves it, none clears it, a person not
 *      in the tree is 400, two at once is one 200 and one 409
 *   8. A marked viewer uploads and attaches their own photo, and nothing else;
 *      every other person and relationship route stays at editor
 *   9. Opening the tree and the access list show the marks, without accounts
 *  10. An admin clears a mark but cannot set one
 *  11. Removing a marked person clears the mark; removing the member frees the person
 *  12. The upload limit holds across both instances, before the tree's ceiling,
 *      and both come before the body is read
 *  13. Deleting the tree deletes its photos and their bytes
 *
 * Prerequisites:
 *   - Redis and Postgres reachable at the URLs in server/.env, migrated
 *   - Ports 4015 and 4016 free
 *
 * Safety: the database behind this is real. Everything here is on trees this
 * script made, for accounts it made, and cleanup is scoped to exactly those.
 *
 * Usage:
 *   npm run test:photos
 */

import 'dotenv/config'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import sharp from 'sharp'
import { prisma } from '../src/prisma.js'
import { signAccessToken } from '../src/lib/jwt.js'

// Clear of collab-cluster's 4001, tree-delete's 4011/4012 and access's 4013/4014.
const PORT_A = 4015
const PORT_B = 4016
const API_A = `http://localhost:${PORT_A}/api`
const API_B = `http://localhost:${PORT_B}/api`

/** Small enough that the ceiling is reached in a few uploads past the rate limit. */
const PHOTOS_PER_TREE = 35
const UPLOADS_PER_WINDOW = 30
const UPLOAD_MAX_BYTES = 2 * 1024 * 1024

const ADDRESS = /^\/trees\/([A-Za-z0-9_-]{1,64})\/photos\/([A-Za-z0-9_-]{1,64})$/

// ── ANSI helpers ──────────────────────────────────────────────────
const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`

let passed = 0
let failed = 0
function ok(label: string, detail = '') {
  passed++
  console.log(`  ${green('✓')} ${label}${detail ? `  ${detail}` : ''}`)
}
function fail(label: string, detail = '') {
  failed++
  console.log(`  ${red('✗')} ${label}${detail ? `  ${detail}` : ''}`)
}
function expect(label: string, actual: unknown, wanted: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(wanted)) ok(label)
  else fail(label, `got ${JSON.stringify(actual)}, wanted ${JSON.stringify(wanted)}`)
}
function check(label: string, condition: boolean, detail = '') {
  if (condition) ok(label)
  else fail(label, detail)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ── Instances ─────────────────────────────────────────────────────
const SERVER_DIR = path.resolve(import.meta.dirname, '..')

interface Instance {
  child: ChildProcessWithoutNullStreams
  log(): string
  stop(): void
}

async function waitForHealth(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${port}/api/health`)).ok) return true
    } catch {
      // not up yet
    }
    await sleep(100)
  }
  return false
}

async function startInstance(port: number): Promise<Instance> {
  // node rather than npx, so killing the child kills the server and not a wrapper.
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      PHOTOS_PER_TREE: String(PHOTOS_PER_TREE),
      PHOTO_UPLOADS_PER_WINDOW: String(UPLOADS_PER_WINDOW),
      PHOTO_UPLOAD_MAX_BYTES: String(UPLOAD_MAX_BYTES),
    },
    stdio: 'pipe',
  })
  let output = ''
  child.stdout.on('data', (d) => { output += d.toString() })
  child.stderr.on('data', (d) => { output += d.toString() })

  const instance = { child, log: () => output, stop: () => { child.kill() } }
  if (!(await waitForHealth(port, 15000))) {
    instance.stop()
    throw new Error(`instance on :${port} never became healthy\n${output}`)
  }
  return instance
}

// ── Test utilities ────────────────────────────────────────────────
const CLEANUP_PHONES = Array.from({ length: 12 }, (_, i) => `+155599901${10 + i}`)

async function createUser(phone: string, name: string) {
  const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone, name } })
  return { user, token: signAccessToken({ sub: user.id }) }
}
type Account = Awaited<ReturnType<typeof createUser>>

/**
 * The trees this run made, and any a crashed earlier run left owned by these same
 * accounts (a tree's owner cannot be deleted while it stands); then the accounts.
 */
async function cleanup(treeIds: string[]) {
  await prisma.familyTree.deleteMany({
    where: { OR: [{ id: { in: treeIds } }, { owner: { phone: { in: CLEANUP_PHONES } } }] },
  })
  await prisma.user.deleteMany({ where: { phone: { in: CLEANUP_PHONES } } })
}

interface Reply {
  status: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any
  headers: Headers
  bytes: Buffer
}

async function call(
  base: string,
  path: string,
  token: string,
  init: { method?: string; json?: object; bytes?: Buffer; type?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, ...init.headers }
  let body: string | Uint8Array | undefined
  if (init.json) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(init.json)
  } else if (init.bytes) {
    if (init.type) headers['Content-Type'] = init.type
    body = new Uint8Array(init.bytes)
  }
  const res = await fetch(`${base}${path}`, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body })
  const bytes = Buffer.from(await res.arrayBuffer())
  let parsed: unknown = bytes.toString()
  try { parsed = JSON.parse(bytes.toString()) } catch { /* not JSON */ }
  return { status: res.status, body: parsed, headers: res.headers, bytes }
}

const api = (base: string, path: string, token: string, method = 'GET', json?: object) =>
  call(base, path, token, { method, json })

const upload = (base: string, treeId: string, token: string, bytes: Buffer, type = 'image/jpeg') =>
  call(base, `/trees/${treeId}/photos`, token, { bytes, type })

const picture = (width = 200, height = 200, format: 'jpeg' | 'png' = 'jpeg') => {
  const image = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })
  return (format === 'png' ? image.png() : image.jpeg()).toBuffer()
}

/** Starts like a JPEG, and is more than the upload cap: what a too-large upload looks like. */
const OVERSIZED = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(UPLOAD_MAX_BYTES + 1024 * 1024)])

async function join(owner: Account, treeId: string, who: Account, role: string) {
  const { body: link } = await api(API_A, `/trees/${treeId}/invites`, owner.token, 'POST', { role })
  const { status } = await api(API_A, `/trees/join/${link.token}`, who.token, 'POST')
  if (status !== 200) throw new Error(`join as ${role} answered ${status}`)
}

/** A person created through the WAL: wait for the drain to write the row (about 100 ms). */
async function createPerson(token: string, treeId: string, fields: object) {
  const res = await api(API_A, `/trees/${treeId}/persons`, token, 'POST', fields)
  if (res.status !== 202) return res
  await until(async () => (await prisma.person.count({ where: { id: res.body.id, treeId } })) === 1)
  return res
}

async function until(condition: () => Promise<boolean>, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return true
    await sleep(50)
  }
  return false
}

// ── Main test ─────────────────────────────────────────────────────
async function run() {
  console.log(bold('\n── Photos ──────────────────────────────────────────────'))

  const instances: Instance[] = []
  const treeIds: string[] = []

  try {
    console.log('\n[1] Starting two instances…')
    const [a, b] = await Promise.all([startInstance(PORT_A), startInstance(PORT_B)])
    instances.push(a, b)
    ok(`instances healthy on :${PORT_A} and :${PORT_B}`)

    await cleanup([])
    const [olive, eve, vic, cora, nell, stranger, ivy, rita, ezra, burt, bess] = await Promise.all(
      ['Olive Owner', 'Eve Editor', 'Vic Viewer', 'Cora Commenter', 'Nell Nobody', 'Stan Stranger', 'Ivy Elsewhere', 'Rita Rapid', 'Ezra Extra', 'Burt Burst', 'Bess Burst'].map(
        (name, i) => createUser(CLEANUP_PHONES[i], name),
      ),
    )

    const { body: created } = await api(API_A, '/trees', olive.token, 'POST', { name: 'ZZ photos' })
    treeIds.push(created.id)
    const T: string = created.id
    const { body: other } = await api(API_A, '/trees', olive.token, 'POST', { name: 'ZZ photos other' })
    treeIds.push(other.id)
    const O: string = other.id
    const { body: rapid } = await api(API_A, '/trees', rita.token, 'POST', { name: 'ZZ photos rapid' })
    treeIds.push(rapid.id)
    const R: string = rapid.id

    const { body: opened } = await api(API_B, `/trees/${T}`, olive.token)
    const start: string = opened.persons[0]?.id
    expect('a new tree opens with its creator marked as its starting person', opened.myPersonId, start)
    expect('…and nobody else marked', opened.takenPersonIds, [])
    const { body: openedOther } = await api(API_A, `/trees/${O}`, olive.token)
    const otherTreesPerson: string = openedOther.persons[0].id

    await join(olive, T, eve, 'EDITOR')
    await join(olive, T, vic, 'VIEWER')
    await join(olive, T, cora, 'COMMENTER')
    await join(olive, T, nell, 'VIEWER')
    await join(olive, O, ivy, 'VIEWER')
    await join(rita, R, ezra, 'EDITOR')

    console.log('\n[2] The bytes column keeps its storage…')
    const storage = await prisma.$queryRaw<{ attstorage: string }[]>`
      SELECT a.attstorage::text AS attstorage FROM pg_attribute a JOIN pg_class c ON a.attrelid = c.oid
      WHERE c.relname = 'PhotoBytes' AND a.attname = 'bytes'`
    expect('PhotoBytes.bytes is stored EXTERNAL', storage[0]?.attstorage, 'e')

    console.log('\n[3] A preflight is cached for two hours…')
    const preflight = await fetch(`${API_A}/trees/${T}/photos/anything`, {
      method: 'OPTIONS',
      headers: {
        Origin: process.env.CLIENT_ORIGIN!,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization',
      },
    })
    expect('Access-Control-Max-Age is 7200', preflight.headers.get('access-control-max-age'), '7200')

    console.log('\n[4] The upload checks who is asking before it reads a byte…')
    const jpeg = await picture(500, 300)
    const png = await picture(240, 240, 'png')
    expect('a non-member is told there is no such tree', (await upload(API_A, T, stranger.token, jpeg)).status, 404)
    expect('a viewer with no person sending too much gets 403, not 413', (await upload(API_A, T, nell.token, OVERSIZED)).status, 403)
    expect('…and 403 for a picture of any size', (await upload(API_B, T, nell.token, jpeg)).status, 403)
    expect('an editor sending too much gets 413', (await upload(API_A, T, eve.token, OVERSIZED)).status, 413)
    expect('a GIF is 415', (await upload(API_A, T, eve.token, jpeg, 'image/gif')).status, 415)
    expect('an SVG is 415', (await upload(API_A, T, eve.token, Buffer.from('<svg/>'), 'image/svg+xml')).status, 415)
    expect('a form is 415', (await upload(API_A, T, eve.token, jpeg, 'multipart/form-data; boundary=x')).status, 415)
    const mismatch = await upload(API_A, T, eve.token, png, 'image/jpeg')
    expect('a PNG declared as a JPEG is refused as type-mismatch', [mismatch.status, mismatch.body.code], [400, 'type-mismatch'])
    const script = await upload(API_A, T, eve.token, Buffer.from('<script>alert(1)</script>'), 'image/jpeg')
    expect('a script declared as a JPEG is refused as not-jpeg-or-png', [script.status, script.body.code], [400, 'not-jpeg-or-png'])
    const tiny = await upload(API_A, T, eve.token, await picture(32, 32))
    expect('a 32-pixel picture is refused as too-small', [tiny.status, tiny.body.code], [400, 'too-small'])
    check('a refusal carries an error to show', typeof tiny.body.error === 'string' && tiny.body.error.length > 0)

    const fromJpeg = await upload(API_A, T, eve.token, jpeg)
    expect('an editor uploads a JPEG: 201', fromJpeg.status, 201)
    check('…and gets an address in this tree', ADDRESS.exec(fromJpeg.body.address)?.[1] === T, fromJpeg.body.address)
    const fromPng = await upload(API_B, T, eve.token, png, 'image/png; charset=binary')
    expect('an editor uploads a PNG on the other instance: 201', fromPng.status, 201)
    const jpegAddress: string = fromJpeg.body.address
    const pngAddress: string = fromPng.body.address
    const { body: inOther } = await upload(API_A, O, olive.token, jpeg)
    const otherAddress: string = inOther.address
    const otherPhotoId = ADDRESS.exec(otherAddress)![2]
    const tPhotoId = ADDRESS.exec(pngAddress)![2]

    console.log('\n[5] A photo is served as a picture and nothing else…')
    const served = await call(API_A, pngAddress, olive.token)
    expect('a member reads it: 200', served.status, 200)
    expect('typed image/jpeg, though a PNG was uploaded', served.headers.get('content-type'), 'image/jpeg')
    check('the bytes are a JPEG', served.bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    expect('no sniffing', served.headers.get('x-content-type-options'), 'nosniff')
    expect('a policy that allows nothing and sandboxes it', served.headers.get('content-security-policy'), "default-src 'none'; sandbox")
    expect('shown inline', served.headers.get('content-disposition'), 'inline')
    expect('cached privately for good', served.headers.get('cache-control'), 'private, max-age=31536000, immutable')
    check('not varied by Authorization', !/authorization/i.test(served.headers.get('vary') ?? ''), served.headers.get('vary') ?? '')
    expect('no ETag', served.headers.get('etag'), null)
    expect('no Last-Modified', served.headers.get('last-modified'), null)
    const viaB = await call(API_B, jpegAddress, vic.token)
    expect('a viewer reads one on the other instance', [viaB.status, viaB.headers.get('content-type')], [200, 'image/jpeg'])

    const refusals: [string, Reply][] = [
      ['a non-member', await call(API_A, pngAddress, stranger.token)],
      ["a member of another tree, at this tree's address", await call(API_A, pngAddress, ivy.token)],
      ["a member of another tree, with this tree's photo id under their own", await call(API_A, `/trees/${O}/photos/${tPhotoId}`, ivy.token)],
      ["the owner of both, with one tree's photo id under the other", await call(API_B, `/trees/${T}/photos/${otherPhotoId}`, olive.token)],
      ['a member, for a photo that does not exist', await call(API_A, `/trees/${T}/photos/nosuchphoto`, olive.token)],
    ]
    for (const [who, reply] of refusals) {
      expect(`${who} gets 404, never cached`, [reply.status, reply.headers.get('cache-control')], [404, 'no-store'])
    }

    console.log("\n[6] A person's photo is '' or an address in the same tree…")
    const missingAddress = `/trees/${T}/photos/nosuchphoto`
    const createWith = async (photoUrl: string) => (await createPerson(eve.token, T, { name: 'P', photoUrl })).status
    expect("create with ''", await createWith(''), 202)
    expect('create with an address in this tree', await createWith(jpegAddress), 202)
    expect('create with a full URL: 400', await createWith('https://example.com/face.jpg'), 400)
    expect("create with another tree's address: 400", await createWith(otherAddress), 400)
    expect('create with an address with no photo behind it: 400', await createWith(missingAddress), 400)

    const { body: pVicRow } = await createPerson(eve.token, T, { name: 'Vic' })
    const { body: pCoraRow } = await createPerson(eve.token, T, { name: 'Cora' })
    const { body: pOtherRow } = await createPerson(eve.token, T, { name: 'Otto' })
    const { body: pRaceRow } = await createPerson(eve.token, T, { name: 'Raced' })
    const [pVic, pCora, pOther, pRace]: string[] = [pVicRow.id, pCoraRow.id, pOtherRow.id, pRaceRow.id]
    const patch = (who: Account, personId: string, body: object, base = API_A) =>
      api(base, `/trees/${T}/persons/${personId}`, who.token, 'PATCH', body).then((r) => r.status)
    expect("update to ''", await patch(eve, pOther, { photoUrl: '' }), 202)
    expect('update to an address in this tree', await patch(eve, pOther, { photoUrl: pngAddress }), 202)
    expect('update to a full URL: 400', await patch(eve, pOther, { photoUrl: 'https://example.com/face.jpg' }), 400)
    expect("update to another tree's address: 400", await patch(eve, pOther, { photoUrl: otherAddress }), 400)
    expect('update to an address with no photo behind it: 400', await patch(eve, pOther, { photoUrl: missingAddress }), 400)

    console.log('\n[7] Marks…')
    const mark = (who: Account, personId: string | null, base = API_A) =>
      api(base, `/trees/${T}/me`, who.token, 'PUT', { personId })
    expect('a viewer marks a person: 200', (await mark(vic, pOther)).body, { personId: pOther })
    expect('naming another person moves the mark', (await mark(vic, pVic, API_B)).body, { personId: pVic })
    expect('…and Otto is free again', (await mark(cora, pOther)).status, 200)
    const taken = await mark(cora, pVic)
    expect('marking a person someone else marked: 409', [taken.status, taken.body.error], [409, 'someone else has just said this is them'])
    expect('the commenter marks herself', (await mark(cora, pCora)).status, 200)
    expect('none clears it', (await mark(vic, null)).body, { personId: null })
    expect('…and the person can be marked again', (await mark(vic, pVic)).status, 200)
    expect("a person in another tree: 400", (await mark(vic, otherTreesPerson)).status, 400)
    expect('an unknown person: 400', (await mark(vic, 'nosuchperson')).status, 400)
    expect('a non-member: 404', (await mark(stranger, pRace)).status, 404)

    console.log('\n[8] A marked viewer puts up their own photo, and nothing else…')
    const vics = await upload(API_B, T, vic.token, jpeg)
    expect('a marked viewer uploads: 201', vics.status, 201)
    const vicAddress: string = vics.body.address
    expect('…and attaches it to themselves: 202', await patch(vic, pVic, { photoUrl: vicAddress }), 202)
    expect('…clears it: 202', await patch(vic, pVic, { photoUrl: '' }, API_B), 202)
    expect('a photo on someone else: 403', await patch(vic, pOther, { photoUrl: vicAddress }), 403)
    expect('the photo and a name on themselves: 403', await patch(vic, pVic, { photoUrl: vicAddress, name: 'V' }), 403)
    expect('a name alone on themselves: 403', await patch(vic, pVic, { name: 'V' }), 403)
    expect('a marked commenter attaches their own: 202', await patch(cora, pCora, { photoUrl: vicAddress }), 202)
    expect('an unmarked viewer, on anyone: 403', await patch(nell, pOther, { photoUrl: vicAddress }), 403)
    expect('an unmarked editor, on anyone, anything: 202', await patch(eve, pOther, { name: 'Otto Edited' }), 202)
    const asVic = async (method: string, path: string, json?: object) => (await api(API_A, `/trees/${T}${path}`, vic.token, method, json)).status
    expect('a marked viewer still cannot add a person', await asVic('POST', '/persons', { name: 'X' }), 403)
    expect('…remove one', await asVic('DELETE', '/persons/nobody'), 403)
    expect('…move people', await asVic('PATCH', '/persons/positions', { positions: [{ id: pVic, x: 1, y: 1 }] }), 403)
    expect('…add a relationship', await asVic('POST', '/edges', { fromId: pVic, toId: pOther, kind: 'PARENT' }), 403)
    expect('…change one', await asVic('PATCH', '/edges/nothing', { since: '1900' }), 403)
    expect('…or remove one', await asVic('DELETE', '/edges/nothing'), 403)

    console.log('\n[9] Opening the tree and the access list…')
    const { body: vicOpens } = await api(API_A, `/trees/${T}`, vic.token)
    expect("the caller's own mark", vicOpens.myPersonId, pVic)
    expect("everyone else's, bare, and not the caller's", [...vicOpens.takenPersonIds].sort(), [start, pCora].sort())
    check('no member row carries a person', vicOpens.members.every((m: object) => !('personId' in m) && !('person' in m)))
    const { body: access } = await api(API_B, `/trees/${T}/members`, olive.token)
    const row = (who: Account) => access.members.find((m: { userId: string }) => m.userId === who.user.id)
    expect("the access list names a member's person", row(vic)?.person, { id: pVic, name: 'Vic' })
    expect('…and null for a member with none', row(nell)?.person, null)

    console.log('\n[10] An admin clears a mark but cannot set one…')
    const member = (actor: Account, who: Account, json: object) =>
      api(API_A, `/trees/${T}/members/${who.user.id}`, actor.token, 'PATCH', json)
    expect('a non-admin cannot clear one', (await member(eve, vic, { personId: null })).status, 403)
    expect('an admin cannot set one', (await member(olive, vic, { personId: pOther })).status, 400)
    const cleared = await member(olive, vic, { personId: null })
    expect('an admin clears one', [cleared.status, cleared.body.personId], [200, null])
    expect('…and the member sees it gone', (await api(API_B, `/trees/${T}`, vic.token)).body.myPersonId, null)
    expect('…and can say it again', (await mark(vic, pVic)).status, 200)
    expect("the owner's mark can be cleared too", (await member(olive, olive, { personId: null })).status, 200)
    expect('…and said again', (await mark(olive, start)).status, 200)

    console.log('\n[11] Two at once, and the people behind marks…')
    const race = await Promise.all([mark(nell, pRace, API_A), mark(eve, pRace, API_B)])
    expect('two marks of one person at once: one 200, one 409', race.map((r) => r.status).sort(), [200, 409])
    await mark(race[0].status === 200 ? nell : eve, null)

    expect('removing a marked person', (await api(API_A, `/trees/${T}/persons/${pCora}`, eve.token, 'DELETE')).status, 202)
    const unmarked = await until(async () => (await api(API_A, `/trees/${T}`, cora.token)).body.myPersonId === null)
    check('…clears the mark once it is drained', unmarked)
    expect('removing a marked member', (await api(API_A, `/trees/${T}/members/${vic.user.id}`, olive.token, 'DELETE')).status, 204)
    expect('…frees their person for someone else', (await mark(nell, pVic, API_B)).status, 200)

    console.log('\n[12] The upload limit holds across instances…')
    const statuses: number[] = []
    for (let i = 0; i < UPLOADS_PER_WINDOW; i++) {
      statuses.push((await upload(i % 2 === 0 ? API_A : API_B, R, rita.token, jpeg)).status)
    }
    expect(`${UPLOADS_PER_WINDOW} uploads split between :${PORT_A} and :${PORT_B} are stored`, statuses.filter((s) => s === 201).length, UPLOADS_PER_WINDOW)
    const limited = await upload(API_B, R, rita.token, jpeg)
    expect(`the ${UPLOADS_PER_WINDOW + 1}st is refused: 429`, limited.status, 429)
    const retryAfter = Number(limited.headers.get('retry-after'))
    check('…with a Retry-After in seconds', Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 900, String(retryAfter))
    expect('…and the same in the body', limited.body.retryAfterSeconds, retryAfter)
    expect('…on the other instance too', (await upload(API_A, R, rita.token, jpeg)).status, 429)
    expect('…before the body is read: too much is still 429', (await upload(API_A, R, rita.token, OVERSIZED)).status, 429)

    const extra: number[] = []
    for (let i = 0; i < PHOTOS_PER_TREE - UPLOADS_PER_WINDOW; i++) extra.push((await upload(API_A, R, ezra.token, jpeg)).status)
    expect('someone else fills the tree to its ceiling', extra, Array(PHOTOS_PER_TREE - UPLOADS_PER_WINDOW).fill(201))
    expect('one more is 409', (await upload(API_B, R, ezra.token, jpeg)).status, 409)
    expect('…before the body is read: too much is still 409', (await upload(API_A, R, ezra.token, OVERSIZED)).status, 409)

    console.log('\n[12b] The limits hold under a burst…')
    const { body: burstTree } = await api(API_A, '/trees', burt.token, 'POST', { name: 'ZZ photos burst' })
    treeIds.push(burstTree.id)
    const B: string = burstTree.id
    await join(burt, B, bess, 'EDITOR')
    const BURST = UPLOADS_PER_WINDOW + 15
    const burst = await Promise.all(
      Array.from({ length: BURST }, (_, i) => upload(i % 2 === 0 ? API_A : API_B, B, burt.token, jpeg)),
    )
    const storedByBurt = await prisma.photo.count({ where: { treeId: B, uploaderId: burt.user.id } })
    check(`${BURST} uploads at once by one person store at most ${UPLOADS_PER_WINDOW}`, storedByBurt <= UPLOADS_PER_WINDOW, String(storedByBurt))
    expect('…and every 201 is a stored photo', burst.filter((r) => r.status === 201).length, storedByBurt)
    check('…and the rest are 429 or asked to retry', burst.every((r) => [201, 429, 503].includes(r.status)), burst.map((r) => r.status).join(','))
    const room = PHOTOS_PER_TREE - (await prisma.photo.count({ where: { treeId: B } }))
    const treeBurst = await Promise.all(
      Array.from({ length: room + 15 }, (_, i) => upload(i % 2 === 0 ? API_A : API_B, B, bess.token, jpeg)),
    )
    const inBurstTree = await prisma.photo.count({ where: { treeId: B } })
    check(`${room + 15} uploads at once into a tree with room for ${room} stop at the ceiling`, inBurstTree <= PHOTOS_PER_TREE, String(inBurstTree))
    check('…the rest are 409 or asked to retry', treeBurst.every((r) => [201, 409, 503].includes(r.status)), treeBurst.map((r) => r.status).join(','))

    console.log('\n[13] Deleting the tree deletes its photos…')
    const photoIds = (await prisma.photo.findMany({ where: { treeId: T }, select: { id: true } })).map((p) => p.id)
    check('the tree has photos to lose', photoIds.length >= 3, String(photoIds.length))
    expect('the owner deletes it', (await api(API_A, `/trees/${T}`, olive.token, 'DELETE')).status, 204)
    expect('its photo records are gone', await prisma.photo.count({ where: { id: { in: photoIds } } }), 0)
    expect('…and their bytes', await prisma.photoBytes.count({ where: { photoId: { in: photoIds } } }), 0)
    expect('another tree keeps its own', await prisma.photo.count({ where: { treeId: O } }), 1)

    const errors = instances.map((i) => i.log()).join('\n').match(/P2003|\[yjs\] save error/g)
    check('neither instance logged an error', errors === null, errors?.join(', '))
  } finally {
    await cleanup(treeIds)
    for (const instance of instances) instance.stop()
    await prisma.$disconnect()
  }

  console.log(bold('\n────────────────────────────────────────'))
  if (failed === 0) console.log(green(bold(`✅  PASS  ${passed} checks passed`)))
  else { console.log(red(bold(`❌  FAIL  ${failed} check(s) failed, ${passed} passed`))); process.exit(1) }
  console.log('────────────────────────────────────────\n')
}

run().catch((e) => {
  console.error(red('Unhandled error:'), e)
  process.exit(1)
})
