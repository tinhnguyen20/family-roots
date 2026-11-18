---
title: "Server foundation: schema, photo store, photo intake"
spec: docs/specs/person-photos.md
status: done
blocked_by: []
---

## What to build

Spec sections: "What is stored", "Schema", "The photo store", "Photo intake", "Limits" (the knobs only).

- **Migration** (hand-written, Prisma 7 style like the existing ones):
  - `Photo`: id (cuid), treeId (cascade with the tree), uploaderId (plain string, no relation),
    byteSize, width, height, createdAt. Index on `treeId` and on `(uploaderId, createdAt)`.
  - `PhotoBytes`: photoId (PK, cascade with Photo), bytes (`Bytes`). Add
    `ALTER TABLE "PhotoBytes" ALTER COLUMN "bytes" SET STORAGE EXTERNAL;` to the SQL.
  - `TreeMember.personId`: optional, `@unique`, relation to Person with `onDelete: SetNull`.
  - Run `prisma generate`. Apply the migration **only** to the local dev database through
    `prisma migrate dev` / `deploy`. It adds tables and a nullable column, so the user's data is untouched.
- **Capacity knobs** in `env.ts` (names in the README).
- **Photo store port** with `put`, `get`, `removeTree`. Provide an in-memory adapter and a Prisma adapter.
  `removeTree` is a no-op for Prisma because the cascade does the work.
- **Photo intake**: pure, no request, response or db. Steps 1–7 from the spec, using `sharp` (add it
  to server deps, pinned exactly), mozjpeg, the 64 KB cap with one retry at q60,
  `sharp.block`/`unblock` limited to the JPEG and PNG loaders, `limitInputPixels`, `sharp.cache(false)`,
  and `sharp.concurrency(1)`. Return `{ ok: true, jpeg, width, height } | { ok: false, code }`.
- One small function that joins intake to a store (accept → put → result), used by ticket 03 and
  tested here against the in-memory store.

## Tests

Spec "Seam 1" in full, as `server/tests/photoIntake.test.ts` (and `photoStore.test.ts` if that is
cleaner). Build fixtures in the test, with sharp or raw bytes. Commit no binaries.

## Notes

- `server/tests/walDrain.test.ts` is the prior art for an in-memory port.
- Check that sharp installs for linuxmusl in `server/Dockerfile` (`npm install --omit=dev` on
  node:22-alpine). If it does not, note it for ticket 08. Do not change the Dockerfile here.
