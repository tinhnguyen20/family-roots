---
title: "Client: making a quiz link and carrying it through a join"
spec: docs/specs/quiz-link.md
status: done
blocked_by: [01]
---

## What to build

Spec sections: "Making the link (client)", "Who is asked what", user stories 1–10. README:
"Contracts" (client API, app state, interface words).

- `src/family-tree/treeApi.ts`: the README's client API.
- `src/family-tree/useFamilyTree.ts`: `inviteQuiz` and `toggleInviteQuiz()`. A toggle mints a new
  link through the same path a role change does (`ensureInvite`), which already revokes a link that
  was never copied. Opening the share dialog or screen for another tree resets the choice to off,
  as the role resets. `quizPending` is set by `joinAndOpen` from the join reply and cleared by
  `endQuiz()`, `openTree`, `startCreate` and leaving the editor.
- The line under the choice, worded for the role the link grants, from a small pure function
  that asks the permissions module (`editPerson`), never compares role names: "They'll be asked who
  they are, and to check some birthdays." / "They'll be asked who they are."
- `ShareDialog.tsx` and `CreateTree.tsx`: the "Quiz them when they join" choice beside the role
  pill, with that line. Drawn in the app's existing control vocabulary (see DESIGN.md); a
  toggle with `aria-pressed`, reachable by keyboard, 44px tall on a phone.
- `AccessPanel.tsx`: a quiz link shows "quiz" beside its role and join count.
- `e2e/fixtures/editorHarness.tsx`: the stub gains the new fields so it still type-checks.

## Tests

- Unit tests for the wording function, one row per role, beside it.
- `e2e/share-dialog.spec.ts`: one assertion added to an existing test that the choice is there
  and that pressing it changes the link. No new browser test.
- Full verify list in the README, including the chromium and mobile projects.

## Found while building ticket 01

- `createInvite` and `joinTree` in `treeApi.ts` build new objects from the reply, so both drop
  `quiz` until it is added. `listInvites` spreads the row, so `quiz` arrives at runtime but is not
  in the type: use `quiz: i.quiz ?? false`, as `listMembers` does for `person ?? null`.
- The server's schema is strict: send `quiz` as a real boolean (`"true"` is a 400).
- `e2e/share-access.spec.ts` stubs the invite POST and GET without `quiz` and ignores the POST
  body. Any browser check that a link is a quiz link needs that stub to echo it.
- The join reply carries the flag of the link being used now, not how the member first joined.
