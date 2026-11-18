---
title: "Server: upload and read routes, limits, integration script"
spec: docs/specs/person-photos.md
status: open
blocked_by: [01, 02]
---

## What to build

Spec sections: "API contracts" (upload, read), "Limits", "Photos and the API's origin", and
"Seam 4".

- `POST /:id/photos`, in the spec's order of work. Authenticate, then check the role (EDITOR+, or
  below that with a `personId` on the membership, else 403), then count the rate limit in Postgres
  (photos by `uploaderId` in the window), then the tree ceiling, then read the body with
  `express.raw({ type: ['image/jpeg','image/png'], limit })` placed *after* those checks. A 415
  for another declared type. Then the intake slot (a per-instance semaphore with a short wait,
  503 + Retry-After after that), then intake → store → record.
- `GET /:id/photos/:photoId`: one query (membership + photo by id and tree + bytes). The headers
  are as in the README. 404 is `no-store`.
- Tree delete calls `photoStore.removeTree` after the commit.
- CORS: `maxAge: 7200` on the existing `cors()` setup.
- **Integration script** `server/tests/photos.integration.ts` + `npm run test:photos`, ports
  4015/4016. Cover every bullet under "Seam 4", plus whatever ticket 02's commit message listed.
  It makes its own accounts and trees and cleans them up before asserting. It never touches
  another tree. Run it against the local dev Postgres (that is what the other integration scripts do).

## Notes

- `server/tests/access.integration.ts` and `tree-delete.integration.ts` are the prior art (spawning
  instances, signing tokens, cleanup).
- The rate-limit test: 30 uploads split across the two ports, and the 31st refused with a 429.
