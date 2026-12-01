import http from 'node:http'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { env } from './env.js'
import { authRouter } from './routes/auth.js'
import { emailAuthRouter } from './routes/emailAuth.js'
import { passwordRouter } from './routes/passwordAuth.js'
import { treesRouter } from './routes/trees.js'
import { errorHandler } from './middleware/errorHandler.js'
import { attachWsServer } from './ws/wsServer.js'
import { startWalDrain } from './workers/walDrain.js'
import { prismaWalStore } from './workers/prismaWalStore.js'
import { createRedisDrainLease } from './workers/redisDrainLease.js'
import { startPurge } from './workers/purge.js'
import { createReminderSender, prismaPurgeStore } from './workers/prismaPurgeStore.js'
import { startRetention } from './workers/retention.js'
import { prismaRetentionStore } from './workers/prismaRetentionStore.js'
import { closeDeletedTree } from './ws/yjsRooms.js'
import { prismaPhotoStore } from './photos/prismaPhotoStore.js'
import { logMethodsOff } from './lib/methodsOff.js'
import { mailer } from './mail/appMailer.js'
import { checkMailer } from './mail/mailer.js'

const app = express()

// A hop count, never `true`: trusting every hop would let a client forge its
// address past the per-IP sign-in limits. See TRUST_PROXY in env.ts.
app.set('trust proxy', env.trustProxyHops)

// maxAge: where the API is on another origin than the app, every photo read is
// preflighted (it carries the bearer header). Two hours is the longest browsers honour.
app.use(cors({ origin: env.clientOrigin, credentials: true, maxAge: 7200 }))
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authRouter)
app.use('/api/auth', emailAuthRouter)
app.use('/api/auth', passwordRouter)
app.use('/api/trees', treesRouter)

app.use(errorHandler)

const server = http.createServer(app)
attachWsServer(server)

// One instance drains the WAL at a time, so adding instances does not multiply
// the work. The lease fails open, so a single instance with no Redis still drains.
startWalDrain({
  store: prismaWalStore,
  lease: createRedisDrainLease({ ttlMs: env.walDrainLeaseTtlMs }),
  intervalMs: env.walDrainIntervalMs,
  treesPerCycle: env.walDrainTreesPerCycle,
  eventsPerTree: env.walDrainEventsPerTree,
})

// One instance purges at a time, under a lease of its own. Failing open is safe:
// each account is purged under its row lock, so a second purge finds it gone.
startPurge({
  store: prismaPurgeStore,
  lease: createRedisDrainLease({ ttlMs: env.walDrainLeaseTtlMs, key: 'purge:leader', name: 'purge' }),
  mode: env.purgeMode,
  intervalMs: env.purgeIntervalMs,
  clock: () => new Date(),
  sendReminder: createReminderSender({ mailer, clientOrigin: env.clientOrigin }),
  // After the commit, as the tree-delete route does, and across instances through Redis.
  onTreesDeleted: async (treeIds) => {
    treeIds.forEach(closeDeletedTree)
    await Promise.all(treeIds.map((id) => prismaPhotoStore.removeTree(id)))
  },
  log: (line) => console.log(line),
})

// One instance prunes at a time. Failing open is safe: both deletes are idempotent.
startRetention({
  store: prismaRetentionStore,
  lease: createRedisDrainLease({ ttlMs: env.walDrainLeaseTtlMs, key: 'retention:leader', name: 'retention' }),
  mode: env.retentionMode,
  retentionDays: env.historyRetentionDays,
  intervalMs: env.retentionIntervalMs,
  clock: () => new Date(),
  log: (line) => console.log(line),
})

server.listen(env.port, () => {
  console.log(`family-roots server listening on :${env.port}`)
  console.log(`[mail] sending with the ${mailer.kind} mailer`)
  if (env.isProduction && env.trustProxyHops === 0) {
    console.warn('[http] TRUST_PROXY is 0: behind a reverse proxy, every visitor shares one sign-in limit')
  }
  void checkMailer(mailer, console)
})

logMethodsOff(env.authMethods).catch((err) => {
  console.warn('[auth] could not count the accounts a method that is off locks out:', err)
})
