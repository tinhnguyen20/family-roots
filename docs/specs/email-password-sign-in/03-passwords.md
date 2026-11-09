---
title: "Password module"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: []
---

## What to build

`server/src/lib/password.ts`, a deep module with no routes:

- **Normalisation**: Unicode NFKC. What is checked and what is hashed are both the NFKC form.
- **Rules**: `checkPasswordRules(password, { email? })` returns `{ ok: true }` or `{ ok: false, rule, message }`:
  - `too-short`: under 12 characters.
  - `too-long`: over 128.
  - `common`: on the bundled list, case-insensitive.
  - `is-email`: equal to the account's email, case-insensitive.

  Lengths count code points after NFKC. No composition rules. The messages are lowercase and never contain the value.
- **Common list**: vendor SecLists `Passwords/Common-Credentials/10k-most-common.txt` (MIT) as a server-only file next to the module, with a short attribution comment or LICENSE note. Load it once into a Set. Never ship it to the client.
- **Zod**: a `passwordField(…)` schema helper that applies the rules and reports the failed rule's message. A validation error never echoes the input (check what zod 4 puts in `issues`, and that `errorHandler` sends nothing that includes the value).
- **Hashing** with `argon2`, argon2id, at least memoryCost 19456 KiB, timeCost 2, parallelism 1, stored as the encoded string:
  - `hashPassword(pw)`.
  - `verifyPassword(hash, pw)`.
  - `needsRehash(hash)`: true when the stored parameters are below the current ones.
  - `verifyAgainstDummy(pw)`: verifies against a fixed dummy hash, computed once, so a miss on an unknown address costs the same as a wrong password.
- **Alpine**: confirm the `argon2` prebuilt binary loads on musl. For example, run `docker run --rm -v <worktree>/server:/app -w /app node:22-alpine sh -c "npm ci --omit=dev --ignore-scripts=false && node -e \"require('argon2')\""` or an equivalent minimal check. Note the result in your report.

## Stories covered
7, 8, 55, 37 (the dummy hash). Spec section "Passwords".

## Pointers
- notes/server.md (validation module, errorHandler, Dockerfile).

## Done when
- node:test unit tests cover each rule at its boundary (11/12/128/129 code points, a decomposed string that NFKC shortens, a common password in mixed case, the email), hash/verify round trip, `needsRehash` true for a hash made with weaker params, and the rule message not containing the value.
- Server `npm test` and `npm run build` pass. The Alpine check is done.
