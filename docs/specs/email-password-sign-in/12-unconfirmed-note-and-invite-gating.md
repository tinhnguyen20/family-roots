---
title: "Unconfirmed note and invite gating (client)"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: ["01", "05"]
---

## What to build

Everything here keys off `user.confirmBy !== null`, the only test for "unconfirmed". Don't combine other fields.

- **Dashboard note** (`src/family-tree/Dashboard.tsx`) while `confirmBy` is set:
  - The date in words (ticket 05's `confirmBy.ts`).
  - That trees cannot be shared until you confirm, and that they will be deleted with the account on that date.
  - "send it again" posts `/me/email/resend`; show that it went, and a 429 as "you can ask again in a minute".
  - "wrong address? change it" opens an inline field that posts `PATCH /me/email` and adopts the returned user. Show 409 as the README copy.
  - Colour and weight per DESIGN.md: it warns of a deletion but is not a failure, so think about the Red Pen Rule.
  - The note disappears as soon as the user reloads as confirmed (ticket 11's confirm page reloads it), with no sign-out.
- **Invite gating**:
  - `useFamilyTree.ts`: `startCreate` and `cycleRole` must not call `createInvite` while unconfirmed (today `startCreate` awaits it, and a 403 would be an unhandled rejection).
  - Expose a flag on `ft` (e.g. `ft.mustConfirmEmail`) so components that don't use `useAuth` can see it.
  - `CreateTree.tsx` and every share or invite control show the confirm prompt (with "send it again") in place of the link while the flag is set. That includes the Editor's Share flow through `ft`.
  - Once the user is confirmed, invite links work at once.
  - Add the new `ft` field to the stub in `e2e/fixtures/editorHarness.tsx`.
- **Client API**: `resendConfirmation()` and `correctEmail(email)` in `src/auth/authApi.ts`.

## Stories covered
16, 17, 18, 21, 27 (client side). Spec sections "The web app" (unconfirmed note, new-tree screen and share controls) and "Invites".

## Pointers
- notes/client.md (dashboard, invites, Editor share, harness), ticket 05's `confirmBy.ts`, DESIGN.md.

## Done when
- Unit tests beside the code for the note's sentence built from ticket 05's wording.
- Root `npm test`, `npm run test:types` and `npm run lint` pass.
- The existing `e2e/mobile-share.spec.ts` and `share-access.spec.ts` still pass through your local Playwright config.
