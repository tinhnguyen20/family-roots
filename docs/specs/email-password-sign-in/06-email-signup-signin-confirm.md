---
title: "Email sign-up, sign-in and confirmation (server)"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: ["01", "02", "03"]
---

## What to build

The email method's core routes, in a new `server/src/routes/emailAuth.ts` mounted under
`/api/auth`. Every email route sits behind `requireMethod('email')`.

- **Email links**: `server/src/lib/emailLinks.ts`, modelled on `lib/wsTickets.ts`. Issuing a link of a purpose stores only the token hash, with the address it was sent to, and marks every earlier unused link of that purpose for that account as used. Confirmation links last 7 days; reset links last 1 hour (ticket 07 uses them). Consuming one is atomic and single-use.
- **`POST /email/signup` `{ email, password }`**:
  - Normalise the email and apply `checkPasswordRules` (with the email).
  - Create the account with `confirmBy = now + CONFIRM_GRACE_DAYS` (new setting, default 30, read only here).
  - `startSession`, then issue a confirmation link and `sendAfterResponse` the confirmation message stating the date.
  - 409 with the README copy if the address is taken, including the P2002 race.
- **`POST /email/login` `{ email, password }`**:
  - If the account is paused, answer 429 with the README copy, whether the password is right or wrong.
  - Otherwise verify, or `verifyAgainstDummy` when there is no such account or no hash.
  - Any miss answers 401 with one identical body. A wrong password increments `failedPasswordAttempts`; the 10th in a row sets `passwordPausedUntil = now + 15 min`.
  - A correct password clears the count and pause, re-hashes if `needsRehash`, and calls `startSession`. A pause that has run out is cleared.
  - Phone sign-in is never affected by the pause.
- **`POST /email/confirm` `{ token }`**:
  - In one transaction: lock the account row (`SELECT … FOR UPDATE`, the same lock ticket 09's purge takes), check the link is unused, unexpired, of purpose confirm, and that its address equals the account's current email.
  - Then mark it used and set `emailConfirmedAt` and clear `confirmBy` in one write.
  - Any failure answers 400 with the README copy. It creates no session and sets no cookie. GET does nothing.
- **`POST /me/email/resend`** (bearer): a fresh confirmation link. 429 if the last confirm link for this account was created under a minute ago (DB-based, so it holds across instances). Refuse if the email is already confirmed.
- **`PATCH /me/email` `{ email }`** (bearer):
  - Corrects the address while the **email** is unconfirmed. Read the spec's "while the account is unconfirmed" as the email being unconfirmed, so a phone account that added a mistyped email can fix it too; no confirmed address ever changes. Mention this reading in your report.
  - 409 if taken. Issues a fresh link, which voids the old ones. Never moves `confirmBy`. Answers `{ user }`.
- **Limiters** (express-rate-limit, per IP, in the style of the OTP limiters):
  - sign-up 10 per hour;
  - sign-in 20 per 15 min;
  - link submissions (confirm, and reset in ticket 07) 20 per 15 min, exported for reuse.
- **Mailer at startup**: build it with ticket 02's `selectMailer`, with `emailOn` from `AUTH_METHODS`, so production + email on + no SMTP refuses to start.
- **Invites**: `POST /api/trees/:id/invites` answers 403 with the README copy when the caller's `confirmBy` is set. Joining by link is unchanged.
- **Logs**: no password, hash, token or link is ever logged.

## Stories covered
1, 2, 3, 4 (server side), 5, 12, 13, 14, 15 (server side), 17, 18, 19, 20 (server side), 21 (server side), 25, 27, 28 (the lock), 35, 36, 37, 38, 39, 40, 41, 64, 71 (email side). Spec sections "Email confirmation", "Sign-up reveals that an address is in use", "Invites", "Throttling", "API contract".

## Pointers
- notes/server.md (auth router, limiters, wsTickets, trees routes), and tickets 01–03's modules on the integration branch.

## Integration cases
Sections under `server/tests/auth/`. Start fresh instances per group so the per-IP limits don't trip, or add a test-only override that refuses to apply in production.
- Sign-up creates a session; the account comes back unconfirmed with a `confirmBy`; the confirmation email goes out containing that date.
- The link confirms once. Refused: a second use, an expired link (backdate your own row), and links from before a correction or a resend. Confirming sets no cookie and returns no token.
- Sign-in works with the right password, before and after confirming. A wrong password and an unknown address get identical 401 bodies.
- Ten wrong passwords pause the account, and the eleventh, right or wrong, gets 429. (Ticket 07 adds "a reset clears it".)
- Invite creation is refused while unconfirmed and allowed once confirmed. Joining by link works unconfirmed.
- An instance with `AUTH_METHODS=phone` answers 404 on every email route.
- Password and token values never appear in instance output outside console-mailer blocks.

## Done when
The integration cases, unit tests for anything pure (e.g. pause arithmetic), and every suite in notes/dev-env.md pass.
