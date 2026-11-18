---
title: "Purge core"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: []
---

## What to build

`server/src/workers/purge.ts`: the purge's decisions, written against ports, with an injected
clock. No Prisma, no Redis, no mailer imports. Ticket 09 writes the Prisma adapter and the wiring.

- **The rule** is a pure predicate in the core, `isPurgeable(account, now)`. All four must hold: `confirmBy` is non-null and `<= now`, `phone` is null, `emailConfirmedAt` is null, and `reminderSentAt` is non-null. A non-null `confirmBy` alone is never enough.
  - *Added 2026-11-18:* the reminder condition, so broken email deletes nobody. A reminder is now also due when the date has already passed, and one that would give under 3 days' notice first moves the date a week out (`reminderDate`, through a conditional `moveConfirmBy` on the store) and names the new date.
- **Store port** (shape yours to design; it must allow a locked re-check):
  - Select candidates. The adapter's SQL may pre-filter, but the core applies `isPurgeable` itself.
  - Run a unit of work on one account under its row lock. That unit re-reads the account, re-applies `isPurgeable`, and only then deletes every tree the account owns and the account. It returns the deleted tree ids with each tree's person count, or nothing if spared.
  - List reminder candidates: unconfirmed, no phone, `confirmBy` within 7 days of now, `reminderSentAt` null.
  - Mark reminded.
- **Injected**: `clock: () => Date`, a lease (reuse the `DrainLease` shape from `walDrain.ts`), `mode: 'on' | 'dry-run' | 'off'`, `sendReminder(account)` (resolves when the send is handed off), `onTreesDeleted(treeIds)` (ticket 09 closes live rooms there, after commit), and a log function.
- **Cycle**:
  - No lease means no work. A fail-open lease still runs.
  - `off` does nothing.
  - `dry-run` selects, logs exactly what `on` would delete, deletes nothing and sends no reminders.
  - `on` purges, calls `onTreesDeleted`, then sends reminders, marking each only after its send resolves.
  - One log line per deleted account: `[purge] deleted account <id>: trees <treeId>(<people>), …`, and dry-run equivalents. Ids and counts only, never emails or names.
- **`startPurge({ ...opts, intervalMs })`** chains timeouts and returns a stop function, mirroring `startWalDrain`.

## Stories covered
22, 23, 24, 25, 28, 29, 30, 31, 32, 33, 34, 75. Spec sections "The purge" and "Testing Decisions / Seam 2".

## Pointers
- `server/src/workers/walDrain.ts`, `tests/walDrain.test.ts`, `tests/fakes/memoryWal.ts`, `tests/fakes/fakeLease.ts`: copy this shape.
- notes/server.md (WAL drain section).

## Done when
`server/tests/purge.test.ts` plus `server/tests/fakes/memoryPurgeStore.ts` pin every Seam 2 case, each in its own test. **This is the test that must not be thinned.**
- Purged: unconfirmed, no phone, past its date, together with every tree it owns.
- Spared:
  - a date not yet reached;
  - a confirmed email;
  - a phone;
  - a null `confirmBy` with every other field set as for a purge;
  - trees it is only a member of (the member's tree stays, and only the membership goes).
- Confirming between selection and lock spares the account.
- No lease means no work; a fail-open lease still purges.
- Dry-run deletes nothing, sends nothing, and reports exactly what `on` would.
- Reminders:
  - go once, to accounts within 7 days;
  - not to accounts further out;
  - never to confirmed accounts;
  - a second cycle does not repeat them.
- The core never computes a `confirmBy` (dates are only read), so changing the grace setting moves no existing date. Assert that a cycle leaves every spared account's `confirmBy` unchanged.

Server `npm test` and `npm run build` pass.
