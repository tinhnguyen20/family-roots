---
title: "Client session, transport and adapter"
spec: docs/specs/person-photos.md
status: open
blocked_by: [04]
---

## What to build

Spec sections: "The Tree session", "The React adapter over the session", and "Loading photos in
the client" (the bytes fetch only).

- `src/auth/api.ts`: a way to fetch bytes (`apiFetchBlob` or an option), sharing the
  401-refresh-retry. It must not set a `cache` mode that bypasses the HTTP cache.
  A way to POST a Blob with its own content type.
- `treeApi.ts` / `treeTransport.ts`: `uploadPhoto`, `markSelf`. `load` returns `myPersonId`,
  `takenPersonIds`. An `ApiError` carries `code` from a 400 body.
- `TreeSession`: `setPhotoFromPicture` (gate with `mayChangePhoto` → upload → person still there?
  → immediate person update `{ photoUrl }` alone, with an inverse for undo), `removePhoto`
  (immediate, never debounced), `markSelf` (not on the undo stack; 409 → `'taken'`), and the
  member's person cleared when that person is removed, locally or remotely. Undo of a photo
  change replays `{ photoUrl }` alone.
- `useFamilyTree.ts` (the React adapter) exposes the three commands and `myPersonId` / `takenPersonIds`.
- The editor harness's stubbed adapter gains the same three, written to its actions readout
  (for a photo: type, byte size, pixel dimensions). Under `apply` it also applies them. Add the
  harness flags from the README.

## Tests

Spec "Seam 3", every bullet, in `TreeSession.test.ts`, against the in-memory transport (which grows
upload and mark, each able to fail).

## Found while building ticket 02

- The server now refuses a person create or update whose `photoUrl` is not `''` or a photo address
  in this tree. Undoing the removal of a person whose field still holds an old free-text URL
  re-creates them with that value, and would get a 400. So the session sends `''` in place of
  any `photoUrl` that `photoAddressFor` rejects, on create (including undo's re-create) and on
  any update that carries the field. Add a test for it.
- `PUT /me` checks Postgres, so marking a person added moments ago can get a 400 until the WAL
  drain has written them (about 100 ms). Report it as the generic failure; there is no need to retry.

## Found while building ticket 04

- `src/family-tree/photoCheck.ts` words every failure through `photoFailureSentence(err, attempt)`.
  For that to work, `ApiError` must carry `code` (from a 400 body) *and* `retryAfterSeconds` (from
  a 429 or 503 body). Read both from the JSON body, never from headers.
- `permissions.ts` has `mayChangePhoto(role, personId, myPersonId)`, and `photoAddress.ts` has
  `photoAddressFor(value, treeId)`. Use these and nothing else to decide.
