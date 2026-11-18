# Photos for the people in a tree: tickets

The spec is `../person-photos.md`. Each ticket is one file here. `status: done` in its front matter
closes it, set by the merge that lands its work on `feature/photo-storage`. `blocked_by` lists
tickets that must be done before it starts. Tickets are built one at a time, in number order.

## Contracts every ticket keeps to

These are fixed so that server and client tickets agree without reading each other's code.

- **Photo address**: `/trees/<treeId>/photos/<photoId>`, relative to the API root (the same
  shape `apiFetch` paths take). Ids are `[A-Za-z0-9_-]{1,64}`. Both sides accept exactly
  `^/trees/([A-Za-z0-9_-]{1,64})/photos/([A-Za-z0-9_-]{1,64})$` and nothing else.
- **Upload**: `POST /api/trees/:id/photos`, body = raw bytes, `Content-Type: image/jpeg|image/png`.
  `201 { address }`. Errors use the existing `{ error }` body. An intake refusal is
  `400 { error, code }`. 429 and 503 send a `Retry-After` header (seconds) and
  `{ error, retryAfterSeconds }`. Other statuses are as the spec's API contracts list them.
- **Refusal codes** (the same spelling on both sides): `not-jpeg-or-png`, `type-mismatch`,
  `too-many-bytes`, `too-many-pixels`, `too-small`, `unreadable`.
- **Read**: `GET /api/trees/:id/photos/:photoId`, with the headers in the spec (exactly
  `Cache-Control: private, max-age=31536000, immutable`; no `Vary: Authorization`; 404 is `no-store`).
- **Open a tree**: `GET /api/trees/:id` gains `myPersonId: string | null` and
  `takenPersonIds: string[]` (people marked by *other* members).
- **Mark yourself**: `PUT /api/trees/:id/me`, body `{ personId: string | null }`, `200 { personId }`.
  409 when the person is taken: `{ error: 'someone else has just said this is them' }`.
- **Access list**: each row of `GET /api/trees/:id/members` gains `person: { id, name } | null`.
  `PATCH /api/trees/:id/members/:userId` also accepts `{ personId: null }` (clear only; any
  other personId is a 400).
- **Capacity knobs** in `server/src/env.ts`, in its existing style, documented in `server/.env.example`:
  `PHOTO_UPLOAD_MAX_BYTES` (2097152), `PHOTO_MAX_PIXELS` (4000000), `PHOTO_STORED_SIDE` (320),
  `PHOTO_STORED_MAX_BYTES` (65536), `PHOTO_UPLOADS_PER_WINDOW` (30), `PHOTO_UPLOAD_WINDOW_MS`
  (900000), `PHOTOS_PER_TREE` (5000), `PHOTO_INTAKE_SLOTS` (2).
- **Client permissions**: two new permissions, `markSelf` and `editOwnPhoto`, on the VIEWER rung,
  and `mayChangePhoto(role, personId, myPersonId): boolean` in `src/family-tree/permissions.ts`.
- **Transport seam** (`TreeTransport` in `TreeSession.ts`): `load()` also returns `myPersonId` and
  `takenPersonIds`. New: `uploadPhoto(picture: Blob): Promise<string>` (resolves the address) and
  `markSelf(personId: string | null): Promise<string | null>`. Failures reject with the
  existing `ApiError` (status, message, and for 400 the `code`).
- **Session / React adapter commands**: `setPhotoFromPicture(personId, picture: Blob): Promise<boolean>`,
  `removePhoto(personId): void`, `markSelf(personId | null): Promise<'ok' | 'taken' | 'failed'>`.
  State exposes `myPersonId` and `takenPersonIds`.
- **Harness flags** (`e2e/fixtures/editorHarness.tsx`): `photo` seeds the first person with an
  address, `photoFail` makes set-photo fail, `me=<personId>` seeds the member's person,
  `taken=<personId>` seeds a person marked by someone else. The existing `apply` flag also
  applies the new commands.
- **Integration script**: `server/tests/photos.integration.ts`, ports 4015 and 4016, npm script
  `test:photos`. Ticket 03 creates it. It follows `access.integration.ts`, cleaning up before it asserts.
- **Interface words**: "photo" (never "avatar"), "use photo", "cancel", "This is me",
  "This isn't me", "account" (never "user").

## Graph

| # | Ticket | Blocked by |
|---|---|---|
| 01 | Server foundation: schema, photo store, photo intake | — |
| 02 | Server: the mark, person-write policy, photo field rule | 01 |
| 03 | Server: upload and read routes, limits, integration script | 01, 02 |
| 04 | Client pure modules: permissions, file check, address | — |
| 05 | Client session, transport and adapter | 04 |
| 06 | Client: photo loader and portrait slots everywhere | 05 |
| 07 | Client: photo control, crop, "This is me", access panel marks | 05, 06 |
| 08 | Docs, image build check, browser baseline | 03, 07 |
