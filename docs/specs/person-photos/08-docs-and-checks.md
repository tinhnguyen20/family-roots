---
title: "Docs, image build check, browser baseline"
spec: docs/specs/person-photos.md
status: open
blocked_by: [03, 07]
---

## What to build

Spec sections: "Documents to bring up to date as part of this work" and "Running them".

- PRODUCT.md, DESIGN.md (Person Box, Person Entry, a new Crop entry), and the CLAUDE.md recovery
  section (photo addresses still resolve after recovery; marks are not in the event log).
- Build `server/Dockerfile` and decode one JPEG inside the image (`docker build` then
  `docker run --rm ... node -e "require('sharp')..."`). Fix the Dockerfile only if it fails.
- Run the full unit suites on both sides, the type checks, lint, and the chromium + mobile
  Playwright projects. Compare against the baseline taken before ticket 01 (the merge
  commit message records it) and report any new failure.

## Found while building ticket 07

- Not covered by a browser test: the 409 "someone else has just said this is them" sentence (the
  harness cannot make a 409 on a person it still offers), and the crop closing when its person is
  removed (it closes because the entry unmounts). Story 3, the iPhone picker handing over a JPEG
  rather than HEIC, needs checking on a device. Record all three under the spec's "Not checked".
- The full chromium + mobile run after ticket 07 merged: 55 passed, 2 skipped, 0 failed.
