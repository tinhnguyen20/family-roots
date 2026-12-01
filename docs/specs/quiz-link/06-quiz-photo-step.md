---
title: "A photo of yourself in the quiz"
spec: docs/specs/quiz-link.md
status: open
blocked_by: []
---

## What to build

Spec sections: user stories 87–98 ("A photo of yourself"), the **photo step** bullets in "The quiz
module" and "The quiz screen (client component)", "Who is asked what", and the amended wording in
story 6. Tickets 01–05 and the review fixes are merged; read the header of `src/family-tree/quiz.ts`
and `docs/specs/quiz-link/05-quiz-screen.md` first.

No server change: any member who has marked a person may already set that person's photo.

- **Module (`quiz.ts`)**: `QuizSetting` gains `treeId`. A new `photo` step follows the mark
  (`me`, which covers "That's me" and "That's right") and comes before page 2, or before the end
  for a viewer. The page counter is unchanged. It is left out when the member's person already has
  a photo that is this tree's (`photoAddressFor(person.photoUrl, treeId)` in `photoAddress.ts`) or
  when `mayChangePhoto(role, personId, marks.mine)` in `permissions.ts` says no. `skip` and `yes`
  (labelled "Next") both go on; `back` returns to the name step; Back from page 2 after a photo
  exists lands on the name step. Document the new step in the module header.
- **Screen (`QuizScreen.tsx`)**: draw the step with the entry's `PhotoControl` as it is (portrait
  slot, device picker, check, crop, refusal sentences), wired to the session's
  `setPhotoFromPicture` / `removePhoto` the way the Editor wires it for the entry
  (`mayChange`, `onSetPhoto`, `failure`, `onCropChange`). Question "Want to add a photo of
  yourself?" and the line "Everyone in this tree will see it." "Skip" before a photo is saved,
  "Next" after. Saved at once on "use photo", not held as a draft. The crop is a modal `<dialog>`
  opened over the quiz's modal sheet: check that stacking, focus return, and that Escape closes
  only the crop (the quiz ignores Escape on purpose) on a wide window and on `?mobile`.
- **Wording of the line under the quiz toggle** (`quizInvite.ts` and its test): for a role that
  may edit people, "They'll be asked who they are, for a photo, and to check some birthdays."; for
  one that may not, "They'll be asked who they are, and for a photo." Update the matching sentence
  in DESIGN.md.
- **Harness (`e2e/fixtures/editorHarness.tsx`)**: reuse the existing `photo` / `photoFail`
  behaviour for the stubbed `setPhotoFromPicture`; make sure the quiz walk's member can set a photo.
- **Docs**: `DESIGN.md` (the Quiz component: the photo step, in the file's voice) and
  `PRODUCT.md` (the quiz now offers a photo; who sees it).

## Tests

- `quiz.test.ts`, through the exported functions only, for the cases in the spec's "Testing
  Decisions" (the photo step bullet): after `me`, after "That's right", left out for a tree's own
  photo, shown for another tree's address or a full URL, viewer path name → photo → end, `skip`
  and `yes`, Back, Back from page 2, counter unchanged. Existing quiz tests that assert the exact
  sequence of steps will need the photo step added; update them honestly, do not loosen them.
- `quizInvite.test.ts` for the two new sentences.
- Browser: extend the existing walk in `e2e/quiz.spec.ts` by one step (choose a picture with the
  existing `e2e/fixtures/pictures.ts` helpers, "use photo", then on); no new browser test. Assert
  the member's box on the canvas shows the new photo at the end.
- Full verify list in the README.
