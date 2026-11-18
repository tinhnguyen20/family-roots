---
title: "Client pure modules: permissions, file check, address"
spec: docs/specs/person-photos.md
status: open
blocked_by: []
---

## What to build

Spec sections: "Permissions" (the client side), "The photo address" (the client never trusts it),
and "Checks before the crop opens".

- `permissions.ts`: add `markSelf` and `editOwnPhoto` on the VIEWER rung, and
  `mayChangePhoto(role, personId, myPersonId)`. Nothing compares roles.
- A photo-address module: `photoAddressFor(value, treeId): string | null`. It returns the address only
  when the value matches the README regex *and* names `treeId`. Everything else, including a full
  URL, gives null.
- A photo-check module: given a file's declared type, its first bytes and its dimensions (or
  "would not open"), answer `ok` or one reason (`not-jpeg-or-png`, `type-mismatch`, `unreadable`,
  `too-small`). Give one sentence per reason *and* per server refusal code (README list), plus
  sentences for 413, 415, 429 (with the time), 409 ceiling, 503, 403 (role lowered or mark cleared),
  and 409 mark taken. This is the one place that words a refusal.

## Tests

Tables, beside each module (`*.test.ts`), run by the existing client unit command. Cover
`mayChangePhoto` for every role, own person or not, marked or not. The existing ladder test must
still pass.
