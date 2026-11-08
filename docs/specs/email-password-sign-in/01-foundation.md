---
title: "Foundation: nullable phone, one session helper, methods switch"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: []
---

## What to build

The groundwork every other server and client ticket stands on. No email route yet.

**Schema.** One hand-written migration (`prisma/migrations/20261108000000_email_password_accounts/`):
- `User`: `phone` nullable (still unique). Add `email` (nullable, unique), `passwordHash`, `emailConfirmedAt`, `confirmBy` (indexed), `reminderSentAt`, `failedPasswordAttempts` (int, default 0) and `passwordPausedUntil`.
- New `EmailLink`: `id`, `userId` (cascade), `purpose` (enum `CONFIRM_EMAIL` | `RESET_PASSWORD`), `address`, `tokenHash` (unique), `expiresAt`, `usedAt?`, `createdAt`, indexed on `userId`.
- Raw SQL CHECK constraints: `phone IS NOT NULL OR email IS NOT NULL`, and `(email IS NULL) = ("passwordHash" IS NULL)`.
- Existing rows need no backfill.

**Null phone everywhere.** Make each non-null phone assumption safe (list in notes/server.md):
- `lib/jwt.ts` payload becomes `{ sub }` only. Tokens already issued with `phone` still verify, because nothing reads it.
- `memberView.ts` and `MemberRow` types.
- `trees.ts` `phoneLast4` must not crash on null.
- `prisma/seed.ts`.
- The existing integration scripts' helpers.
- Client `AuthUser` and `MemberRow` in `src/auth/api.ts` and `src/family-tree/treeApi.ts`.
- `Dashboard.tsx:239`, which must show nothing rather than "null".

**One session helper.** `server/src/lib/session.ts`:
- `serializeUser(user)` returns the wire `user` from the README.
- `startSession(res, user)`: fill a missing display name (move `ensureDisplayName` here), create the refresh token, set the `rt` cookie, answer `{ accessToken, user }`.
- Route `/otp/check`, `/dev-login`, `/refresh`, `GET /me` and `PATCH /me` through these, so the five inline `user` literals go.

**Methods switch.**
- `AUTH_METHODS` in `env.ts`: a comma list of `phone`/`email`, default `phone`. Refuse to start on an empty list or an unknown name.
- The Twilio settings are required only when phone is on, and the Twilio client in `lib/twilio.ts` is created lazily on first use, not at import.
- `GET /api/auth/methods` (no auth).
- A `requireMethod('phone' | 'email')` middleware that answers 404 the way dev-login does in production. Put it on `/otp/start` and `/otp/check` now; later tickets put it on their routes.
- At startup, for each method that is off, log `[auth] <method> sign-in is off: <n> accounts can sign in only by <method>`. Counts only.
- Dev-login ignores the setting (still 404 in production).

**Client single path.**
- `authApi.ts`: one `startSession(data)` that stores the token and returns the user. `confirmOtp` and `devLogin` use it, and later email routes will too.
- `AuthContext`: one `adopt(user)`. Also a way for screens to reload the user, e.g. expose `refreshUser()` wrapping `refreshSession()`.
- A `useAuthMethods()` hook over `GET /methods`. On failure it falls back to `{ phone: true, email: false }`.
- Update the stale `{sub, phone}` comment in `authApi.ts`.

**Integration harness.**
- `server/tests/support/authHarness.ts`:
  - Starts instances with `spawn(process.execPath, ['--import','tsx','src/index.ts'])` on ports from `AUTH_IT_PORT_BASE` (default 4020), with extra env per instance.
  - Collects output, parses console-mailer blocks (README format) into messages, and creates accounts the script owns.
  - Phone accounts use made-up numbers not in `test-users.json`, inserted with prisma and a token signed directly, as `tree-delete.integration.ts` does.
  - Email accounts use addresses on `example.test`.
  - Deletes them (owned trees first, because of RESTRICT).
- `server/tests/auth.integration.ts` is a runner over section modules in `server/tests/auth/`. Cleanup runs before results are reported, and it exits 1 on any failure.
- `server/package.json` script `test:auth`.
- A CI step in `.github/workflows/test.yml`'s Integration job beside tree-delete, with `working-directory: server` and `timeout-minutes: 3`.
- First section `methods.ts`:
  - The access token from a session carries no `phone` claim.
  - `/methods` is right for `phone`, `email` and `phone,email`.
  - An instance with `AUTH_METHODS=email` and **no Twilio env at all** boots, answers 404 on `/otp/start`, and `/methods` says so.
  - An instance with `AUTH_METHODS=` refuses to start.

## Stories covered
42, 43 (session sameness), 58, 65, 66, 67, 69, 70 (the endpoint the screen reads), 71 (phone side), 73. Spec sections: "Sign-in methods are interchangeable", "Switching methods on and off", "Schema".

## Pointers
- notes/server.md (auth router, jwt, env, schema, integration scripts, the null-phone list), notes/client.md (auth module).
- Pattern for settings: `env.ts` capacity knobs and their doc comments.

## Done when
- Unit tests pass: a unit test for the `AUTH_METHODS` parse and for `serializeUser`.
- `test:auth` passes against your container.
- Existing server unit tests, root `npm test`, `npm run test:types` and `npm run lint` pass.
- Phone sign-in behaves exactly as before with the default setting.
