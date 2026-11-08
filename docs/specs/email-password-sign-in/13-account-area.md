---
title: "Account area (client)"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: ["10", "12"]
---

## What to build

The dashboard's account area (`.ft-dash-who` in `src/family-tree/Dashboard.tsx`, where the phone is shown today).

- **Shows** the phone number (if any), the email (if any, in mono per the Two Hands Rule), and whether the email is confirmed.
- **"add email and password"**: when email is on (`useAuthMethods()`) and the account has no email. A small `<form>` with `autoComplete` email / new-password, a show control and the live length rule. Posts `POST /me/email` and adopts the returned user. Show 409 as the README copy and a rule failure as its message.
- **"add phone number"**: when phone is on and the account has no phone. Request a code through `/otp/start`, then post `{ phone, code }` to `POST /me/phone`, then adopt the user. Reuse the phone field and code entry from `Login.tsx`; extract a shared component if that keeps it one implementation. Show 409 as the README copy.
- **"change password"**: when the account has an email. Fields for the current and new passwords (`current-password` / `new-password`). Posts `POST /me/password`. A 403 shows "current password is incorrect", a 429 the pause message. On success, say other devices were signed out.
- **Client API**: `addEmail`, `addPhone` and `changePassword` in `src/auth/authApi.ts`.
- Never show another member's email anywhere.

## Stories covered
52, 53, 59, 60, 61, 62, 63 (client side). Spec section "The web app" (account area).

## Pointers
- notes/client.md (dashboard account area, Login phone field, styling), and tickets 10 and 12's code on the integration branch.

## Done when
- Unit tests for any pure logic (e.g. which controls show for which account and methods).
- Root `npm test`, `npm run test:types` and `npm run lint` pass.
- The existing dashboard specs (`dashboard-delete.spec.ts`, `rename.spec.ts`) still pass through your local Playwright config.
