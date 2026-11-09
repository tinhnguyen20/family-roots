---
title: "Purge adapter, reminders and wiring"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: ["04", "06"]
---

## What to build

- **`server/src/workers/prismaPurgeStore.ts`**, the only code that touches the tables for the purge. It implements ticket 04's store port.
  - Candidates: SQL pre-filter on all three conditions, using the `confirmBy` index.
  - The locked unit of work is one interactive transaction:
    1. `SELECT … FOR UPDATE` on the account row (the same lock ticket 06's confirm takes).
    2. Re-read it.
    3. Let the core re-apply `isPurgeable`.
    4. Count people per owned tree, delete the owned trees, then the account.
  - Trees go first because `FamilyTree.ownerId` is RESTRICT. Memberships, refresh tokens and email links cascade.
  - Reminder candidates and mark-reminded.
- **Reminders**: `sendReminder` issues a fresh confirmation link through ticket 06's `emailLinks.ts` (voiding earlier ones) and sends ticket 02's `reminderMessage` with the number of trees at stake. It resolves only once the send is handed off, so `reminderSentAt` is recorded after.
- **Room close**: `onTreesDeleted` calls `closeDeletedTree(treeId)` for each tree after commit, which reaches other instances through Redis, as the tree-delete route does.
- **Lease**: parametrise the key in `redisDrainLease.ts` (keep `walDrain:leader` as the drain's) and give the purge its own, e.g. `purge:leader`. Fail-open is fine.
- **Settings**:
  - `PURGE_MODE` (`on` default, `dry-run`, `off`; refuse unknown).
  - `PURGE_INTERVAL_MS` (default 1 hour).

  Doc comments in `env.ts` and `.env.example`, with a note to deploy `dry-run` first.
- **Start it** from `src/index.ts` next to the WAL drain.

## Stories covered
22, 23, 24, 28, 29, 30, 31, 32, 33 (the adapter and wiring). Spec section "The purge" and the purge part of "Seam 1".

## Pointers
- Ticket 04's `purge.ts` and its fakes; `workers/prismaWalStore.ts`; `ws/yjsRooms.ts` `closeDeletedTree`; `routes/trees.ts` tree delete; notes/server.md (schema, WAL drain, trees routes).

## Integration cases
A new section under `server/tests/auth/`. **Safety is the point.**
1. Create the script's own accounts and trees through the API or prisma:
   - an unconfirmed email account that owns a tree, with a socket connected to that tree on a spawned instance;
   - an account with a confirmed email;
   - an account with a phone;
   - a tree owned by another script account that the unconfirmed account has joined.
2. Backdate the `confirmBy` of **only these accounts** to `2000-01-01T00:00:00Z`.
3. Run one purge cycle **in the script's process** (core + Prisma adapter + a real or always-granted lease), with the clock injected as `2000-01-01T00:01:00Z` and mode `on`. No real account can have a `confirmBy` before 2000, so the cycle can only select the script's rows.
4. Assert:
   - the unconfirmed account and its tree are gone, and the socket was closed;
   - the confirmed-email account is untouched;
   - the phone account is untouched;
   - the joined tree is untouched.

Spawned instances run with `PURGE_MODE=off`, so only the in-process cycle runs.

## Done when
The integration cases, ticket 04's unit tests and every suite in notes/dev-env.md pass. Starting the server with `PURGE_MODE=dry-run` against your container logs a dry-run cycle.
