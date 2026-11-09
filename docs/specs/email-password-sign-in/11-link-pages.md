---
title: "Confirm and reset link pages (client)"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: ["01", "05"]
---

## What to build

- **Reading the link**: at app start, call ticket 05's `takeLinkFromFragment` once (before anything can bounce a signed-out visitor). It strips the fragment and routes to a `confirm` or `reset` page. Add both routes to the `Route` union and to the signed-out bounce exemption in `FamilyTreeApp.tsx`.
- **Confirm page**:
  - Posts the token to `/email/confirm`. It never creates a session.
  - On success: "your email is confirmed". If signed in on this device, reload the user (ticket 01's `refreshUser`) and offer "go to your trees". If not, offer "sign in".
  - On 400: "this link has expired or was already used", and how to get a new one (sign in and press "send it again" on your trees page).
- **Reset page**:
  - A new-password field (`autoComplete="new-password"`, show control, at least 16px, the live length rule).
  - Posts `{ token, password }` to `/password/reset`. On success, go through the single session path and continue as after a sign-in.
  - A 400 password rule shows that rule. A bad link shows the expired message with a way to the forgot page (ticket 10 builds it; if it isn't on the integration branch yet, link to the `forgot` route name and let the merge join them).
- **Client API**: `confirmEmail(token)` and `resetPassword(token, password)` in `src/auth/authApi.ts`.

## Stories covered
14, 15, 20, 21 (the user reload), 46, 47 (client side). Spec section "The web app" (link pages) and "Email delivery" (fragment).

## Pointers
- notes/client.md (routing, the bounce at `FamilyTreeApp.tsx:46-51`, the `readJoinToken` pattern, `refreshSession`), and ticket 05's `linkFragment.ts`.

## Done when
- Unit tests for any pure logic you add. Root `npm test`, `npm run test:types` and `npm run lint` pass.
- Checked by hand or with a throwaway local Playwright run: opening `/#confirm=x` signed out lands on the confirm page, not landing, and the address bar no longer shows the token.
