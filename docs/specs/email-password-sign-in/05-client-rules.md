---
title: "Client pure rules"
spec: docs/specs/email-password-sign-in.md
status: open
blocked_by: []
---

## What to build

Pure client modules with unit tests beside them. No components.

- `src/auth/email.ts`: `normalizeEmail(raw)` (trim, lower-case) and `validateEmail(raw)` → `{ ok: true; email } | { ok: false; error }`. Shape check only (something@something.something), with lowercase error copy.
- `src/auth/password.ts`: `MIN_PASSWORD = 12`, `MAX_PASSWORD = 128`, `checkPasswordLength(raw)` → `{ ok: true } | { ok: false; error }`, counted in code points after NFKC. Header comment in the style of `displayName.ts`: it mirrors `server/src/lib/password.ts`, the duplication is deliberate, change one and change the other. The common-password list is server-only and not mirrored.
- `src/auth/confirmBy.ts`: wording for the dashboard note from an ISO `confirmBy` and `now`. It returns the date in words (reuse `personDates.ts` helpers where they fit), and how far off it is when close (e.g. "today", "tomorrow", "in 6 days"). The note in ticket 12 builds its sentence from this.
- `src/auth/linkFragment.ts`: `takeLinkFromFragment({ location, history })` reads `#confirm=<token>` or `#reset=<token>`, returns `{ kind: 'confirm' | 'reset', token } | null`, and removes the fragment from the address bar and history with `history.replaceState`, keeping path and query (so a `?join=` survives). The browser objects are injected, like `guidesVisibility.ts`, so the test runs under node.

## Stories covered
6 (the rule the form shows live), 16 (the wording), 38 (client normalisation), and "Client unit tests" in the spec's Testing Decisions.

## Pointers
- notes/client.md ("Rules mirrored client/server", the guidesVisibility seam, date helpers).

## Done when
- `*.test.ts` beside each module (node:test, the existing header style): trim/case/shape; 11/12/128/129 code points and an NFKC case; date wording at today, tomorrow, a week out and a month out; fragment read for each kind, garbage fragments, and that `replaceState` keeps path and query.
- Root `npm test`, `npm run test:types` and `npm run lint` pass.
