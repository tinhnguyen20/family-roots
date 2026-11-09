# Email and password sign-in: tickets

The spec is `../email-password-sign-in.md`. Each ticket is one file here; `status: done` in its
front matter closes it, set by the merge that lands its work on `feature/email-password-sign-in`.
`blocked_by` lists tickets that must be done before it starts.

## Contracts every ticket keeps to

These are fixed so that tickets built in parallel agree.

- **The wire `user`**, from every session route, `GET /me` and `PATCH /me`:
  `{ id, name, phone: string | null, email: string | null, emailConfirmed: boolean, confirmBy: string | null }`.
  `confirmBy` is an ISO date-time; non-null means "unconfirmed", the one test on both sides.
- **Session routes** answer `{ accessToken, user }` and set the `rt` cookie, through
  `server/src/lib/session.ts` (ticket 01). The access token carries `{ sub }` only.
- **`GET /api/auth/methods`** answers `{ phone: boolean, email: boolean }`.
- **Settings** (each documented in `env.ts` and `server/.env.example`): `AUTH_METHODS` (default
  `phone`), `SMTP_URL`, `MAIL_FROM`, `CONFIRM_GRACE_DAYS` (30), `PURGE_MODE` (`on`|`dry-run`|`off`,
  default `on`), `PURGE_INTERVAL_MS` (3600000). Test-only: `AUTH_IT_PORT_BASE` for the integration script.
- **Links**: `${CLIENT_ORIGIN}/#confirm=<token>` and `${CLIENT_ORIGIN}/#reset=<token>`. Token in the
  fragment, never the query string. Server only acts on POST.
- **Console mailer output**, which the integration script parses:
  ```
  [mail] ----- message -----
  to: <address>
  subject: <subject>

  <text body>
  [mail] ----- end -----
  ```
- **Error copy** (lowercase, as the interface shows it):
  - 409 sign-up / add email: `an account with this email already exists`
  - 401 sign-in: `incorrect email or password`
  - 429 paused: `too many wrong passwords. wait 15 minutes or reset your password`
  - 400 bad link: `this link has expired or was already used`
  - 403 invite while unconfirmed: `confirm your email to invite people`
  - 409 attach phone: `another account already uses this number`
- **Integration script**: `server/tests/auth.integration.ts` is a runner; each ticket adds its
  cases as its own section file under `server/tests/auth/`, using the harness in
  `server/tests/support/authHarness.ts` (ticket 01). One line per section in the runner keeps
  parallel tickets from colliding.
- **Interface words**: "sign in", "create account", "confirm your email", "forgot password?",
  "log out". Never "log in", "verify", "user" or "credential".

## Graph

| # | Ticket | Blocked by |
|---|---|---|
| 01 | Foundation: nullable phone, one session helper, methods switch | — |
| 02 | Mailer port, adapters and the four messages | — |
| 03 | Password module | — |
| 04 | Purge core | — |
| 05 | Client pure rules | — |
| 06 | Email sign-up, sign-in and confirmation (server) | 01, 02, 03 |
| 07 | Password reset and change (server) | 06 |
| 08 | Add the other method (server) | 06 |
| 09 | Purge adapter, reminders and wiring | 04, 06 |
| 10 | Sign-in screen, email form, forgot page (client) | 01, 05 |
| 11 | Confirm and reset link pages (client) | 01, 05 |
| 12 | Unconfirmed note and invite gating (client) | 01, 05 |
| 13 | Account area (client) | 10, 12 |
| 14 | Browser test and PRODUCT.md | 10, 11, 12 |
