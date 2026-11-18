/**
 * The purge, run here against the real tables through its Prisma adapter.
 *
 *   1. Dry-run names the unconfirmed account and its tree, deletes nothing and
 *      sends nothing
 *   2. On, it deletes the unconfirmed account with no phone past its date and
 *      the tree it owns, and closes a socket open on that tree on an instance
 *      this script started
 *   3. It spares an account with the same date and a confirmed email, one with
 *      the same date and a phone, and a tree the purged account had joined,
 *      with what it wrote there
 *   4. An account inside the week before its date gets one reminder, naming the
 *      date and its tree, whose fresh link confirms and voids the earlier one
 *   5. Its log carries account and tree ids, never an address
 *   6. An account past its date that was never sent a reminder (email was down)
 *      is not purged: it gets a late reminder, and its date moves a week out
 *
 * Safety: a purge deletes trees for good, so this one can only ever reach rows
 * this section made. It backdates the confirm-by date of exactly its own
 * accounts to 2000 and runs the cycle in this process with its clock set to a
 * minute after that, so the cycle selects accounts whose date is in 2000; no
 * real account has one before the feature existed. It checks that before
 * running anything. The instances it starts run with the purge off. The
 * accounts it means to purge are given a reminder in 1999, as the purge now
 * requires; only these rows' dates move.
 */

import WebSocket from 'ws'
import { prisma } from '../../src/prisma.js'
import { createPurge, REMINDER_LEAD_MS, type PurgeMode } from '../../src/workers/purge.js'
import { confirmByFrom } from '../../src/lib/confirmByDay.js'
import { createReminderSender, prismaPurgeStore } from '../../src/workers/prismaPurgeStore.js'
import { closeDeletedTree } from '../../src/ws/yjsRooms.js'
import type { MailMessage } from '../../src/mail/mailer.js'
import { failOpenLease } from '../fakes/fakeLease.js'
import { wsUrl } from '../support/wsTicket.js'
import { sleep, type AuthHarness, type AuthSection, type Instance } from '../support/authHarness.js'

/** The date every account this section means to purge or spare is given. */
const PAST = new Date('2000-01-01T00:00:00Z')
/** The cycle's clock: just after PAST. */
const NOW = new Date('2000-01-01T00:01:00Z')
/**
 * Inside the reminder week from NOW, and not yet reached. A whole-day deadline,
 * as sign-up writes them: the end of January 4 everywhere (lib/confirmByDay.ts).
 */
const REMIND_BY = new Date('2000-01-05T12:00:00Z')
/** When the accounts meant to be purged were reminded: a week before PAST. */
const REMINDED = new Date('1999-12-25T00:00:00Z')
/** Where a late reminder at NOW moves a date: the end, everywhere, of January 8. */
const MOVED = confirmByFrom(NOW, 7)
const BAD_LINK = 'this link has expired or was already used'
const CLOSE_TREE_UNAVAILABLE = 4003
const CONFIRM_LINK = new RegExp(`^${process.env.CLIENT_ORIGIN}/#confirm=([A-Za-z0-9_-]+)$`, 'm')

/** The confirmation token in the first email `instance` sent to `to`, waiting for it; null if none came. */
async function signUpToken(instance: Instance, to: string): Promise<string | null> {
  const deadline = Date.now() + 5000
  for (;;) {
    const mail = instance.mail().find((m) => m.to === to)
    if (mail) return CONFIRM_LINK.exec(mail.text)?.[1] ?? null
    if (Date.now() >= deadline) return null
    await sleep(50)
  }
}

/** Resolves true once `check` does, false if it never does within `ms`. */
async function eventually(check: () => Promise<boolean>, ms = 5000): Promise<boolean> {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await check()) return true
    await sleep(50)
  }
  return false
}

/** A socket on `treeId`, resolved once the server has let it into the room. */
async function openSocket(instance: Instance, token: string, treeId: string) {
  const ws = new WebSocket(await wsUrl(instance.port, token, treeId))
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    ws.on('close', (code, reason) => resolve({ code, reason: reason.toString() }))
  })
  ws.on('error', () => { /* the close says what happened */ })
  const admitted = await Promise.race([
    new Promise<boolean>((resolve) => ws.once('message', () => resolve(true))),
    closed.then(() => false),
    sleep(5000).then(() => false),
  ])
  if (!admitted) throw new Error(`a socket on tree ${treeId} was never let in`)
  /** The close, or null if it was still open after `ms`. */
  const closedWithin = (ms: number) => Promise.race([closed, sleep(ms).then(() => null)])
  return { ws, closedWithin }
}

/** Every step through the API, failing loudly: this is setup, not what is under test. */
function expectStatus(res: { status: number; body: unknown }, status: number, what: string) {
  if (res.status !== status) throw new Error(`${what} answered ${res.status}: ${JSON.stringify(res.body)}`)
  return res.body as any
}

async function signUp(h: AuthHarness, a: Instance, label: string) {
  const email = h.emailAddress(label)
  const body = expectStatus(
    await h.call(a.api, '/auth/email/signup', { method: 'POST', body: { email, password: `purge section ${label} password` } }),
    200,
    `signing up ${label}`,
  )
  return { id: body.user.id as string, token: body.accessToken as string, email }
}

async function newTree(h: AuthHarness, a: Instance, token: string, name: string): Promise<string> {
  return expectStatus(await h.call(a.api, '/trees', { method: 'POST', token, body: { name } }), 201, `making ${name}`).id
}

const section: AuthSection = {
  title: 'The purge, through its Prisma adapter',
  async run(h) {
    const a = await h.start({ env: { AUTH_METHODS: 'phone,email' } })
    let socket: Awaited<ReturnType<typeof openSocket>> | null = null
    try {
      // ── The accounts ──
      // Unconfirmed, no phone: the one to purge. It owns a tree, has a socket
      // open on it, and has joined a tree it does not own and written into it.
      const doomed = await signUp(h, a, 'doomed')
      const doomedTree = await newTree(h, a, doomed.token, 'Auth IT doomed')

      // A confirmed email. Its date is put back below, as a bug that left one
      // behind would; confirmed, it must still be spared.
      const confirmed = await signUp(h, a, 'confirmed')
      const confirmedLink = await signUpToken(a, confirmed.email)
      expectStatus(await h.call(a.api, '/auth/email/confirm', { method: 'POST', body: { token: confirmedLink } }), 200, 'confirming')
      const joinedTree = await newTree(h, a, confirmed.token, 'Auth IT joined')
      const invite = expectStatus(
        await h.call(a.api, `/trees/${joinedTree}/invites`, { method: 'POST', token: confirmed.token, body: { role: 'EDITOR' } }),
        201,
        'making an invite',
      )
      expectStatus(await h.call(a.api, `/trees/join/${invite.token}`, { method: 'POST', token: doomed.token }), 200, 'joining')
      const written = expectStatus(
        await h.call(a.api, `/trees/${joinedTree}/persons`, { method: 'POST', token: doomed.token, body: { name: 'Auth IT written' } }),
        202,
        'writing into the joined tree',
      )
      // Writes reach Postgres through the WAL drain on the instance.
      if (!(await eventually(async () => (await prisma.person.count({ where: { id: written.id } })) === 1))) {
        throw new Error('the person written into the joined tree never reached Postgres')
      }

      // A phone, and an unconfirmed email: every other column as for a purge.
      const phone = await h.phoneAccount()
      expectStatus(
        await h.call(a.api, '/auth/me/email', {
          method: 'POST',
          token: phone.token,
          body: { email: h.emailAddress('phone'), password: 'purge section phone password' },
        }),
        200,
        'adding an email to the phone account',
      )
      const phoneTree = await newTree(h, a, phone.token, 'Auth IT phone')

      // Inside the week before its date, with one tree at stake.
      const reminded = await signUp(h, a, 'reminded')
      await newTree(h, a, reminded.token, 'Auth IT reminded')
      const remindedSignUpLink = await signUpToken(a, reminded.email)

      // Past its date, but never reminded: email was down until now.
      const late = await signUp(h, a, 'late')
      const lateTree = await newTree(h, a, late.token, 'Auth IT late')

      socket = await openSocket(a, doomed.token, doomedTree)

      // ── Backdating, of exactly these accounts ──
      const ours = [doomed.id, confirmed.id, phone.user.id, reminded.id, late.id]
      await prisma.user.updateMany({
        where: { id: { in: [doomed.id, confirmed.id, phone.user.id] } },
        data: { confirmBy: PAST, reminderSentAt: REMINDED },
      })
      await prisma.user.update({ where: { id: late.id }, data: { confirmBy: PAST } })
      await prisma.user.update({ where: { id: reminded.id }, data: { confirmBy: REMIND_BY } })

      // Everything a cycle at NOW could select, for a purge or a reminder.
      const strangers = await prisma.user.count({
        where: { confirmBy: { lte: new Date(NOW.getTime() + REMINDER_LEAD_MS) }, id: { notIn: ours } },
      })
      h.check('nothing but this section’s accounts has a confirm-by date the cycle could reach', strangers === 0, `${strangers} other accounts`)
      if (strangers !== 0) return

      const lines: string[] = []
      const sent: MailMessage[] = []
      const purgeIn = (mode: PurgeMode) =>
        createPurge({
          store: prismaPurgeStore,
          lease: failOpenLease,
          mode,
          clock: () => NOW,
          sendReminder: createReminderSender({
            mailer: { send: async (msg) => { sent.push(msg) } },
            clientOrigin: process.env.CLIENT_ORIGIN!,
          }),
          // As src/index.ts wires it: through Redis to the instance holding the room.
          onTreesDeleted: async (treeIds) => treeIds.forEach(closeDeletedTree),
          log: (line) => lines.push(line),
        })

      // ── 1. Dry-run ──
      await purgeIn('dry-run').runCycle()
      h.check(
        'dry-run names the unconfirmed account, its tree and the people in it, and no other account',
        lines.filter((l) => l.includes('would delete account')).join('\n') ===
          `[purge] dry-run: would delete account ${doomed.id}: trees ${doomedTree}(1)`,
        lines.join('\n'),
      )
      h.check(
        'dry-run deletes nothing and sends nothing',
        (await prisma.user.count({ where: { id: doomed.id } })) === 1 &&
          (await prisma.familyTree.count({ where: { id: doomedTree } })) === 1 &&
          sent.length === 0,
        `${sent.length} sent`,
      )

      // ── 2. On ──
      const dryRunLines = lines.length
      await purgeIn('on').runCycle()
      const onLines = lines.slice(dryRunLines)
      h.check('the unconfirmed account with no phone past its date is gone', (await prisma.user.count({ where: { id: doomed.id } })) === 0)
      h.check('the tree it owned is gone', (await prisma.familyTree.count({ where: { id: doomedTree } })) === 0)
      h.check(
        'one line says so, with the account, its tree and the people in it',
        onLines.includes(`[purge] deleted account ${doomed.id}: trees ${doomedTree}(1)`) &&
          onLines.filter((l) => l.startsWith('[purge] deleted account')).length === 1,
        onLines.join('\n'),
      )
      const close = await socket.closedWithin(3000)
      h.check(
        'the socket open on that tree, on another process, is closed',
        close?.code === CLOSE_TREE_UNAVAILABLE,
        close ? `closed with ${close.code} "${close.reason}"` : 'still open',
      )

      // ── 3. Spared ──
      const stillThere = async (userId: string, treeId: string) =>
        (await prisma.user.count({ where: { id: userId } })) === 1 && (await prisma.familyTree.count({ where: { id: treeId } })) === 1
      h.check('the account with a confirmed email and the same date is untouched, with its tree', await stillThere(confirmed.id, joinedTree))
      h.check('the account with a phone and the same date is untouched, with its tree', await stillThere(phone.user.id, phoneTree))
      h.check(
        'the tree the purged account had joined stays, with what it wrote there; only the membership went',
        (await prisma.person.count({ where: { id: written.id, treeId: joinedTree } })) === 1 &&
          (await prisma.treeMember.count({ where: { treeId: joinedTree, userId: doomed.id } })) === 0,
      )

      // ── 4. The reminder ──
      h.check('the account inside its last week is not purged', (await prisma.user.count({ where: { id: reminded.id } })) === 1)
      const toReminded = sent.filter((m) => m.to === reminded.email)
      const reminder = toReminded.length === 1 ? toReminded[0] : null
      h.check('one reminder goes out to that account', reminder !== null, JSON.stringify(sent.map((m) => [m.to, m.subject])))
      h.check(
        'it names the date and the tree at stake',
        !!reminder && reminder.subject.includes('january 4, 2000') && reminder.text.includes('your account and the tree you started'),
        reminder?.text,
      )
      const sentBefore = sent.length
      await purgeIn('on').runCycle()
      h.check('a second cycle sends no reminder again', sent.length === sentBefore, `${sent.length - sentBefore} more sent`)
      const reminderLink = reminder ? CONFIRM_LINK.exec(reminder.text)?.[1] : undefined
      const old = await h.call(a.api, '/auth/email/confirm', { method: 'POST', body: { token: remindedSignUpLink } })
      h.check('the sign-up link no longer works', old.status === 400 && old.body.error === BAD_LINK, `got ${old.status} ${JSON.stringify(old.body)}`)
      const fresh = await h.call(a.api, '/auth/email/confirm', { method: 'POST', body: { token: reminderLink } })
      h.check('the reminder’s link confirms the account', fresh.status === 200, `got ${fresh.status} ${JSON.stringify(fresh.body)}`)

      // ── 6. Never reminded ──
      h.check('the account past its date that was never reminded is not purged, with its tree', await stillThere(late.id, lateTree))
      const lateRow = await prisma.user.findUnique({ where: { id: late.id }, select: { confirmBy: true, reminderSentAt: true } })
      h.check('its date moves a week out', lateRow?.confirmBy?.getTime() === MOVED.getTime(), lateRow?.confirmBy?.toISOString())
      h.check('its late reminder is recorded', lateRow?.reminderSentAt?.getTime() === NOW.getTime(), lateRow?.reminderSentAt?.toISOString())
      const toLate = sent.filter((m) => m.to === late.email)
      h.check(
        'one reminder goes to it, naming the moved date',
        toLate.length === 1 && toLate[0].subject.includes('january 8, 2000'),
        JSON.stringify(toLate.map((m) => m.subject)),
      )
      h.check(
        'the move is logged by account id',
        lines.includes(`[purge] account ${late.id} was reminded late; its date moves to ${MOVED.toISOString()}`),
        lines.join('\n'),
      )

      // ── 5. The log ──
      h.check('no purge line carries an email address', !lines.some((l) => l.includes('@')), lines.join('\n'))
    } finally {
      socket?.ws.close()
      await a.stop()
    }
  },
}

export default section
