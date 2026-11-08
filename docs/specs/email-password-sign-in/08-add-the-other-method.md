---
title: "Add the other method (server)"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: ["06"]
---

## What to build

- **`POST /api/auth/me/email` `{ email, password }`** (bearer, `requireMethod('email')`):
  - Only for an account without an email (otherwise 409 or 400 with a clear message).
  - Normalise the email and apply `checkPasswordRules` with it. 409 with the README copy if another account has the address.
  - Set email and hash. **No `confirmBy`**: a phone account is already confirmed.
  - Issue a confirmation link and `sendAfterResponse` the confirmation message with no date. Answer `{ user }`.
  - Password sign-in works for the account straight away.
- **`POST /api/auth/me/phone` `{ phone, code }`** (bearer, `requireMethod('phone')`):
  - Only for an account without a phone.
  - Check the number is not taken **before** calling Twilio, so the taken case is testable without Twilio (409 with the README copy).
  - Then `checkVerification(phone, code)`. A bad code answers 400 `incorrect or expired code`, matching the phone screen.
  - Then, under the account row lock, set the phone and clear `confirmBy`. The email itself stays unconfirmed. Answer `{ user }`.
  - The code is requested through the existing `/otp/start`.
- No route removes a method.

## Stories covered
26, 59, 60, 61, 62. Spec section "Adding the other method".

## Pointers
- Ticket 06's `emailAuth.ts` and `emailLinks.ts`; `lib/session.ts` (`serializeUser`); `lib/twilio.ts` (lazy client from ticket 01); notes/server.md.

## Integration cases
A new section under `server/tests/auth/`.
- The phone account is one the script creates itself, with a made-up number not in `test-users.json`, signing a token directly (harness from ticket 01). Never a dev-login user.
- Adding email to it works: `user.email` is set, `emailConfirmed` is false, `confirmBy` is null, a confirmation email goes out, and email sign-in with that password works.
- Adding email is refused with 409 for a taken address.
- Attaching a phone to an email account is refused with 409 for a taken number. The Twilio check itself is not exercised.

## Done when
The integration cases and every suite in notes/dev-env.md pass.
