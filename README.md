# family-roots

A family tree that a family builds together. One person starts a tree and sends
their relatives an invite link. Everyone who joins works on the same canvas at
once and sees each other's changes as they happen.

- **Private to the family.** Only the people invited to a tree can see it.
  Nothing is public or searchable, and nothing is matched against anyone else's
  tree.
- **Lineage only.** It records who descends from whom and the marriages that
  lineage runs through. It has no records research, DNA or hints.
- **Phone first.** Most relatives open it on a phone, and everything works there.

**Contents:** [Using the app](#using-the-app) · [Developing](#developing) ·
[Deploying](#deploying) · [Production checklist](#production-checklist) ·
[Roadmap](#roadmap)

## Using the app

### Getting started

1. **Sign in** with your phone number and a code sent by text, or with an email
   address and a password, depending on what this site offers. A new email
   account works straight away.
2. **Start a tree** from the dashboard. Name it, and choose what the invite link
   lets people do (see [Roles](#roles)).
3. **Send the invite link** to your family. Whoever opens it signs in, or creates
   an account, and lands in the tree. A link works for a week and for ten people.
   After that, make another.

### Building the tree

- **Add people** with the ＋ parent, ＋ child, ＋ partner and ＋ sibling chips
  around whoever is selected. When adding a parent or child, you choose between
  a new person and someone already on the canvas.
- **Fill in details:** name, nicknames, dates of birth and death, sex and notes.
  Every part of a date is optional, so you can record a year alone, or a birthday
  without its year.
- **Add a photo** to a person from their details. You crop it to a square, and
  the server re-encodes it into one small JPEG (320 pixels a side) and keeps
  only that. JPEG and PNG up to 2 MB are accepted. Editors can add photos, and
  so can a viewer or commenter who has said which person they are. Photos are
  visible only to members of the tree and go when the tree is deleted.
- **Find people** by name or nickname. You can leave out accents, and close
  misspellings still match.
- **Arrange the tree** by dragging people, or press auto-layout. Generation
  guides show which line each person belongs on.
- **Walk through the families** at the bottom of the tree, one couple and their
  children at a time.
- **Open the Calendar** from the top bar to see the birthdays and death
  anniversaries of the year ahead. *Living* shows the birthdays of people who
  are still alive and the age each one turns. *Everyone* adds the people who
  have died.

The editor also shows who else has the tree open right now.

### Roles

| Role | What it allows |
| --- | --- |
| Can view | See the tree and the Calendar |
| Can comment | The same as Can view for now, because comments aren't built yet |
| Can edit | Add, change and remove people and relationships. Make invite links that grant up to their own role. |
| Admin | Everything above, plus change people's roles, remove people and revoke any link |
| Owner (the person who started the tree) | Everything an admin can do, plus delete the tree. Nobody can remove the owner. |

Anyone except the owner can leave a tree.

### Good to know

- **Edits save as you make them, and there is no undo.** Everyone in the tree
  sees a change as soon as it is made.
- **Deleting a tree deletes it for everyone, permanently.** It takes two presses
  and typing the tree's name.
- **A person has at most two recorded parents.** A partnership is either
  *Married* or *Previously married*. When it isn't clear which couple a child
  belongs to, the app asks instead of guessing.
- **Confirm your email.** An account created with an email address can't make
  invite links until you press the link in the confirmation email. The dashboard
  shows the deadline. If the address is never confirmed, the account and every
  tree it started are deleted once that day ends, and a reminder goes out the
  week before. Adding a phone number also confirms the account.
- **Your account** shows the phone number and email you sign in with. From the
  dashboard you can add whichever one you don't have yet, and change your
  password.
- **Anyone who has an invite link can join with its role.** Send it only to
  family, and revoke it if it gets passed further.

## Developing

### Stack

| Part | Built with | Where |
| --- | --- | --- |
| Web app | React 19, TypeScript, Vite, React Flow (`@xyflow/react`) for the canvas, dagre for auto-layout | `src/` |
| API | Node 22, Express 5, Prisma 7 on Postgres 16 | `server/src/routes/`, `server/prisma/` |
| Live sync | Yjs over a WebSocket at `/yjs/<treeId>`, relayed between server instances through Redis 7 | `server/src/ws/` |
| Sign-in | Twilio Verify for texted codes, argon2 for passwords, Nodemailer for email | `server/src/lib/`, `server/src/mail/` |
| Tests | `node:test` unit tests beside the code, Playwright in `e2e/`, integration scripts in `server/tests/` | |

### How an edit travels

1. The browser sends the edit as a REST call (`POST /api/trees/:id/persons` and
   so on). Clients never change a tree through the socket.
2. The server writes the edit to the `EventLog` table (the WAL) as a `TreeEvent`
   ([`server/src/services/treeEvent.ts`](server/src/services/treeEvent.ts)) and
   applies it to the tree's live Y.Doc. Everyone connected to that tree receives
   it over the socket, including people on other instances, through Redis.
3. A background worker
   ([`server/src/workers/walDrain.ts`](server/src/workers/walDrain.ts)) applies
   the log to the `Person` and `RelationEdge` tables and marks each row
   `PROCESSED`. It never deletes rows. The Y.Doc is also saved as a `YjsDoc`
   blob, and a room loads from that blob in preference to the tables.

### Other docs

- [`PRODUCT.md`](PRODUCT.md): what the product is, its rules and its open
  decisions.
- [`DESIGN.md`](DESIGN.md): the design system.
- [`docs/specs/`](docs/specs/): feature specs, both built and planned.
- [`CLAUDE.md`](CLAUDE.md): rules for running tests against the local stack.
  Read it before you write a test that reaches the server.

### One-time setup

You need Node 22 and Docker.

```bash
npm install && (cd server && npm install)
cp server/.env.example server/.env        # defaults work as-is for local dev
docker compose up -d postgres redis       # postgres on 5433, redis on 6379
cd server && npx prisma generate && npx prisma migrate dev && cd ..
cd server && npm run seed && cd ..        # optional: dev users + a seeded tree
npx playwright install chromium           # first e2e run only
```

Prisma 7 no longer generates its client on install. Run `npx prisma generate` in
`server/` again after every fresh `npm install` or `npm ci` there. Otherwise the
API fails at boot.

### Run the app

```bash
cd server && npm run dev   # API + Yjs websocket on :4000
npm run dev                # vite on :5173 (repo root, second terminal); proxies /api and /yjs
```

Open <http://localhost:5173> and use a `Dev sign-in (…)` button. No code is
needed.

`server/.env.example` explains every setting, and
[Server configuration](#server-configuration) lists them. To try email sign-in
locally, set `AUTH_METHODS="phone,email"` and create an account. The server
prints every email to its log, including links, so you can open the
confirmation link from there.

### Local test data

All local test users and their seed trees are defined in one place:
[`test-users.json`](test-users.json) at the repo root. Nothing is hardcoded
elsewhere. The DEV-only sign-in buttons, the `POST /api/auth/dev-login` route
and the seed script all read that file, so editing a phone number or adding a
third user there is enough.

Load the database:

```bash
docker compose up -d postgres redis   # if they aren't already running
cd server && npm run seed
```

The seed is idempotent. Re-running it resets each seeded tree back to the
fixture (including its WAL and persisted Yjs state), so it doubles as "undo
whatever I just did to the test data". Rows outside the fixture are untouched.

Each test user also gets the `email` and `password` from the fixture as a
confirmed email sign-in, so with `AUTH_METHODS="phone,email"` in `server/.env`
you can sign in either way. Re-seeding resets the password and lifts any
wrong-password pause. The pair is optional per user, and the password has to
pass the sign-up rules (12+ characters, not a common one).

To test collaboration, run `npm run dev` in both `server/` and the repo root.
Then open the sign-in screen in two browser profiles (or one normal and one
incognito window, since they need separate cookie jars) and click a different
`Dev sign-in (…)` button in each. Both seeded users are members of the same
tree, with different roles, so opening it in both windows exercises the live
Yjs sync.

#### Why test users can't leak into production

There are three independent guards, because the first one is the easiest to get
wrong:

1. `POST /api/auth/dev-login` 404s when `NODE_ENV=production`.
2. The fixture file lives at the repo root and is **not** copied into the
   server image. Even with `NODE_ENV` set wrong, the route finds no test users
   and 404s rather than minting a session. Worth knowing: the `prod` profile in
   `docker-compose.yml` sets `NODE_ENV=development` (so cookies aren't `secure`
   over plain-HTTP localhost), which means that stack relies on this guard
   rather than the first one.
3. The sign-in buttons are behind `import.meta.env.DEV`, and
   `src/auth/testUsers.ts` folds its export to `[]` outside DEV, so the bundler
   drops the fixture entirely. Verify with:

   ```bash
   npm run build && grep -c 15550000000 dist/assets/*.js   # expect 0
   ```

None of these guards covers the Vite dev server. See the
[production checklist](#production-checklist).

### Run the tests

| What | Command | Needs the stack? |
| --- | --- | --- |
| Frontend unit tests | `npm test` | no |
| Type check (tests) | `npm run test:types` | no |
| Lint | `npm run lint` | no |
| Server unit tests | `cd server && npm test` | no |
| Sign-in integration | `cd server && npm run test:auth` | postgres and redis; starts its own servers on 4020-4029 |
| Access integration | `cd server && npm run test:access` | postgres and redis; starts its own servers on 4013-4014 |
| Tree-delete integration | `cd server && npm run test:tree-delete` | postgres and redis; starts its own servers (see the file header) |
| Playwright e2e | `npm run test:e2e` (`npm run test:e2e:ui` for the UI runner) | only the `stack` project, see below |
| Collab integration | `cd server && npm run test:collab` | yes: server on :4000, postgres |
| Multi-instance collab | `cd server && npm run test:collab-cluster` | yes: see the file header |

Run one spec with `npx playwright test e2e/delete.spec.ts`. Playwright starts
`npm run dev` itself, or reuses a vite already on :5173. Failure reports land in
`playwright-report/` (`npx playwright show-report`).

#### Which e2e specs touch the server

Almost none. Most specs mount the real editor over a stubbed session through
`e2e/fixtures/editorHarness.tsx` (`editor-harness.html`), and `auth`,
`dashboard-delete` and `rename` mock every API call. Only
`e2e/canvas-sync.spec.ts` and `e2e/tree-deleted-live.spec.ts` reach the real
API on :4000. They live in Playwright's `stack` project, so
`npx playwright test --project=chromium --project=mobile` runs everything that
needs nothing but vite, and `--project=stack` runs the rest.

**The local database may hold real family trees.** Any spec that reaches the
server must create its own tree (`POST /api/auth/dev-login`, then
`POST /api/trees`), delete only what it created, and never open an existing
tree from the dashboard. `canvas-sync.spec.ts` is the model to copy. Prefer the
harness whenever the behaviour doesn't need the server. See `CLAUDE.md`.

### CI

[`.github/workflows/test.yml`](.github/workflows/test.yml) runs on every push to
any branch, except pushes that only change Markdown or `docs/`. Each job reports
on its own:

| Job | Runs |
| --- | --- |
| Frontend | lint, type check, unit tests, build, and the test-user leak check |
| Server | unit tests, build |
| Playwright | the `chromium` and `mobile` projects |
| Integration | every server integration script and the `stack` project, against Postgres and Redis containers that only exist for that job |

Playwright's HTML report is attached to the run as an artifact for 7 days, along
with the server log from the Integration job.

## Deploying

Nothing deploys automatically. The repo ships two images and a compose file.

```text
browser ──HTTPS──▶ reverse proxy (TLS)
                     ├─ /api/*   ──▶ server :4000   Express API
                     ├─ /yjs/*   ──▶ server :4000   WebSocket, live sync
                     └─ /*       ──▶ web    :5183   the built bundle
server ──▶ Postgres 16   everything that lasts
server ──▶ Redis 7       relay between instances and worker leases; nothing durable
```

Serve the web app and the API from **one origin**. The bundle calls `/api` and
`wss://<its own host>/yjs` by default, so it needs no build arguments. The
sign-in cookie is also `SameSite=Lax` and scoped to `/api/auth`, so an API on
another site would never receive it.

### 1. Provision

- Postgres 16, on persistent storage with backups.
- Redis 7. A single server instance can run without it. Two or more need it.
- A domain with HTTPS.
- A Twilio Verify service, if phone sign-in is on.
- An SMTP provider and a sending domain, if email sign-in is on.

### 2. Build the images

```bash
docker build -t family-roots-server ./server
docker build -t family-roots-web .
```

The bundle is compiled into the web image, so rebuild it on every release. If
the API ever moves to its own host, the build needs `VITE_API_BASE_URL` and
`VITE_WS_BASE_URL`. The Dockerfile only passes the first one today.

### 3. Configure the server

The server image sets `NODE_ENV=production`. Pass everything else as
environment variables (see [Server configuration](#server-configuration)). At
minimum, set these:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/family_roots
REDIS_URL=redis://HOST:6379
CLIENT_ORIGIN=https://family.example.com
JWT_ACCESS_SECRET=...       # openssl rand -base64 48
AUTH_METHODS=phone,email
TRUST_PROXY=1               # one reverse proxy in front of the API
PURGE_MODE=dry-run          # for the first few days, see the checklist
# plus TWILIO_* for phone, SMTP_URL and MAIL_FROM for email
```

The server refuses to start when a required setting is missing, or when a
setting has a value it doesn't recognise.

### 4. Migrate, then start

The server image's command doesn't run migrations. Run them before starting
each new version:

```bash
docker run --rm --env-file server.env family-roots-server npx prisma migrate deploy
docker run -d --env-file server.env -p 4000:4000 family-roots-server
docker run -d -p 5183:5183 family-roots-web
```

### 5. Put a proxy in front

The proxy terminates TLS and routes `/api` and `/yjs` to the server, with
WebSocket upgrades passed through. With [Caddy](https://caddyserver.com), which
handles certificates and WebSockets on its own:

```caddyfile
family.example.com {
	handle /api/* {
		reverse_proxy server:4000
	}
	handle /yjs/* {
		reverse_proxy server:4000
	}
	handle {
		reverse_proxy web:5183
	}
}
```

With nginx, the `/yjs/` location also needs `proxy_http_version 1.1` and the
`Upgrade` and `Connection` headers. Without them the editor loads, but edits
never arrive live.

### More than one server instance

Point every instance at the same Postgres and Redis. You don't need sticky
sessions:

- Redis relays edits and presence to whichever instance holds each socket.
- WebSocket tickets live in Postgres, so a ticket from one instance works on
  another.
- The WAL drain and the purge each run on one instance at a time, under a Redis
  lease.

The per-IP rate limits are in memory, so each instance counts on its own.
[`server/src/env.ts`](server/src/env.ts) lists the capacity knobs (resident
rooms, drain batch sizes, socket limits) with their defaults.

### Trying the production build locally

```bash
docker compose --profile prod up --build    # web on :5183, API on :4000
```

This builds both images and runs them against the compose Postgres and Redis.
It is not a production setup:

- It sets `NODE_ENV=development` so cookies work over plain HTTP, and it relies
  on the fixture being absent to keep dev sign-in shut.
- It uses the **same Postgres container as `npm run dev`**, so it runs
  migrations on, and shows, your local data.
- It needs port 4000, so stop `npm run dev` in `server/` first.
- The web image isn't given `VITE_WS_BASE_URL`, so the editor opens its socket
  on :5183, where nothing answers. Live sync between windows doesn't work in
  this setup.

### Server configuration

These go in `server/.env` locally and in the server's environment in
production. `server/.env.example` explains each one in more detail.

| Setting | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. |
| `CLIENT_ORIGIN` | yes | The public origin of the web app. It is the only origin CORS allows, and the base of every link in every email. |
| `JWT_ACCESS_SECRET` | yes | Signing secret for access tokens. Changing it costs each open tab one renewal; nobody is signed out. Refresh tokens are random values the server keeps hashed, so they need no secret. |
| `REDIS_URL` | for 2+ instances | Defaults to `redis://127.0.0.1:6379`. If Redis is unreachable, the server logs it and keeps working as a single instance. |
| `PORT` | no | Defaults to 4000. |
| `AUTH_METHODS` | no | `phone`, `email`, or `phone,email`. Unset means phone only. The sign-in screen shows only what is on, and a method that is off answers 404. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` | with phone on | Twilio Verify credentials for texted codes. |
| `SMTP_URL`, `MAIL_FROM` | with email on, in production | Where email goes. Leave both unset locally, and every email is printed to the server log, links included. |
| `CONFIRM_GRACE_DAYS` | no | Days a new email account has to confirm its address (30). |
| `TRUST_PROXY` | behind a proxy | How many reverse proxies stand in front of the API: `1` behind Caddy or nginx, `0` (default) when clients reach it directly. The per-IP sign-in limits count by the address this many hops back. Too low, and every visitor shares one allowance; too high, and a client can forge its address past the limits. |
| `PURGE_MODE` | no | `on` (default), `dry-run` or `off`. `on` deletes unconfirmed email accounts past their confirm-by date, **with every tree they own**, and sends each one a reminder the week before. Nobody is deleted until their reminder has actually been sent, so broken email deletes nothing. A reminder that goes out less than 3 days before the date, because email was failing, moves the date a week out and names the new one. Every mode, `off` included, also deletes the refresh tokens of sessions that have ended. |
| `PURGE_INTERVAL_MS` | no | How often the purge runs (an hour). |
| `PHOTO_UPLOAD_MAX_BYTES` | no | Largest photo upload, in bytes (2 MB). |
| `PHOTO_MAX_PIXELS` | no | Most pixels an upload may declare (4,000,000). Refused from its header, before decoding. |
| `PHOTO_STORED_SIDE`, `PHOTO_STORED_MAX_BYTES` | no | Side of the stored square in pixels (320), and the most bytes a stored photo may take (64 KB). |
| `PHOTO_UPLOADS_PER_WINDOW`, `PHOTO_UPLOAD_WINDOW_MS` | no | Photos one account may store per window (30 in 15 minutes). Counted in Postgres, so the limit holds across instances. |
| `PHOTOS_PER_TREE` | no | Stored photos one tree may hold (5000). |
| `PHOTO_INTAKE_SLOTS` | no | Photo intakes one instance runs at once (2). Keeps image work from slowing sign-in. |
| `ROOM_*`, `WAL_DRAIN_*`, `WS_*`, `CLIENT_*`, `DOC_SAVE_DEBOUNCE_MS`, `AWARENESS_FLUSH_MS` | no | Capacity knobs, documented in [`server/src/env.ts`](server/src/env.ts). The defaults suit one instance. |

The web app reads two optional build-time settings: `VITE_API_BASE_URL`
(default `/api`) and `VITE_WS_BASE_URL` (default `/yjs` on the page's own
host).

### Backups and recovering data

Back up Postgres, which holds everything. Redis holds nothing that needs a
backup.

If someone deletes a person or a relationship, you can rebuild it from the
`EventLog`, which keeps every change. `CLAUDE.md` explains how. Deleting a
whole tree is different: the tree's `EventLog` rows are deleted with it, so only
a database backup brings it back. The same applies to trees that the purge
removes along with an unconfirmed account.

## Production checklist

### Before the first launch

**Security**

- [ ] The site is served over HTTPS only. With `NODE_ENV=production` the sign-in
      cookie is `Secure`, so over plain HTTP browsers drop it and nobody stays
      signed in.
- [ ] The server runs with `NODE_ENV=production`. The image sets it, so check
      that nothing overrides it, as the compose `prod` profile does. This setting
      is what turns `POST /api/auth/dev-login` off.
- [ ] The public site serves the built bundle (the web image or `dist/`), never
      `npm run dev`. The Vite dev server shows the `Dev sign-in (…)` buttons. If
      the server behind it isn't in production mode and can read
      `test-users.json`, anyone who presses a button is signed in as that test
      user. Exposing the dev server through a tunnel is enough for this to
      happen.
- [ ] `JWT_ACCESS_SECRET` is a long random value, different from the one in
      `.env.example`.
- [ ] `TRUST_PROXY` is the number of reverse proxies in front of the API (`1`
      behind one Caddy or nginx). In production the server warns at startup
      when it is `0`.
- [ ] `CLIENT_ORIGIN` is the exact public origin (`https://…`, no trailing
      slash). Email links and CORS both depend on it. Invite links use whatever
      host the inviter is on, so serve the app from one canonical host.
- [ ] Postgres and Redis can't be reached from the internet. `docker-compose.yml`
      publishes 5433 and 6379 on every interface, which is fine on a laptop but
      not on a server.
- [ ] The commit you deploy passed CI, including the check that test users are
      not in the bundle.
- [ ] Rate limits see real client IPs. Today they don't; see
      [Known gaps](#known-gaps).

**Sign-in and email**

- [ ] `AUTH_METHODS` lists exactly the methods you mean to offer. At startup the
      server logs how many accounts a method that is off locks out.
- [ ] Phone on: real Twilio Verify credentials, tested by sending yourself a
      code.
- [ ] Email on: `SMTP_URL` and `MAIL_FROM` are set, and the startup log says
      which mailer is in use. SPF and DKIM are set up for the sending domain.
      Sign-up, the confirmation link and "Forgot password?" all work end to
      end with a real address.
- [ ] The startup log says `[mail] SMTP connection checked`, not
      `[mail] SMTP check failed`. Alert on both `[mail] SMTP check failed` and
      `[mail] send failed`: a failed send is otherwise only a log line, and the
      first sign of bad credentials is someone who never got their email.
- [ ] `PURGE_MODE=dry-run` for the first few days. Read the `[purge] dry-run`
      lines in the log, then switch to `on`. Deletions made by the purge can
      only be undone from a backup.

**Data**

- [ ] Postgres is backed up automatically, and you have restored from a backup
      at least once.
- [ ] The Postgres volume is on persistent storage.

**Operations**

- [ ] A health check runs against `GET /api/health`. It answers without
      touching the database, so it shows that the process is up, not that
      Postgres is reachable.
- [ ] Server logs (stdout) are kept somewhere searchable.
- [ ] With more than one instance, `REDIS_URL` points every instance at the same
      Redis.

**Policy**

- [ ] A privacy policy and terms are published. The app stores phone numbers,
      email addresses, and the names and dates of living relatives who never
      signed up themselves.

### Every release

- [ ] CI is green on the commit.
- [ ] Back up the database, run `prisma migrate deploy`, then start the new
      server.
- [ ] Rebuild the web image.
- [ ] Smoke test: sign in, open one tree in two browsers, and check that an edit
      in one appears in the other.

### Known gaps

These need code changes before a public launch.

- [ ] **Account emails are sent once, with no retry.** A confirmation, reset
      or password-changed email whose send fails is logged
      (`[mail] send failed`) and not tried again. The person can ask for it
      again, and the purge's reminder does retry until it is sent, so a failed
      send can't cost anyone their trees. An outbox table, drained with
      retries, would fix it if it ever matters.
- [ ] **The web image can't point its socket at another host.** The Dockerfile
      doesn't pass `VITE_WS_BASE_URL` through. This only matters for a
      split-origin deploy and for the compose `prod` profile.

## Roadmap

Planned or undecided. [`PRODUCT.md`](PRODUCT.md) lists the open decisions, and
[`docs/specs/`](docs/specs/) holds the specs.

- [ ] Stay signed in for 72 hours ([spec](docs/specs/stay-signed-in.md))
- [ ] An iPhone app ([spec](docs/specs/iphone-app.md))
- [ ] Comments. The Can comment role exists but doesn't do anything yet.
- [ ] Anniversaries by the lunar calendar. Today every anniversary falls on the
      recorded solar date.
- [ ] Validation logic for adding a child
- [ ] Distinct lines for different kinds of relationships
- [ ] Tree traversal for the most recent common ancestor (MRCA) of two people

## License

[MIT](LICENSE). The bundled common-password list in `server/src/lib/` is a separate MIT-licensed
work; its notice is in `10k-most-common.LICENSE`.
