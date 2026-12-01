# Product

<!-- impeccable:product-schema 1 -->

Confirmed with the owner on 2026-10-06 unless a line says it was read from the
build. "Read from the build" means the code does this today; it has not been
confirmed as a commitment.

## Platform

web

## Users

Any family. This is a product for the general public, not a private tool for one
household: anyone can sign up, start a tree, and bring their relatives into it.

Two kinds of people use a tree:

- **The person who starts it.** They name the tree, add the first people, and
  send one invite link to the family.
- **The relatives they invite.** They arrive by that link, holding whatever role
  it grants, to look, fill in what they know, or correct what is wrong.

Relatives mostly open it on a phone. The phone layout matters as much as the
desktop canvas.

## Product Purpose

A family builds one shared tree together instead of each person keeping their
own version of it.

What success means has not been defined. See Open decisions.

## Positioning

Three things, all intended, that set it apart from Ancestry, MyHeritage and
FamilySearch:

- **Built together, live.** Several relatives edit the same canvas at once and
  see each other's changes as they happen. One invite link with a role brings
  the family in.
- **Private to the family.** A tree is seen only by the people invited to it.
  Nothing is public, searchable, or matched against anyone else's tree.
- **Lineage only.** It records who descends from whom and the marriages lineage
  runs through, and deliberately nothing else: no records research, no DNA, no
  hints, no matching.

## Operating Context

The path through the product, read from the build:

1. **Sign in** with a phone number and a one-time code sent by text, or with an
   email address and a password: whichever the owner has switched on. Someone
   new by email creates the account on the same screen, is signed in at once,
   and is sent a link to confirm the address. "Forgot password?" emails a link
   that sets a new one.
2. **Dashboard:** the trees this person belongs to, each with their role on it.
   From here they open a tree, open its sharing (as anyone who may invite),
   start a new one, change the name collaborators see them by, leave a tree
   (anyone but its owner), or (as an admin) delete a tree. Leaving and deleting
   happen here and nowhere else; the owner asked for that on 2026-11-18. Their
   account shows the phone
   number and email they sign in with; they can add the one they lack, or
   change their password. Until an email is confirmed, a note says by what day
   and what happens if it never is.
3. **New tree:** name it, pick the role the invite link grants, choose whether
   it is a quiz link (below), copy the link. An account whose email is not
   confirmed yet is asked to confirm it instead of being given a link.
4. **Editor:** a canvas of people joined by lines.
   - Add a person, or add a parent, child, partner or sibling around someone.
   - Edit a person: photo, name, nicknames, date of birth, date of death, sex,
     notes. Each date is a month and a day picked from lists and a year typed
     in, any of which may be left empty, so a year alone or a birthday without
     its year can be recorded. A photo is a JPEG or PNG from the device,
     cropped to a square before it is saved; it then shows in the entry, on
     the person's box and in search, for everyone in the tree.
   - Say which person is you, with "This is me" in their entry. Anyone in a
     tree can, whatever their role, and someone who can only view or comment
     can then set the photo on that one person and change nothing else about
     them. Who marked whom is seen only by the member and the admins, who see
     it in the list of who has access and can clear it. Whoever starts a tree
     is marked as the person it starts with.
   - Record parents, partners and children against people already on the canvas.
   - Search by name or nickname; highlight one person's immediate family, their
     mother's side or their father's side.
   - Drag people to arrange them, auto-layout, show generation guides. Nothing
     in the editor undoes an edit.
   - Step through the families at the bottom of the tree, one couple and their
     children at a time: each is brought whole onto the screen and lit, with a
     note saying whose children its parents are and a way up to that family.
     Two toggles bring the parents' own parents and the children's partners in
     beside the family, without moving anyone in the tree: grandparents who
     stand far off are drawn above their child on this screen only.
   - See who else is in the tree right now.
   - Open on your own family. Once a member has said which person is them,
     every tree they open starts framed on their family, lit the way the
     family arrows light one: the family they head with a partner if they have
     children, else the one they were born into, else centred on them. Once,
     as the tree opens, and never again while they move about it.
   - Share the tree from the top bar (anyone who may invite) without leaving
     it: a dialog shows the invite link and the role it grants, with copy and,
     on a phone, the phone's own share sheet, and the choice to make it a quiz
     link. "Manage tree’s access" goes on to the share screen for who is in
     and which links still work. The owner asked for this on 2026-11-18.
   - Switch from the tree to the **Calendar** in the top bar: the birthdays and
     death anniversaries in the year ahead, a month at a time from today, each
     marked 🎂 or 🕊️. Living shows the birthdays of the people still alive,
     with the age they turn; Everyone adds the birthdays of those who have died
     and the anniversaries of their deaths. The people with no birthday
     recorded come last, folded away. Pressing a name opens that person on the
     tree. The owner asked for this view on 2026-11-07.

On a wide screen the editor is a canvas with a details sidebar. On a phone the
details and the search live in a sheet that rises from the bottom. The Calendar
is reached from the top bar on both, and every role gets it in full.

A relative joining by link who is not signed in is taken through sign-in first
and then straight into the tree.

An invite link can be a **quiz link** ("Quiz them when they join"; plain links
stay the default). It is the same link in every other way. Whoever joins by it,
or opens it again later, is asked up to three short pages over the tree before
using it, every one of which can be skipped:

1. "What's your name?" They find themselves with the tree's own search and
   press "That's me", which marks that person as them. They are then offered a
   photo of themselves for their box ("Want to add a photo of yourself?"),
   unless it already has one, and told that everyone in the tree will see it.
   Every role is offered it, since any member may set the photo on the person
   they marked; skipping it costs nothing.
2. Their parents ("Are these your parents?"), then their grandparents'
   birthdays, each one editable in place as MM/DD/YYYY, with a 🕊️ to add or
   change a date of death.
3. Their children's birthdays, or, with no children recorded, the first cousins
   they say they know well, one birthday at a time.

Dates are saved when a page is confirmed, and then only the ones they
changed, as ordinary edits under their own role. A photo is saved the moment
they press "use photo", after the same check and crop as in their entry, and is
visible to everyone in the tree at once; skipping it saves nothing. The quiz
never adds, removes or reconnects anyone. It ends with the tree framed on their
family and their entry open; someone who is not in the tree yet lands on the
tree as it always opens. A reload drops the quiz rather than resuming it.

## Capabilities and Constraints

### Fixed

- **Two ways to sign in, and the owner chooses.** A phone number and a texted
  code, or an email address and a password. One server setting turns each on
  or off, phone only by default, and the sign-in screen offers only what is on.
  Either way in reaches the same account, trees and roles, and anyone can add
  the other way from the dashboard, so switching one off locks out only the
  people who never did. The owner asked for this on 2026-11-07, reversing the
  earlier "a phone number and a texted code, no passwords, no email accounts".
- **Confirm your email.** An account made with email can sign in and build
  trees at once, but cannot create an invite link until it presses the link it
  was emailed. It has 30 days, to the end of a day it is told by name. One that
  never confirms is deleted once that day has ended everywhere, with every tree
  it started; one reminder goes out the week before. Adding a phone number
  confirms it just as well. The owner's rule, from 2026-11-07; the whole-day
  deadline, from 2026-11-09.
- **Phone-first.** Every surface has to work on a phone, not merely survive on
  one.
- **WCAG 2.2 AA.** Every surface, the tree's canvas included, has to meet WCAG
  2.2 at level AA: usable by keyboard alone, by a screen reader, and by a
  relative with low vision. A feature that works only with a mouse or only by
  sight is not finished. The owner set this on 2026-11-19, after a critique
  found the canvas failing level A (see `.impeccable/critique/`).

### Read from the build

- **Roles:** "Can view", "Can comment", "Can edit", "Admin". Only an admin can
  delete a tree. The interface offers a person only what their role allows.
  Every role can mark one person as itself and set that person's photo; only
  "Can edit" and above can change anyone else's.
- **Relationship model:**
  - A person has at most two recorded parents.
  - A partnership is "Married" or "Previously married". The vocabulary was
    narrowed to those two on purpose: a tree tracks lineage and the partnerships
    lineage runs through, not every relationship a person has had.
  - A child belongs to a couple, not to a person. When it is unclear which
    couple, the product asks rather than guessing, because a wrong parent is an
    error nobody can see.
  - Sex is optional ("not recorded" is a real answer). It is what lets the
    product call one side of a family "Mom's side" and the other "Dad's side".
- **Deleting a whole tree** takes two presses and typing the tree's name back.
  It removes every person and relationship for everyone who shares the tree.
- **Photos stay in the family.** A photo loads only for members of its tree;
  its address shows nothing to anyone else. The server accepts only real JPEG
  and PNG pictures and stores a small square it made itself, with where and
  when the picture was taken stripped out. Removing a person keeps their
  photo stored; deleting the tree deletes every photo in it.
- **Search** ignores diacritics and tolerates near-misses, so a name typed
  without its marks still finds the person.
- **Changes are live.** An edit by one person appears on everyone else's canvas
  without a reload.
- **Dates of birth and death.** The owner asked on 2026-11-07 for a date of
  birth recorded through fields for month, day and year, and for the date of
  death to have the same fields, all optional. The rest is read from the build:
  - A date may be a year alone, a month alone, a month and year, a day and
    month without the year, or the whole date. The server refuses any other
    shape, and any day that never happened. The entry also refuses a date later
    than today, and a death before the birth.
  - A date written before the fields existed is never rewritten or converted.
    It is shown as written until someone enters that date again.
  - An approximate date ("circa 1952") can no longer be recorded as a date. The
    year can, with the rest in the notes.
- **Who the quiz asks what.** Someone whose role may not edit people is asked
  their name and for a photo of themselves, and nothing else; the owner chose
  that on 2026-11-30, and added the photo to it the same day. The owner
  asked for MM/DD/YY; the quiz shows MM/DD/YYYY, because a two-digit year
  cannot tell a grandparent born in 1924 from a grandchild born in 2024.
  Decided on 2026-11-30 and the owner's to reverse: someone who says "Not me"
  to the person marked as them, and then leaves without choosing anyone, has
  that mark taken back. Everywhere else the quiz only ever makes a mark.
- **The Calendar's rules.** A death goes on the calendar only when its month,
  day and year are all recorded; that is the owner's rule, from 2026-11-07. A
  birthday needs only its month and day. Read from the build and not put to
  the owner: Living means no death recorded and not turning more than 110 on
  the next birthday (this year, with no day of birth); nobody is shown turning
  0, and a death less than a year ago has no anniversary yet; Living is the
  first choice, and the choice is then kept per tree on the
  device, seen by nobody else; a 29th of February falls on the 28th in a year
  without one.

### Terminology

Use these words the way the interface does: **tree**; **person** (a "member" of
a tree in some labels); **parent**, **partner**, **child**, **sibling**;
**descendants**; **nickname**; **role**; **invite link**.

Added on 2026-11-07, with the Calendar the owner asked for: **Calendar** (the
view beside the tree); **birthday**; **anniversary** (the day someone died, as
it comes round each year). How much of a date each needs is under The
Calendar's rules.

Settled by the owner on 2026-11-08, with email sign-in: **sign in** (never "log
in"; "log out" stays); **confirm** an email (never "verify"); **account**. The
interface never says "user" or "credential".

Added with photos (`docs/specs/person-photos.md`): **photo** (never "avatar",
which is kept for the circles showing who is present); **use photo**, the
crop's one button; **This is me** and **This isn't me**, for saying which
person is you.

Added with quiz links (`docs/specs/quiz-link.md`): **quiz link** (an invite
link that quizzes whoever joins by it); **your family** (the family a tree
opens on for someone who has marked themselves).

### Open decisions

- **The product's name.** The interface says "our family tree"; the repository
  is `family-roots`. Neither has been confirmed as the name.
- **What success means**, and how it would be measured.
- **Commenting.** A "Can comment" role exists and can be granted. The build has
  no way to leave a comment.
- **Vietnamese names.** The build handles them (search, two-line name fitting)
  and the test data is full of them, but this has not been stated as a
  requirement.
- **The Calendar and "lineage only".** The Calendar reads only the dates a tree
  already records, but it is about keeping a family's days rather than
  recording who descends from whom. Whether Positioning and principle 3 should
  say so has not been put to the owner.
- **Lunar anniversaries.** Every anniversary falls on the recorded solar date.
  A family that keeps a death by the lunar calendar, as many Vietnamese and
  Chinese families do, will see the wrong day. Nothing has been decided.
- **Pricing, licensing, and where it is deployed.** Not established.

## Evidence on Hand

- A working product: sign-in, dashboard, tree creation and sharing, and the
  editor, on desktop and phone.
- Development fixtures only: the seed tree in `test-users.json` and the offline
  editor fixtures in `e2e/fixtures/editorHarness.tsx`.

There are no testimonials, customer names, usage numbers, press, case studies,
or pricing. Future work must not invent any.

## Product Principles

1. **The tree belongs to the family that builds it.** Private by default; no
   feature may expose a tree, or the people in it, to anyone not invited.
2. **Other people are editing right now.** Design every screen for the case
   where a relative is changing the same tree at the same moment. Someone
   disappearing from view must never look like someone being deleted.
3. **Lineage, and nothing that is not lineage.** A feature that does not help
   record who descends from whom does not belong, however common it is in other
   genealogy tools.
4. **Never guess a family fact.** When the product does not know who a parent
   is or which couple a child belongs to, it asks or leaves it unrecorded.
5. **A phone is the main device.** If something only works with a mouse and a
   wide screen, it is not finished.
