# Quiz links: tickets

The spec is `../quiz-link.md`. Each ticket is one file here. `status: done` in its front matter
closes it, set by the merge that lands its work on `feature/quiz-link`. `blocked_by` lists
tickets that must be done before it starts. Tickets are built one at a time, in number order.

## Where the work happens

- Integration branch `feature/quiz-link`, checked out in the sibling worktree
  `/Users/tinhnguyen/workspace/family-roots-quiz`. Each ticket is built on its own branch
  `quiz/NN-<slug>`, cut from the integration tip in that same worktree, and merged back when done.
- **Never touch** the main checkout `/Users/tinhnguyen/workspace/family-roots` (other sessions
  have uncommitted work there), the dev database on 5433, the API on 4000, the vite on 5173, or any
  `family-roots-prod-*` Docker container (a live deployment). CLAUDE.md explains what the dev
  database holds.
- **Never run a migration against 5433.** The user applies migrations to the real database
  themselves.

## Contracts every ticket keeps to

- **Schema**: `TreeInvite.quiz Boolean @default(false)`. Migration
  `server/prisma/migrations/20261130000000_invite_quiz/` adds that column and nothing else.
- **Create an invite**: `POST /api/trees/:id/invites` body gains optional `quiz: boolean`
  (default false). The 201 body gains `quiz: boolean`.
- **List invites**: each row of `GET /api/trees/:id/invites` gains `quiz: boolean`.
- **Join**: `POST /api/trees/join/:token` 200 body gains `quiz: boolean`: the link's flag, for a
  new member and for a member re-using the link alike.
- **Client API** (`src/family-tree/treeApi.ts`): `createInvite(treeId, role, quiz = false)`;
  `CreatedInvite.quiz: boolean`; `InviteSummary.quiz: boolean` (false when a server sends none);
  `joinTree(token)` resolves a `TreeSummary` plus `quiz: boolean`.
- **App state** (`useFamilyTree`, and `TreeState` where the state lives): `inviteQuiz: boolean`
  (the choice for links being made, default false) with `toggleInviteQuiz()`; `quizPending:
  boolean` (set by `joinAndOpen` from the join reply, cleared by `endQuiz()` and by opening any
  other tree or leaving the editor).
- **Your family**: `homeFamilyOf(graph, personId): Family | null` in `src/family-tree/families.ts`.
  The Editor's way of using it (focus the family, or centre on the person, and optionally open
  their entry) is one function inside the Editor that ticket 05 calls for the quiz's ending.
- **Quiz module**: `src/family-tree/quiz.ts`, pure (no React, no fetch, no clock). Ticket 04
  defines its exported surface and documents it in the module header; ticket 05 builds on that.
- **Harness flags** (`e2e/fixtures/editorHarness.tsx`): existing `family`, `clan`, `viewer`,
  `me=<personId>`, `taken=<personId>`, `mobile`. New: `quiz` sets `quizPending`. The stub must
  satisfy the new `UseFamilyTree` fields from ticket 02 so type checks pass.
- **Interface words** (exact): "Quiz them when they join"; the link list's label "quiz";
  "What's your name?"; "That's me"; "I'm not in the tree yet"; "You're ‹name›"; "That's right";
  "Not me"; "Are these your parents?" / "Is this your mother?" / "Is this your father?" / "Is this
  your parent?"; "Yes"; "Not quite"; "Are these your grandparents' birthdays?"; "Are these your
  children's birthdays?"; "Which of these cousins do you know well?"; "None of them"; "Is this
  ‹name›'s birthday?"; "Yes, that's right"; "Skip"; "Skip to the tree"; "Back"; the 🕊️'s
  accessible name "Has died"; "Want to add a photo of yourself?"; "Everyone in this tree will see
  it." (the photo control keeps its own words: "use photo", "cancel", "choose another", "remove"). "Sign in" and "account", never "log in" or "user".

## Verifying (every ticket, in the worktree)

- Client: `npm test`, `npm run test:types`, `npm run lint`.
- Server (`server/`): `npm test` and `npx tsc -b` (or `npm run build`).
- Browser: Playwright run from the worktree tests the *main checkout's* code unless told
  otherwise. Use an untracked `playwright.local.config.ts` that extends the real config, starts
  `npx vite --port 5274 --strictPort` from the worktree with `reuseExistingServer: false`, and
  points `baseURL` there. Never commit it. Always pass `--reporter=line`. Run
  `--project=chromium --project=mobile`; the `stack` project is never run.
- Server integration (ticket 01): throwaway containers only, e.g.
  `docker run -d --rm --name quiz-pg -p 5544:5432 -e POSTGRES_PASSWORD=quiz --tmpfs /var/lib/postgresql/data postgres:16-alpine`
  and `docker run -d --rm --name quiz-redis -p 6390:6379 redis:7-alpine`, a worktree-only
  `server/.env` (untracked, made from `.env.example`) pointing `DATABASE_URL` and `REDIS_URL` at
  them, `npx prisma migrate deploy`, then `npm run test:access`. Stop both containers afterwards.

## Graph

| # | Ticket | Blocked by |
|---|---|---|
| 01 | Server: the quiz flag on invites | — |
| 02 | Client: making a quiz link and carrying it through a join | 01 |
| 03 | Your family: open the tree on it | — |
| 04 | The quiz module | — |
| 05 | The quiz screen, its ending, and the docs | 02, 03, 04 |
| 06 | A photo of yourself in the quiz | — (added 2026-11-30, after 01–05 were done) |
