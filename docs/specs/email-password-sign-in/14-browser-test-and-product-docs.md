---
title: "Browser test and PRODUCT.md"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: ["10", "11", "12"]
---

## What to build

- **One browser test** in `e2e/auth.spec.ts` (chromium project; no new `stack` spec):
  - No server: one catch-all `page.route('**/api/**')` with a path switch (the `share-access.spec.ts` pattern) that answers 500 for anything unmocked, so nothing reaches vite's proxy.
  - `/auth/methods` says email is on.
  - Sign up by email, then land on the dashboard with the unconfirmed note and its date.
  - Open the new-tree screen and find no invite link (the confirm prompt instead).
  - Open the confirmation link page (`/#confirm=<token>`), then see the note gone.
  - `page.goto` reloads the app and drops the in-memory token, so `/auth/refresh` must be a stateful mock: 401 before sign-up, then the unconfirmed user, then the confirmed user once `/auth/email/confirm` was called.
- **PRODUCT.md**: replace the Fixed line "Sign-in is a phone number and a texted code. No passwords, no email accounts. This is not changing." and Operating Context step 1 so they describe both methods, the owner's switch, and confirm-your-email. Keep the document's voice.
- **README / setup docs**: if they document server env or sign-in, add `AUTH_METHODS`, the mail settings and the purge settings briefly.

## Stories covered
The spec's "Browser test" in Testing Decisions, and "PRODUCT.md says the opposite today" in Further Notes.

## Pointers
- notes/client.md (Playwright section), `e2e/share-access.spec.ts:27-80`, `e2e/auth.spec.ts`, notes/dev-env.md (local Playwright config, `--reporter=line`).

## Done when
- The new test and the rest of `e2e/auth.spec.ts` pass through your local Playwright config (`--project=chromium --reporter=line`), three runs in a row.
- Root `npm test`, `npm run test:types` and `npm run lint` pass.
