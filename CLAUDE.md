# Working in this repo

## Tests that talk to the local stack

The dev stack on this machine (`postgres` on 5433, API on 4000, vite on 5173) holds **real
family-tree data the user cares about**. Playwright specs run against it by default, and the
editor is a live collaborative surface: a spec that mutates a tree shows up instantly in any
browser window the user has open, and a deletion is a real deletion.

So, for any spec that reaches the server:

- **Create your own tree and delete it again.** Never open an existing one. Do not reach for
  `.ft-choice--secondary` (the dashboard tree rows) — that opens whatever tree happens to be
  first, which is the user's.
- **Never delete a person, edge or tree you did not create in that same spec.**
- Prefer API setup (`POST /api/auth/dev-login` for a token, then `POST /api/trees`) over
  clicking through the UI: it is faster, and it makes the tree you own explicit.
- Clean up before the assertions, not after, so a failing run still tidies up.
- Add the spec to the `stack` project in `playwright.config.ts`. CI runs `chromium` and `mobile`
  with no API behind them, so a server-reaching spec left in those fails there.

This is not hypothetical. A repro loop that opened the first dashboard tree and pressed delete
on each run destroyed 21 people and 29 relationships in the user's `Nguyen Family Tree`, and
they watched it happen live in another window while working.

Most UI behaviour does not need the server at all: `e2e/fixtures/editorHarness.tsx` mounts the
real `<Editor>` over a stubbed session (`?family` seeds a family, `?refuse` makes the app
decline removals). Reach for the harness first; it is also a couple of seconds per run instead
of tens.

Keep the browser suite small: one or two tests per feature, for the flow a person actually walks
through and for anything that could lose data. Edge cases, ordering, wording and pixel checks go in
the unit tests beside the code (`src/**/*.test.ts`). The suite was cut from 374 browser tests to 40
on 2026-11-06 because CI time grew with the count.

## Recovering deleted tree data

A deleted person or relationship can be restored for 30 days (`HISTORY_RETENTION_DAYS`).
`emitTreeEvent` writes every mutation to the `EventLog` WAL first. When the drain
(`server/src/workers/walDrain.ts`, through the `prismaWalStore` adapter) applies a
`PERSON_DELETE` or `EDGE_DELETE`, it reads what the delete removes in the same transaction and
keeps it on that event's `snapshot` column: `{ person, edges }` for a person (the person row and
every edge at either end, which the foreign keys cascade away), `{ edges: [edge] }` for one
relationship. Restore from the snapshot with the original ids, or the parent/union edges will
dangle. Rows are stored as Postgres had them, so `kind` is `UNION`/`PARENT` and the edge ends are
`fromId`/`toId`.

After 30 days it is gone. The retention worker (`server/src/workers/retention.ts`) deletes
`PROCESSED` events older than that, the snapshots on them included. It never deletes `PENDING` or
`FAILED` rows. Deletes drained before the snapshot column existed (2026-11-20) have no snapshot;
for those, the old recipe still works while their events last: `PERSON_CREATE.payload.person`
merged with the `PERSON_UPDATE.payload.patch` rows in `createdAt` order, edges from `EDGE_CREATE`.
Retention runs `on` unless `RETENTION_MODE` says otherwise. The dev `server/.env` and the prod
compose file set `dry-run`, which only logs what it would delete.

One catch: `loadRoom` in `server/src/ws/yjsRooms.ts` hydrates a room from the persisted `YjsDoc`
blob in preference to Postgres. Rows written straight into Postgres stay invisible until that
blob is dropped and the room reloaded.

Photos come back with the person while their snapshot lasts. A person's `photoUrl` is a photo
address (`/trees/<treeId>/photos/<photoId>`). Retention deletes a `Photo` only when it is older
than 30 days, no person in its tree shows it, and no remaining event names it, so the photo a
snapshot points at is kept exactly as long as the snapshot. A mark ("This is me",
`TreeMember.personId`) is membership data, not tree content: it is not in the event log, it was
cleared when the person was removed, and recovery does not bring it back. The member marks again.

A deleted tree cannot be restored from the WAL at all: its events cascade with it. Only a
database backup brings one back.
