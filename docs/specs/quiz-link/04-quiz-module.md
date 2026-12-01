---
title: "The quiz module"
spec: docs/specs/quiz-link.md
status: done
blocked_by: []
---

## What to build

Spec sections: "The quiz module (new, client, pure)" in full, "Who is asked what", and the user
stories for pages 1–3 and the birthdays (22–68). This is the spec's main seam.

`src/family-tree/quiz.ts`: plain functions over a `FamilyGraph`, no React, no fetch, no clock
(today is passed in). It decides:

- which step comes next from the answers so far, and the quiz's end (the person to frame or none,
  and whether to open their entry);
- what each step offers, drawn once for the step and re-checked against a newer graph only to drop
  people who are gone (and to end the quiz if the member's own person is gone);
- the wording: the parents question by count and recorded sex, the "child of A and B" line, and
  the group headings ("Lan's parents", "Hoa's children");
- page 3a or 3b, and the first cousins (FamilyGraph's kinship: degree 1, removed 0, half-cousins
  in), grouped under the aunt or uncle by blood, in canvas order;
- a date row's blanks (MM/DD/YYYY, from the stored string; legacy text shown as written), each
  blank change run through `editDate` in `personDates.ts` with the row's draft as the person, and
  the 🕊️ on and off;
- a confirmed page's writes: per person, only the birth or death fields changed from the drawn
  values.

Reuse rather than re-derive: `FamilyGraph` (`parentsOf`, `childrenOf`, `relationshipBetween`),
`personDates` (`readDate`, `editDate`, `listYears`), `familyOfChild`/`familiesOf` where they help,
and `src/family-tree/sex.ts` for wording by sex. Page 1's search itself stays in `personChoices` /
`personSearch`; this module only says who may be offered and how each is introduced.

Document the exported surface in the module header (the README says ticket 05 builds on it).

## Tests

`src/family-tree/quiz.test.ts`, in the style of `familyGraph.test.ts`, `families.test.ts` and
`deleteTreeFlow.test.ts`, over the one fixture family and the cases the spec's "Testing
Decisions" lists for the quiz module. Test through the exported functions only: answers in,
steps, writes and endings out.
