---
title: "Password reset and change (server)"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: ["06"]
---

## What to build

Email-method routes (behind `requireMethod('email')`), in their own route file or in `emailAuth.ts`.

- **`POST /password/forgot` `{ email }`**:
  - Always the same 200 body, whatever happens.
  - A per-address limit of 1 per minute (keyed by the normalised email, checked **before** the lookup; when hit, still 200 and nothing sent), plus a per-IP limiter of 5 per 15 min.
  - Sends a reset link only to an account that has this email. A phone-only account gets nothing.
- **`POST /password/reset` `{ token, password }`**:
  - Uses the link-submission limiter from ticket 06.
  - The reset link (1 hour) must be unused and unexpired, and its address must equal the account's current email.
  - Rules: `checkPasswordRules` with the account's email. A rule failure names the rule.
  - In one transaction under the account row lock: set the new hash, mark the link used, confirm the email if unconfirmed (set `emailConfirmedAt`, clear `confirmBy`), clear the pause, and revoke **every** refresh token on the account.
  - Then `startSession`, and `sendAfterResponse` the password-changed message.
  - A bad link answers 400 with the README copy.
- **`POST /me/password` `{ currentPassword, newPassword }`** (bearer):
  - The account must have a password.
  - A paused account answers 429.
  - A wrong current password counts towards the pause and answers **403** `current password is incorrect`. Not 401: the client's `apiFetch` treats 401 as an expired token and retries.
  - On success: set the hash, clear the pause, revoke every refresh token except the one this request's `rt` cookie presents (all of them if none is presented), and send the password-changed message. The presenting session stays signed in.
- **Session helper**: add `revokeSessions(userId, { exceptTokenHash? })` to `server/src/lib/session.ts`.

## Stories covered
44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54. Spec sections "Password reset" and "Changing a password".

## Pointers
- Ticket 06's `emailLinks.ts`, limiters and pause logic; `lib/session.ts`; notes/server.md (refresh rotation).

## Integration cases
A new section under `server/tests/auth/`.
- Forgot-password answers identically for a known address, an unknown address and a phone-only account, and sends mail only for the first.
- A reset link works once, signs in (cookie and token), confirms an unconfirmed address (`confirmBy` null after), revokes the account's other refresh tokens (an old `rt` cookie now gets 401 on `/refresh`), and the password-changed email goes out.
- A reset clears a pause (after ten wrong passwords).
- Changing the password keeps the presenting session (its `rt` still refreshes) and revokes another (a second session's `rt` gets 401). A wrong current password gets 403.

## Done when
The integration cases and every suite in notes/dev-env.md pass.
