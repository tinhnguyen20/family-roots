---
title: "Sign-in screen, email form, forgot page (client)"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: ["01", "05"]
---

## What to build

- **Methods**: the sign-in screen (`src/family-tree/Login.tsx`) draws what `useAuthMethods()` reports.
  - Both on: phone first, email one press away.
  - One on: only that one, with no trace of the other.
  - Dev-login buttons stay in DEV whatever the methods.
- **Email form**: a real `<form>` with a submit handler, switching between "sign in" and "create account".
  - `type="email"`, `inputMode="email"`, `autoComplete="email"`. Password `autoComplete="current-password"` when signing in and `"new-password"` when creating.
  - At least 16px text on phones. A show-password control (wrapper-frame pattern, `aria-pressed`).
  - The length rule from ticket 05 shown while typing on "create account". "forgot password?" on "sign in".
  - Server answers:
    - 409: the README copy, with "sign in" (switch mode, keep the address) and "forgot password?".
    - 401: the generic message.
    - 429: the pause message.
    - 400 password rule: that rule's message.
  - On success, go through ticket 01's single session path and the same `onLoggedIn`, so the dashboard, new tree or invited tree follows exactly as for phone.
- **Forgot page**: a `forgot` route reached from the form, with its address prefilled. It posts `/password/forgot` and always shows the same "if an account uses this address, a link is on its way" reply. Add `forgot` to the signed-out bounce exemption in `FamilyTreeApp.tsx`.
- **Client API**: `signUpWithEmail`, `signInWithEmail`, `requestPasswordReset` in `src/auth/authApi.ts`, plus whatever `AuthContext` needs.
- **Rename** "log in" → "sign in" in the interface:
  - "Sign in to a tree" on the landing card, the "Sign in" heading, "Signing in…".
  - DESIGN.md's Headline example.
  - Fix the stale Landing line ("you'll need a tree-id + password").
  - Update any e2e spec that clicks the old text (`git grep -n "Log in" e2e src`).

## Stories covered
1, 2, 5, 6, 8, 9, 10, 11, 35, 37, 40, 44, 45 (client side), 70. Spec sections "The web app" (Sign-in screen, Email form) and "Vocabulary".

## Pointers
- notes/client.md (sign-in flow, continuation, styling, DESIGN.md rules, vocabulary decision), and ticket 05's `email.ts`/`password.ts`.
- DESIGN.md is the authority on look: system values in mono, lowercase copy, the Red Pen Rule for errors.

## Done when
- Unit tests beside the code for any pure state you add (e.g. form mode and error mapping).
- Root `npm test`, `npm run test:types` and `npm run lint` pass.
- The existing `e2e/auth.spec.ts` dev-login tests still pass through your local Playwright config. Ticket 14 writes the new browser test, not this ticket.
