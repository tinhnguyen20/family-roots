---
title: "Client: photo loader and portrait slots everywhere"
spec: docs/specs/person-photos.md
status: open
blocked_by: [05]
---

## What to build

Spec sections: "Loading photos in the client" and "Where photos are drawn".

- One loader: it dedupes by address, keeps the result for the editor's life, caps concurrent
  fetches (6), and releases object URLs when the editor closes. It is provided through React
  context from the editor.
- One `PortraitSlot` component: the hatched square and initial until the photo has loaded, and
  kept if it fails. The same size either way. It takes the raw `photoUrl` and the tree id, runs it
  through `photoAddressFor`, and never puts any other string in `src`. Decorative (`alt=""`)
  except in the entry, where the alt text is the name.
- Use it in the person entry (44px, sidebar and phone sheet; replaces the `<img src={sel.photoUrl}>`
  hole), `PersonNode` (30px, display only; the node stays presentational: it is handed a resolved
  image URL or nothing, and does not fetch), the phone sheet header, search results, and the list
  of everyone.
- Styling follows DESIGN.md's portrait slot. Photos use `object-fit: cover`.

## Tests

Harness Playwright, one spec `e2e/photos.spec.ts` (chromium project). Answer photo reads with
`page.route` and a few bytes of JPEG. Cover: a person with a photo shows it in the entry and on
the box; one without shows the initial; a full URL in the field shows the initial and causes no
request to that URL. Keep it to two or three tests (CLAUDE.md: keep the browser suite small).
