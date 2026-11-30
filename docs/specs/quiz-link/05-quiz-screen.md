---
title: "The quiz screen, its ending, and the docs"
spec: docs/specs/quiz-link.md
status: open
blocked_by: [02, 03, 04]
---

## What to build

Spec sections: "The quiz screen (client component)", "Design system", the endings in "The quiz
module", user stories 11–21, 69–71 and 80–86. Read ticket 04's module header first.

- A quiz component rendered by `Editor.tsx` over the canvas once the first snapshot has arrived
  and `quizPending` is true: a full-screen sheet on a phone, a centred card on a wide screen, one
  step at a time, "n of 3", Skip, "Skip to the tree", Back. It holds only answers and drafts and
  asks the quiz module for everything it shows.
- Page 1 reuses `PersonPicker` and `PersonResultRow`. The picker gains a way for a caller to word
  its own placeholder and to drop the "a new person" meaning; existing callers are unchanged.
  "That's me" marks through the session's `markSelf` (`'taken'` → the sentence in `photoCheck`'s
  `MARK_TAKEN`, and the person leaves the answers).
- A date row component for pages 2 and 3: portrait slot, name, MM / DD / YYYY number blanks
  (`inputmode="numeric"`), the 🕊️ as a toggle button named "Has died" (written U+1F54A U+FE0F, as
  the Calendar writes it), the death line when pressed, and the refusal sentence under the row.
- A confirmed page sends its writes through the session the way the entry's date edits do, so they
  are on the undo stack and in the event log. Skip sends nothing.
- The ending calls ticket 03's function: with a mark, focus the member's family and open their
  entry; without, leave the canvas as it opens today. Then `endQuiz()`.
- Harness: the `quiz` flag. Extend a fixture (or add one) so one member has two parents, at least
  one grandparent and children, for the walk below.
- `DESIGN.md`: extend the Two Marks Exception and the matching "Don't" line to the quiz's 🕊️, and
  describe the quiz sheet/card and the date row in the components section, in the file's existing
  voice. `PRODUCT.md`: the quiz link and opening on your family.

## Tests

- One new browser spec, `e2e/quiz.spec.ts`, on the harness, default projects: walk page 1
  (search, "That's me"), page 2 ("Yes", change a grandparent's birthday, press the 🕊️ and enter a
  date of death, "Yes, that's right"), page 3a ("Yes, that's right"); then check the canvas is
  framed on the member's family with their entry open saying this is you and showing the new dates.
  Nothing else in the browser: wording, ordering, the viewer and cousin paths are ticket 04's unit
  tests.
- Any small pure helper the component needs (for instance turning typed blanks into a change) gets
  unit tests beside it.
- Full verify list in the README.

## Found while building ticket 02

- `state.quizPending` is set by `joinAndOpen` the moment the join resolves, before the snapshot
  loads: render the quiz only once `!state.loading`. Nothing clears it when the tree is gone
  (`state.treeGone`), so do not render the quiz then either.
- It is cleared by `ft.endQuiz()`, `openTree`, `startCreate`, `openSharing`, `go(route)` to any
  route but the editor, a failed join, and `reset()`.
- The harness stub has `quizPending: false` and `endQuiz` as a no-op. Add the `quiz` flag as
  `useState(PARAMS.has('quiz'))` with `endQuiz` setting it false.
- `e2e/fixtures/editorHarness.tsx` is in no tsconfig, so the type check does not catch a stub
  missing a field. Check it by hand (or a scratch config) when adding to `UseFamilyTree`.

## Found while building ticket 03

- The ending calls `openOnFamily(personId: string, openEntry: boolean)`, which lives inside
  `FlowCanvas` in `Editor.tsx` (the inner component that holds the focus state). Render the quiz
  inside `FlowCanvas`, or hand it this function from there.
- `state.loading` now means "the first snapshot is not in yet" (session idle or loading), so
  `!state.loading` is the point to show the quiz.
- The automatic opening on your family is decided once per tree, when `loading` first goes false.
  If `quizPending` is true then, it is skipped for good; `endQuiz()` triggers nothing, so the
  ending must call `openOnFamily(mine, true)` itself.
- In the harness `loading` is false from mount, so the `quiz` flag must be in the initial state.
- On a phone, with `openEntry`, the canvas follows the person above their entry rather than the
  whole family (the app's existing phone rule).
- `e2e/family-browser.spec.ts`'s new test finds the announcement with `getByRole('status')`. If
  the quiz adds another status region to the harness page, narrow that lookup.

## Found while building ticket 04

The quiz module's surface is documented in the header of `src/family-tree/quiz.ts`; read it
first. How the screen uses it:

- Build the setting each render from the editor's graph, `state.marks`,
  `state.role ?? DEFAULT_ROLE` and `localDay(new Date())`. Call `settle(quiz, setting)` each
  render and keep the result only if it differs.
- "That's me": call the session's `markSelf` first, then answer `me` on success or `taken` on a
  409. "That's right" is `me` with `yours.id`.
- Each blank keeps its typed text while focused and calls `typeInBlank` on every change;
  otherwise it shows the row's blank value, so a refused blank goes back.
- Send `writes` from an answer through the same session path the entry's date edits use, so they
  land on the undo stack.
- On `end`: with a person, `openOnFamily(personId, openEntry)`; then `endQuiz()`.
- Going on from the cousins page is the `yes` answer; label that button "Next". On a single
  cousin's step, "Skip to the tree" is how the rest are skipped.

**Decision (2026-11-30, reversible by the owner):** a member who presses "Not me" on "You're
‹name›" and then ends the quiz without choosing anyone ("I'm not in the tree yet", or Skip) has
said their mark is wrong, so it is cleared. Add this to the module, not the screen: the `end` step
gains an `unmark` flag, true only on that path, with unit tests beside the module's; the screen
then calls `markSelf(null)` before ending. Everywhere else the quiz still only ever makes a mark.
