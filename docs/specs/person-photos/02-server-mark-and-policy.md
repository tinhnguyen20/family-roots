---
title: "Server: the mark, person-write policy, photo field rule"
spec: docs/specs/person-photos.md
status: open
blocked_by: [01]
---

## What to build

Spec sections: "Permissions" (the server side), "The mark", "API contracts" (create/update a person,
who may update, open a tree, mark yourself, access list, clear a member's mark), "Closing the existing hole".

- **Person-write policy**: pure, beside `server/src/lib/memberPolicy.ts`. Its inputs are the caller's
  role, whether the person is the caller's person, and the patch's keys. EDITOR and above may write
  anything. Below that, the caller may write only a patch that is exactly `{ photoUrl }` on their own person.
- **Photo field rule**: a person's `photoUrl` is `''` or an address (README regex) that names
  *this* tree and an existing `Photo` row in it. Anything else is a 400. This applies on create and on update.
  Shape-check it in `validation.ts`; check existence in the route.
- `PATCH /:id/persons/:personId`: the role check drops to VIEWER, and the policy decides (403
  otherwise). Every other person/edge route stays at EDITOR.
- `GET /:id` adds `myPersonId` and `takenPersonIds`.
- `PUT /:id/me`: any member. 400 for a person not in this tree. 409 when taken (catch the unique
  violation, P2002, so that a race also lands on 409). It moves the mark or clears it.
- The members list carries `person: { id, name } | null`. The admin PATCH accepts `{ personId: null }`.
- `POST /` (new tree) marks the creator as the starting person in the same transaction.
- The mark is never an event, and never goes in the Yjs doc.
- Check the WS path: if a socket update can write `photoUrl`, it must apply the same rule, or
  must not take person-field writes from below EDITOR. Look at `server/src/ws/` and say in the
  commit message what you found.

## Tests

- The policy as a table (spec "The two permission answers", the server half), in
  `server/tests/personWritePolicy.test.ts`.
- The photo-field shape rule as a table.
- Route behaviour is pinned in ticket 03's integration script. Leave a short list in the commit
  message of what ticket 03 must cover from here.
