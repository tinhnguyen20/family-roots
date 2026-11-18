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
