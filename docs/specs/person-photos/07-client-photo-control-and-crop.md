---
title: "Client: photo control, crop, \"This is me\", access panel marks"
spec: docs/specs/person-photos.md
status: done
blocked_by: [05, 06]
---

## What to build

Spec sections: "The photo control in the entry", "\"This is me\" in the entry", "Marks in the
access panel", "Checks before the crop opens", "The crop", and "What the browser sends".

- The photo control in the entry, for `mayChangePhoto`. Empty: a labelled button that opens a
  hidden `<input type=file accept="image/jpeg,image/png">`. With a photo: "choose another" and
  "remove" in place.
- Pre-crop checks through ticket 04's module. Refusals are sentences in place, and nothing is recorded.
- A crop dialog of the app's own, wrapping `react-easy-crop` (add it, pinned). It is modal, keeps
  focus inside, Escape cancels, and focus returns to the control. It has the slider (a native
  range input), arrow keys, +/−, a minimum zoom of "just covered", and a maximum of min(5×, 64
  source px). Orientation is respected. While it is open, Delete/Backspace remove nobody. It
  closes quietly if the person goes. "use photo" is Locked while saving; on failure it stays open
  with the reason.
- Encode: canvas → JPEG, PNG over white, square, ≤ 640 and ≤ the source crop size.
- "This is me" / "This isn't me" / "this is you" in the entry, as the spec says. Nothing is shown
  on a taken person. A 409 is a sentence in place.
- The access panel: each member's person by name, and a clear control (admins).

## Tests

- Unit: the zoom bounds and the output-size rule as pure functions (`*.test.ts`).
- Harness Playwright in `e2e/photos.spec.ts` (shared with ticket 06). The spec's Seam 2 list is
  long, and CLAUDE.md caps browser tests at one or two per feature. So cover the walked flows in a
  few tests that each assert several things: (1) editor: a refused GIF, then a JPEG → crop → drag
  and slider → use photo records one square JPEG ≤ 640, plus the half-colours check; (2) cancel,
  Escape, and Delete during the crop record nothing; (3) a viewer: no control, "This is me" →
  mark recorded, then with `me=` the control is on their own entry only and no other field is
  editable, and `taken=` offers nothing. One phone test in the `mobile` project: the sheet's
  control, the full-sheet crop, pinch, use photo. Everything else goes in unit tests.

## Found while building tickets 05 and 06

- Session: `setPhotoFromPicture(personId, picture): Promise<boolean>`, `removePhoto(personId)`,
  `markSelf(personId | null): Promise<'ok' | 'taken' | 'failed'>`. Why a save failed is in
  `state.error`, already worded by `photoFailureSentence`. A 409 on a mark does not add the person
  to `takenPersonIds`.
- Put the photo control on `EditPanel`'s `.ft-edit-photo` slot, using `PortraitSlot` and `Portrait`
  from `PortraitSlot.tsx`. Assert on `data-portrait="photo|initial"`.
- Harness: `?photo` seeds `/trees/t-harness/photos/seeded`, and `?photo=<value>` seeds any value.
  Under `?apply`, an address set by a command renders once the spec answers its read with
  `page.route`. The readout reads like `setPhoto ann image/jpeg 1358B 320x320`.
