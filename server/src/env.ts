import 'dotenv/config'
import { parseAuthMethods } from './lib/authMethods.js'
import { parsePurgeMode } from './workers/purge.js'
import { parseRetentionMode } from './workers/retention.js'

function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Missing required env var: ${name}`)
  return v
}

/** A tuning knob: the default stands unless the var is set to a real number. */
function num(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative number, got: ${raw}`)
  }
  return parsed
}

const authMethods = parseAuthMethods(process.env.AUTH_METHODS)

export const env = {
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: required('CLIENT_ORIGIN'),
  databaseUrl: required('DATABASE_URL'),
  // Not required(): a missing Redis degrades to single-instance behavior
  // (see ws/redisRelay.ts) rather than refusing to boot, so local dev works
  // with Redis stopped.
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  jwtAccessSecret: required('JWT_ACCESS_SECRET'),
  accessTokenTtlSeconds: 60 * 60,
  /**
   * How long a session lasts from sign-in. Renewal does not extend it: every
   * rotation carries the end it was given at sign-in.
   */
  sessionLifetimeMs: 72 * 60 * 60 * 1000,
  /**
   * How long after a refresh token is rotated that presenting it again counts
   * as two tabs racing (a 401, the cookie kept) rather than a replay, which
   * revokes the whole session.
   */
  refreshReuseGraceMs: 30_000,
  /**
   * Which sign-in methods are on: AUTH_METHODS, a comma list of `phone` and
   * `email`, default `phone`. An empty list or an unknown name stops the server
   * here. A method that is off answers 404 on all of its routes.
   */
  authMethods,
  /**
   * Required only while phone sign-in is on, so an email-only deployment needs
   * no Twilio account. Null when it is off; nothing then contacts Twilio.
   */
  twilio: authMethods.phone
    ? {
        accountSid: required('TWILIO_ACCOUNT_SID'),
        authToken: required('TWILIO_AUTH_TOKEN'),
        verifyServiceSid: required('TWILIO_VERIFY_SERVICE_SID'),
      }
    : null,
  isProduction: process.env.NODE_ENV === 'production',
  /**
   * How many reverse proxies stand in front of the API: 1 behind Caddy or nginx,
   * 0 (the default) when clients reach it directly. Express takes the client's
   * address from that many hops of X-Forwarded-For, and every per-IP sign-in
   * limit counts by it. Set it higher than the real number and a client can
   * forge its address past the limits; leave it at 0 behind a proxy and every
   * visitor shares one allowance.
   */
  trustProxyHops: num('TRUST_PROXY', 0),
  /**
   * Days an email sign-up has to confirm its address before the account and the
   * trees it started are purged. Read once, at sign-up, into the account's
   * confirmBy, so changing it moves no existing account's date.
   */
  confirmGraceDays: num('CONFIRM_GRACE_DAYS', 30),
  /**
   * The purge, which deletes accounts made with email that were never
   * confirmed, once their confirm-by date has passed and their reminder has
   * been sent, with every tree they own.
   * It cannot be undone. `on` (the default) deletes and sends the reminders;
   * `dry-run` logs what `on` would delete and does nothing else; `off` stops
   * it. Anything else stops the server here. Deploy with `dry-run` first, read
   * a few days of its log, then switch it on.
   *
   * Every mode, `off` included, also prunes refresh tokens whose session has
   * ended: no request can use them, so there is nothing to rehearse.
   */
  purgeMode: parsePurgeMode(process.env.PURGE_MODE),
  /** Pause between purge cycles. The first runs one interval after the server starts. */
  purgeIntervalMs: num('PURGE_INTERVAL_MS', 60 * 60 * 1000),

  // ── Retention ───────────────────────────────────────────────────

  /**
   * `on`, `dry-run` or `off`; unset is `on`. Retention deletes processed edit history
   * and photos nothing names once they are older than HISTORY_RETENTION_DAYS. In
   * dry-run it only logs what it would delete. Production starts it in dry-run
   * (deploy/compose.prod.yml).
   */
  retentionMode: parseRetentionMode(process.env.RETENTION_MODE),
  /**
   * Days of processed history kept, and so how long a deleted person or relationship
   * stays restorable from its delete's snapshot. Must be more than 0.
   */
  historyRetentionDays: num('HISTORY_RETENTION_DAYS', 30),
  /** Pause between retention cycles. The first runs one interval after the server starts. */
  retentionIntervalMs: num('RETENTION_INTERVAL_MS', 60 * 60 * 1000),

  // ── Capacity knobs ──────────────────────────────────────────────
  // Every default below is the literal the code used before it was a knob, so
  // nothing changes until one is set. These are what to reach for when an
  // instance is holding more than it can afford.

  /** How long a room with no sockets stays resident, in case of a reconnect. */
  roomIdleEvictMs: num('ROOM_IDLE_EVICT_MS', 3000),
  /**
   * Soft ceiling on rooms held at once. Each one is a whole Y.Doc plus its
   * tombstones, so on large trees this is the instance's memory bound. Rooms
   * with a live socket are never evicted to meet it.
   */
  roomMaxResident: num('ROOM_MAX_RESIDENT', 200),
  /** Quiet period before a changed doc is written back to YjsDoc. */
  docSaveDebounceMs: num('DOC_SAVE_DEBOUNCE_MS', 2000),

  /** Pause between WAL drain cycles. */
  walDrainIntervalMs: num('WAL_DRAIN_INTERVAL_MS', 100),
  /** Trees drained concurrently per cycle. Each tree is still drained in order. */
  walDrainTreesPerCycle: num('WAL_DRAIN_TREES_PER_CYCLE', 8),
  /** Events drained per tree per cycle. */
  walDrainEventsPerTree: num('WAL_DRAIN_EVENTS_PER_TREE', 50),
  /**
   * How long the drain lease survives without a renewal. The holder refreshes it
   * every third of this on its own timer, so this is not a limit on how long a
   * cycle may run — it is how long every other instance waits before taking over
   * from a holder that died without releasing it.
   */
  walDrainLeaseTtlMs: num('WAL_DRAIN_LEASE_TTL_MS', 3000),

  /**
   * Largest frame a client may send. Clients mutate through REST, so what they
   * send over the socket is a state vector, a small delta and awareness — this
   * is generous for all three and still bounds what one frame can cost.
   */
  wsMaxPayloadBytes: num('WS_MAX_PAYLOAD_BYTES', 8 * 1024 * 1024),
  /**
   * How long a WebSocket ticket can wait to be redeemed. The client asks for one
   * immediately before it connects, so this only has to cover a round trip; a
   * ticket that ends up in a log is worthless by the time anyone reads it.
   */
  wsTicketTtlMs: num('WS_TICKET_TTL_MS', 30_000),
  /** Queued bytes past which a socket counts as behind. */
  clientMaxBufferedBytes: num('CLIENT_MAX_BUFFERED_BYTES', 2 * 1024 * 1024),
  /**
   * How long it may stay behind before it is disconnected. Long enough that a
   * big first sync draining over a slow link is not mistaken for a stuck client.
   */
  clientSlowGraceMs: num('CLIENT_SLOW_GRACE_MS', 10_000),
  /** How often each socket is pinged, and re-checked for being behind. */
  clientPingIntervalMs: num('CLIENT_PING_INTERVAL_MS', 30_000),
  /** Unanswered pings before a socket is assumed dead and terminated. */
  clientMaxMissedPongs: num('CLIENT_MAX_MISSED_PONGS', 2),
  /**
   * How long awareness changes are gathered before one frame goes out. Cursor
   * moves from N collaborators in the same window become one broadcast each
   * instead of N, and one Redis publish instead of N.
   */
  awarenessFlushMs: num('AWARENESS_FLUSH_MS', 50),

  // ── Photos ──────────────────────────────────────────────────────

  /**
   * Largest upload of a photo, in bytes. The app's own crop sends tens of
   * kilobytes; this is headroom, not a target.
   */
  photoUploadMaxBytes: num('PHOTO_UPLOAD_MAX_BYTES', 2 * 1024 * 1024),
  /** Most pixels an uploaded picture may declare. Refused from its header, before it is decoded. */
  photoMaxPixels: num('PHOTO_MAX_PIXELS', 4_000_000),
  /** Side of the square a photo is stored at. Smaller pictures keep their own size. */
  photoStoredSide: num('PHOTO_STORED_SIDE', 320),
  /** Largest stored photo, in bytes. Intake never keeps anything bigger. */
  photoStoredMaxBytes: num('PHOTO_STORED_MAX_BYTES', 64 * 1024),
  /**
   * Photos one account may store per window. Counted from the Photo table, so it
   * holds across instances.
   */
  photoUploadsPerWindow: num('PHOTO_UPLOADS_PER_WINDOW', 30),
  photoUploadWindowMs: num('PHOTO_UPLOAD_WINDOW_MS', 15 * 60 * 1000),
  /** Stored photos one tree may hold. */
  photosPerTree: num('PHOTOS_PER_TREE', 5000),
  /**
   * Photo intakes one instance runs at once. Image work shares Node's thread
   * pool with password hashing, so this keeps uploads from slowing sign-in.
   */
  photoIntakeSlots: num('PHOTO_INTAKE_SLOTS', 2),

  // ── Mail ────────────────────────────────────────────────────────
  // Optional here; mail/mailer.ts selectMailer decides whether the server can
  // start without them. An empty value counts as unset.

  /**
   * Where email is sent through, as one SMTP URL, e.g.
   * `smtps://user:password@smtp.example.com:465`. Any provider that speaks SMTP
   * works. Unset outside production, every email is printed to the server log
   * instead, links included. Unset in production with email sign-in on, the
   * server refuses to start.
   */
  smtpUrl: process.env.SMTP_URL || undefined,
  /** The From of every email, e.g. `family tree <hello@example.com>`. Required with SMTP_URL. */
  mailFrom: process.env.MAIL_FROM || undefined,
}
