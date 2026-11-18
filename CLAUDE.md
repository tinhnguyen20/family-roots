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

Deletes are recoverable. `emitTreeEvent` writes every mutation to the `EventLog` WAL first, and
the drain (`server/src/workers/walDrain.ts`, plus the `prismaWalStore` adapter it applies through)
only marks rows `PROCESSED` — it never deletes them. A person's state at
deletion is `PERSON_CREATE.payload.person` merged with their `PERSON_UPDATE.payload.patch`
rows in `createdAt` order; edges come back from `EDGE_CREATE`. Restore with the original ids or
the parent/union edges will dangle.

One catch: `loadRoom` in `server/src/ws/yjsRooms.ts` hydrates a room from the persisted `YjsDoc`
blob in preference to Postgres. Rows written straight into Postgres stay invisible until that
blob is dropped and the room reloaded.

Photos come back with the person. A person's `photoUrl` is a photo address
(`/trees/<treeId>/photos/<photoId>`), and the `Photo` row it names is deleted only with its
tree, never with the person, so the restored address still resolves. A mark ("This is me",
`TreeMember.personId`) is membership data, not tree content: it is not in the event log, it was
cleared when the person was removed, and recovery does not bring it back. The member marks again.
