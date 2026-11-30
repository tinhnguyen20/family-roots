---
title: "Your family: open the tree on it"
spec: docs/specs/quiz-link.md
status: open
blocked_by: []
---

## What to build

Spec sections: "Your family (new, client, pure)", user stories 72–79.

- `homeFamilyOf(graph, personId)` in `src/family-tree/families.ts`: the leftmost family on the
  canvas in which the person is a parent; else the family in which they are a child
  (`familyOfChild`); else null. "Leftmost" by where the family stands (`familyBox`), so it does not
  depend on recording order.
- `src/family-tree/Editor.tsx`: once per tree open, when the first snapshot has arrived and the
  member has a mark (`state.marks.mine`) on a person in the graph, focus that family the way the
  family arrows and "up" do (`focusOn`): lit, framed, switches applied, the place set when it is a
  bottom family, announced as "Your family. …". With no family, centre on the person
  (`centerOnPerson`). Not again while the tree stays open: not on a reconnect, a later snapshot, or
  a moved mark. Skipped while `quizPending` is true (ticket 05's ending does it then).
- Make that one function inside the Editor, taking a person id and whether to also open their
  entry, so ticket 05's ending calls the same thing.

## Tests

- Unit tests beside the families tests (`families.test.ts`, prior art there): a parent's family
  first; the leftmost of two; a child's family when they have no children; null for someone with
  neither.
- One browser test on the harness, `?clan&me=<id>`: the canvas opens with that member's family
  lit and framed. Put it in the existing family-browser spec if it fits there, else a new small
  spec in the default projects.
- This changes how every harness page with `me=` opens. Run the full chromium and mobile projects
  and fix any spec whose assumption about the opening view this breaks, without weakening what it
  checks.
