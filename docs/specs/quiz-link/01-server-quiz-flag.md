---
title: "Server: the quiz flag on invites"
spec: docs/specs/quiz-link.md
status: done
blocked_by: []
---

## What to build

Spec sections: "Schema", "API". README: "Contracts".

- `server/prisma/schema.prisma`: `TreeInvite.quiz Boolean @default(false)`, with a doc comment.
  Migration `20261130000000_invite_quiz` (hand-written SQL in the style of the existing ones; one
  `ALTER TABLE … ADD COLUMN`). Run `npx prisma generate` in the worktree's `server/`.
- `server/src/lib/validation.ts`: `createInviteSchema` gains `quiz: z.boolean().default(false)`.
- `server/src/routes/trees.ts`:
  - create stores the flag and returns it;
  - `serializeInvite` returns it;
  - join returns it. Today `join()` returns only a membership (the existing-member path returns
    early), so it must also hand back the invite's flag on both paths, including the P2002 retry.
- Nothing else changes: who may create, the role ceiling, expiry, join limit, revocation and the
  person-write policy stay as they are.

## Tests

- Extend `server/tests/access.integration.ts` (prior art: its steps 1 and 2). One new numbered
  step, added to the header list: a quiz link is created and listed with `quiz: true`; a plain link
  lists `false`; joining by the quiz link answers `quiz: true`, and so does the same member joining
  again; a plain link's join answers `false`; a revoked quiz link is refused like any other.
- Run it only against the throwaway containers in the README. Never against 5433.
- Server unit tests and the type check still pass.
