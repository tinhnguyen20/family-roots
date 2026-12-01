---
title: Quiz links that find a relative and fill in their family's dates
labels: [ready-for-agent]
created: 2026-11-17
revised: 2026-11-30
depends-on: person-photos (the mark: "This is me", your person)
---

> Revised in place on 2026-11-30. This replaces the first design, where a quiz link recorded the
> inviter and the relative found themselves through the inviter's relatives in four questions. That
> design was never built; git history keeps it.

## Problem Statement

When I invite a relative, they arrive on a canvas of dozens of boxes and have no idea where they
are on it. Most of them are already in the tree, because someone added them before they were
invited, but nothing tells them which box is theirs. They pan around and squint at names on a
phone. Either they give up, or they add themselves a second time.

Meanwhile the tree is short of dates. I know my own side, but not when my wife's grandmother was
born, or the birthdays of my cousin's children. The people who know are the relatives I am
inviting, and a blank entry on a canvas does not ask them anything.

And every time a relative comes back, the tree opens on wherever the canvas happens to start,
not on them.

## Solution

An invite link can be a **quiz link**. It is an ordinary invite link (same role, expiry, join
limit and revocation) that, once the relative has signed in and joined, asks up to three short
pages of questions before the canvas opens. Every page can be skipped.

1. **"What's your name?"** The relative types their name into the same search the tree's pickers
   use and picks themselves. That marks the person as theirs ("This is me"). They are then
   offered a photo of themselves for their box, unless it already has one, which everyone in the
   tree will see. Skipping it costs nothing.
2. **Your parents and grandparents.** "Are these your parents?", then "Are these your
   grandparents' birthdays?", with each birthday editable in place and a small 🕊️ to add or
   change a date of death.
3. **Your children, or your cousins.**
   - With children in the tree: "Are these your children's birthdays?", editable the same way.
   - With none: "Which of these cousins do you know well?" (choose any number), then "Is this
     ‹cousin›'s birthday?" for each one chosen.

The quiz then opens the tree framed on the relative's family, with their entry open. From then
on, whenever anyone who has marked themselves opens a tree, it opens on their family.

Pages 2 and 3 change dates, so they are asked only of someone whose role lets them edit people.
A relative invited to view is asked their name and for a photo of themselves, and nothing else. Nobody sees a name before they
have signed in and joined.

## User Stories

### Making a quiz link

1. As someone who can invite, I want to choose that a new invite link quizzes whoever joins, so
   that the relatives I invite find themselves and fill in dates without my help.
2. As someone who can invite, I want the choice beside the role wherever I make a link today (the
   share dialog over the tree, and the share screen), so that I do not have to look for it.
3. As someone who can invite, I want plain links to stay the default, so that nobody is quizzed
   unless I meant them to be.
4. As someone who can invite, I want turning the quiz on or off to make a new link, the way
   changing the role does, so that the link in the box always does what the box says.
5. As someone who can invite, I want a link I had not copied yet to be taken back when I switch,
   so that stepping through the choices does not leave links working that I never sent.
6. As someone who can invite, I want to be told in one line what the quiz will ask, worded for the
   role I chose ("They'll be asked who they are, for a photo, and to check some birthdays" for an
   editor; "They'll be asked who they are, and for a photo" for a viewer), so that I know what the
   person I send it to will see.
7. As someone who can invite, I want a quiz link to keep the role, expiry and join limit I chose,
   so that quizzing someone changes nothing about what they may do.
8. As someone who shares a tree, I want quiz links labelled as such in the list of working links,
   so that I can tell them from plain ones.
9. As someone who shares a tree, I want to revoke a quiz link the same way as any other, so that
   one leaked link can be shut off.
10. As someone who can invite but has not marked anyone as myself, I want to be able to make a quiz
    link anyway, so that the quiz depends on who opens it, not on me.

### Arriving by a quiz link

11. As a relative opening a quiz link without an account, I want to sign in first and then go
    straight to the questions, so that I arrive the same way as with any invite link.
12. As a relative, I want the questions before the canvas, so that I am not dropped into a sea of
    boxes.
13. As a relative on a phone, I want each page to fill the screen with large controls, so that I
    can answer with a thumb.
14. As a relative on a wide screen, I want the questions in a card over the tree, so that I can
    see where I am going.
15. As a relative, I want to see which page I am on out of how many ("2 of 3", or "1 of 1" for a viewer, who is
    asked one page), so that I know how long this will take.
16. As a relative, I want "Skip" on every page, so that I can pass over a question I cannot answer.
17. As a relative, I want "Skip to the tree" on every page, so that I can leave the quiz whenever I
    like.
18. As a relative, I want "Back" on every page after the first, so that a wrong tap costs one more
    tap.
19. As a relative, I want each person shown with their portrait slot (photo, or the hatched
    placeholder and initial) and their name as the tree writes it, so that I recognise faces as
    well as names.
20. As a relative who is already a member and opens the quiz link again, I want the quiz again, so
    that the link I was sent still does what it says.
21. As a relative who reloads in the middle of the quiz, I want the tree to open normally, so that
    a reload never traps me in questions. ("This is me" in any entry is still how to mark myself.)

### Page 1: what's your name

22. As a relative, I want to be asked my name and to type it into a search, so that I find myself
    in a tree of any size without scrolling.
23. As a relative, I want the search to forgive accents, nicknames and a small typo, the way the
    tree's search does, so that "Bao" finds "Bảo" and "Grandma Tuyet" finds her.
24. As a relative, I want each answer to show my years and whose child I am ("child of Mona and
    Bao"), so that I can tell myself apart from a cousin with the same name.
25. As a relative, I want people already marked by another account left out, so that I am never
    offered someone who is taken.
26. As a relative, I want to pick myself and press "That's me", so that the tree knows who I am
    from then on.
27. As a relative who pressed "That's me" at the same moment another account marked that person,
    I want to be told they were just taken and have them disappear from the answers, so that I am
    not left believing it worked.
28. As a relative who is not in the tree yet, I want "I'm not in the tree yet", so that I am not
    forced into a wrong answer.
29. As a relative who said I am not in the tree yet, I want the quiz to end and the tree to open,
    so that I am not asked about parents and children the tree cannot know are mine.
30. As a relative who has already marked myself, I want page 1 to say who I am ("You're ‹name›")
    with "That's right" and "Not me", so that I confirm in one tap or move my mark. If I say
    "Not me" and then leave without choosing anyone, my old mark is taken back, so the tree does
    not go on opening on someone I am not.
31. As a relative who skips page 1 without having marked myself, I want the quiz to end, so that I
    am not asked about a family nobody has placed me in.
32. As a relative invited to view, I want the quiz to end once I have said who I am, so that I am
    not asked to change dates I am not allowed to change.

### Page 2: parents and grandparents

33. As a relative, I want to be shown the parents the tree records for me and asked "Are these your
    parents?", so that a wrong branch is caught before anything else is asked about it.
34. As a relative with one parent recorded, I want the question worded for one ("Is this your
    mother?", "Is this your father?", "Is this your parent?" when no sex is recorded), so that it
    reads naturally.
35. As a relative who answers "Yes", I want to be shown my grandparents and asked "Are these your
    grandparents' birthdays?", so that I can check the dates I am most likely to know.
36. As a relative, I want my grandparents grouped by which parent they are the parents of ("Lan's
    parents", "Minh's parents"), so that I can tell my mother's side from my father's.
37. As a relative, I want only the grandparents the tree records shown, so that I am not shown
    blanks for people nobody has added.
38. As a relative whose tree records no grandparents, I want "Yes" to take me on to page 3, so that
    I am not shown an empty question.
39. As a relative who answers "Not quite", I want the grandparents skipped, and my cousins too (who
    are found through my parents), and nothing in the tree changed, so that I am not asked about
    the wrong family and my answer does not rewire anyone. My own children are still asked about.
40. As a relative who answered "Not quite", I want the tree to open at the end with my own entry
    open, so that I can fix my parents there or ask someone who can.
41. As a relative whose tree records no parents for me, I want page 2 skipped, so that I go
    straight to the next question that has something to ask.

### Birthdays and dates of death (pages 2 and 3)

42. As a relative, I want each birthday shown as MM/DD/YYYY, filled with what the tree records, so
    that I can check it at a glance.
43. As a relative, I want to change any part of a birthday in place, with a number keyboard on a
    phone, so that fixing a date is a few taps.
44. As a relative, I want a birthday the tree records only in part (a year, or a day and month)
    shown with the missing parts blank, so that I can fill in what I know.
45. As a relative, I want a date written before dates had fields shown as written, and replaced only
    if I type a new one, so that the family's own text is never lost by looking at it.
46. As a relative, I want a date that never happened, or one in the future, refused with the same
    one-line reason the entry gives, so that the quiz never saves a wrong date.
47. As a relative, I want a 🕊️ beside each person, so that I can say someone has died.
48. As a relative, I want pressing the 🕊️ to show a date-of-death line under the birthday, so that
    I can enter when they died.
49. As a relative, I want the 🕊️ already pressed, with the date filled in, for someone the tree
    records as having died, so that I can check that date too.
50. As a relative, I want a date of death before the birthday refused, so that the two dates always
    agree.
51. As a relative, I want the 🕊️ turned off on someone the tree says has died to remove that date
    of death when I save, so that a mistake can be undone from the quiz.
52. As a relative, I want nothing saved until I press "Yes, that's right" on the page, so that a
    slip of the thumb changes nothing.
53. As a relative, I want "Skip" to leave every date on the page as it was, so that skipping is
    always safe.
54. As a relative, I want only the dates I actually changed written, so that I never overwrite a
    date someone else just entered for a person I did not touch.
55. As a relative going Back to a page I saved, I want to see the dates as the tree now has them,
    so that I can see my change took.
56. As a relative, I want people removed from the tree while I am on a page to drop out of it, and
    anything I typed for them dropped too, so that I never write to someone who is gone.

### Page 3a: my children

57. As a relative with children in the tree, I want to be shown all of them and asked "Are these
    your children's birthdays?", so that I can check the dates I know best.
58. As a relative, I want my children in the order they stand on the canvas, left to right, so
    that the order is stable and matches the tree.
59. As a relative, I want the same birthday and 🕊️ controls as for my grandparents, so that I learn
    them once.

### Page 3b: my cousins

60. As a relative with no children in the tree, I want to be shown my first cousins and asked
    "Which of these cousins do you know well?", so that I am asked only about people I can answer
    for.
61. As a relative, I want to choose any number of cousins, so that I can answer for all the ones I
    know.
62. As a relative, I want my cousins grouped under the aunt or uncle they are the children of
    ("Hoa's children"), so that I can find them by family.
63. As a relative, I want half-cousins counted, so that a remarriage in the family does not hide
    anyone.
64. As a relative, I want "None of them" when I know none of them well, so that I can move on
    without choosing.
65. As a relative who chose cousins, I want to be asked "Is this ‹cousin›'s birthday?" for each of
    them in turn, with the same birthday and 🕊️ controls, so that I can answer one at a time.
66. As a relative, I want to see how many cousins are left ("2 of 5") and to skip the rest, so that
    a long list does not hold me up.
67. As a relative with neither children nor cousins in the tree, I want page 3 skipped, so that I
    am not shown an empty question.
68. As a relative, I want my choice of cousins forgotten once the quiz ends, so that "which cousins
    I know well" is not stored about me anywhere.

### Ending the quiz

69. As a relative who marked myself, I want the tree to open framed on my family with my entry
    open saying this is me, so that I see where I am at once. (On a phone the entry is a sheet over
    the canvas, and the canvas keeps me in sight above it, as it does for anyone opened from a
    search, rather than showing the whole family.)
70. As a relative who did not mark myself, I want the tree to open as it opens today, so that
    nothing pretends to know where I am.
71. As a relative who can edit and is not in the tree, I want to land on the tree with the usual
    ways of adding someone, so that adding myself beside a parent is a few taps away.

### Every later visit

72. As a member who has marked myself, I want every tree I open to open framed on my family, so
    that I start where I belong instead of wherever the canvas starts.
73. As a member with children, I want "my family" to mean me, my partner and our children, so that
    the tree opens on the household I head.
74. As a member with children by more than one partner, I want the leftmost of those families on
    the canvas, so that the choice is stable.
75. As a member without children, I want "my family" to mean my parents and their children, so
    that I open among my brothers and sisters.
76. As a member with neither parents nor children recorded, I want the tree to open centred on me,
    so that I still start at my own box.
77. As a member, I want my family lit and framed the way the family arrows light and frame one,
    with the grandparents and partners switches I set, so that it behaves like the view I know.
78. As a member, I want the canvas to frame my family once, when the tree opens, and never again
    while I move around, so that it does not pull me back.
79. As a member who moves my mark while a tree is open, I want the canvas left where it is, so
    that saying "This is me" does not throw the view about.

### Trust and privacy

80. As someone who started a tree, I want nobody to see any name in it before they have signed in
    and joined, so that a quiz link reveals no more than an invite link does today.
81. As someone who started a tree, I want the quiz to show nothing a member cannot already see on
    the canvas, so that taking it reveals nothing new.
82. As someone who started a tree, I want quiz changes to be ordinary edits under the relative's
    role, in the history and recoverable like any other, so that a wrong answer can be put right.
83. As someone who started a tree, I want the quiz never to add, remove or reconnect anyone, so
    that the shape of the tree only changes in the editor.
84. As someone else in the tree at the same time, I want quiz changes to appear live, like anyone's
    edits, so that I see what the relative filled in.
85. As a relative invited to view, I want the quiz to change nothing but my own mark and my own
    photo, so that the quiz respects the role I was given.
86. As anyone in the tree, I want a mark made through the quiz to be the same mark "This is me"
    makes, so that it can be moved or taken back in the same way.

### A photo of yourself (added 2026-11-30, a step of page 1)

87. As a relative who has just said who I am, I want to be offered a photo of myself, so that my box
    on the canvas shows my face and not a placeholder.
88. As a relative, I want that offer to be skippable, so that nobody is made to share a picture.
89. As a relative, I want to choose a picture from my device (on a phone, its camera or library),
    crop it and see it before it is used, the way the entry does it, so that I know how it will
    look.
90. As a relative, I want a line telling me that everyone in this tree will see the photo, so that I
    decide with that in mind.
91. As a relative invited to view or comment, I want the same offer, so that I am no less
    recognisable than an editor.
92. As a relative whose box already has a photo, I want not to be asked again, so that coming back by
    a link does not nag me. (My entry still changes it.)
93. As a relative whose picture is refused (the wrong kind of file, too small, too large), I want the
    reason in a sentence and to be free to choose another or skip, so that I am never stuck.
94. As a relative, I want my photo saved when I press "use photo" and nothing saved if I skip, so
    that it is always clear whether it went through.
95. As someone else in the tree at the same time, I want the new photo to appear at once, as any
    photo does, so that I see who has arrived.
96. As a relative on a phone, I want the crop to fit over the quiz with its buttons in reach, so
    that I can finish with a thumb.
97. As someone who started a tree, I want the photo step to use the same checks and upload limits as
    the entry, so that the quiz opens no new way in for large or hostile files.
98. As a relative who goes Back after saving a photo, I want to land on my name and not be asked for
    a photo again, so that Back never loops.

## Implementation Decisions

### Vocabulary

- **Quiz link**: an invite link that quizzes whoever joins by it. Interface copy for the choice when
  making a link: "Quiz them when they join".
- **Page**: one screen of the quiz. There are three: name, parents and grandparents, and children
  or cousins. Page 2 has two steps (parents, then grandparents) and page 3b has two (choose cousins,
  then one birthday each).
- **Your family** (the home family): the family the tree opens on for a member who has marked
  themselves.
- **Date row**: one person on page 2 or 3, with their birthday blanks and the 🕊️.
- **Photo step**: the step of page 1 after the member has said who they are, offering a photo of
  themselves.
- Uses **mark** and **your person** exactly as the person-photos spec defines them, and **family**
  as the family browser defines it (one or two parents and the children they share). Interface copy
  says "sign in" and "account", never "log in" or "user".

### Schema

- **The invite table gains a quiz flag**, a boolean defaulting to false. Every existing row is a
  plain link. No other column changes. The first design's inviter column is not added.

### API

- **Create an invite** accepts an optional quiz flag. Everything else about creating an invite (who
  may, the role ceiling, expiry, join limit, unconfirmed accounts refused) is unchanged. The maker
  needs no mark.
- **List invites** carries the quiz flag per link.
- **Join by token** returns, beside what it returns today, whether the link is a quiz link. A member
  re-using a quiz link gets true as well.
- No new route. The quiz marks through the existing "me" route (409 when taken) and writes dates
  through the existing person update, under the existing write policy: an editor and above may
  write a person's birth and death; below that, nothing but the photo on your own person. The
  server never sees a quiz answer and stores nothing from the quiz.

### Who is asked what

- The quiz reads the member's role through the permissions module (`editPerson`), never by
  comparing role names. With it: pages 1 to 3. Without it: page 1 only. The photo step is part of
  page 1, so every role is offered it: any member who has marked a person may set that person's
  photo, the rule the entry already follows.
- The role is the member's role in the tree, not the link's. A member re-using a link never gains
  a role from it, and so is asked only what their own role allows.

### The quiz module (new, client, pure)

The main seam. A deep module in the style of the delete-tree flow and families: plain functions
over a FamilyGraph, with no React, no network and no clock (today is passed in).

- **Input**: a FamilyGraph snapshot, the id of the tree (to tell a photo that is this tree's from
  anything else), the member's marks (their own person and the people others have marked),
  whether they may edit people, the answers so far, and the drafts on the current page.
- **It decides** which page and step comes next, what it offers, how each person is introduced,
  the wording of the questions, which writes a confirmed page makes, and how the quiz ends.
- **Output**: either the next step or the end of the quiz.
  - A step is one of six: the name page (with the member's existing mark, if any); the parents
    step (the parents, and whether to ask about "your parents", "your mother", "your father" or
    "your parent"); the grandparents step (grandparents grouped under the parent they belong to);
    the children page; the cousins page (cousins grouped under the aunt or uncle they come through);
    and one cousin's birthday (which cousin, and their place in the count, "2 of 5").
  - The end carries the person to frame, or none, and whether to open their entry.
  - Confirming a page yields its writes: per changed person, only the birth or death fields the
    member changed, each already passed by the same date rules the entry uses.

- **Page 1** offers everyone in the tree except people marked by another account, through the
  existing picker search (folded names, nicknames, the typo tier). Each answer's line is the
  person's years and their recorded parents ("child of Mona and Bao"), worded by this module. A 409
  on marking adds that person to the module's taken set, so they leave the answers at once. "I'm
  not in the tree yet" and Skip without a mark end the quiz with no person.
- **The photo step** follows the mark ("That's me", or "That's right" on a mark the member already
  had) and comes before page 2, or before the end for a viewer. The page counter does not change.
  It asks "Want to add a photo of yourself?" and says "Everyone in this tree will see it." The step
  is left out when the member's person already has a photo that is this tree's (photo address
  rules as everywhere else), or when the member may not change that person's photo. "Skip" and
  "Next" both go on; Back returns to the name step. Because the step is left out once there is a
  photo, Back from page 2 after saving one lands on the name step, not here. "Skip to the tree"
  ends the quiz as everywhere. The module only decides whether the step is shown; the photo is
  chosen, cropped and sent by the screen, as the mark is.
- **Page 2** is skipped when the member's person has no recorded parents, or the member may not
  edit people. "Not quite" skips the grandparents step and page 3b (the cousins are found through
  the parents just disowned; the children, being the member's own, are still asked), and makes the
  ending open the member's entry. The grandparents step is skipped when no grandparent is recorded. Grandparents are grouped
  by the parent they are parents of, parents left to right, grandparents left to right.
- **Page 3** is 3a when the member's person has any recorded child, else 3b. 3b offers first
  cousins (cousin of degree 1, removed 0, by FamilyGraph's kinship, half-cousins included), grouped
  under the member's aunt or uncle by blood they descend from, groups and cousins in canvas order.
  Page 3 is skipped when it would offer nobody.
- **Rows are fixed for the page they were drawn for.** Re-drawing happens on entering a page,
  never on a tree change, except that a person no longer in the graph drops out along with any
  draft for them. If the member's own person leaves the graph (removed, which also clears the mark),
  the quiz ends with no person.
- **Dates**: each blank in a date row is one change through the date module's edit rule, exactly as
  the entry's blanks are; a refused change goes back and says the rule's sentence. Display order is
  MM/DD/YYYY. A year counts once four digits are typed, and a month or day once two are, or when the
  blank is left with one: a half-typed number never changes the row, so a refused "31" never leaves
  a "3" behind. A legacy date is shown as written above
  empty blanks, and replaced only once something is typed. The 🕊️ on someone with no death shows
  the death line; with nothing typed in it, nothing is written (the data cannot say "died, date
  unknown"). The 🕊️ turned off on someone with a recorded death writes an empty death on save.
- **Writes** for a confirmed page are the fields changed from what the tree held when the page was
  drawn, one person update per changed person, sent through the editor session as an entry edit
  is: in the event log, live to everyone, undoable from the editor like any edit.
- **Endings**: a mark ends framed on the member's family with their entry open. No mark ends with
  the tree as it opens today.
- **A disowned mark is cleared** (added 2026-11-30, confirmed by the owner). A member who is
  already marked and presses "Not me" has said the tree has them down as the wrong person. If they
  then end the quiz without choosing anyone ("I'm not in the tree yet", "Skip" or "Skip to the tree"
  on page 1), the quiz takes that mark back, so the tree does not go on opening on a family that
  is not theirs. The end step carries this as an `unmark` flag, true only on that path, and only
  while the mark is still on the person they disowned: a mark moved or cleared elsewhere meanwhile
  is left alone. Everywhere else the quiz only ever makes a mark.

### Your family (new, client, pure)

A second small seam beside families: given a FamilyGraph and a person, the family to open on.

- The leftmost family on the canvas in which the person is a parent; else the family in which
  they are a child; else none, and the canvas centres on the person at the readable zoom.
- The editor asks it once, when a tree's first snapshot arrives and the member has a mark, and
  focuses that family the way the family arrows and "up" do: lit, framed, the switches applied,
  the place set when it is a family at the bottom of the tree, and announced for a screen reader
  ("Your family. …"). It is not asked again while the tree stays open, and not on a reconnect.
- The quiz's ending uses the same focus, then opens the member's entry.

### The quiz screen (client component)

- Rendered by the editor over the canvas, once the tree's first snapshot has arrived, when the
  join said the link was a quiz link. On a phone it is a full-screen sheet; on a wide screen a
  centred card. One page at a time, large controls, "n of N" at the top (N is 3, or 1 for a viewer). Not resumable: the "quiz
  pending" state lives in the app's in-memory state, and a reload or opening another tree drops it.
- Holds only the answers and drafts. Everything it shows comes from the quiz module.
- Page 1 reuses the relative picker and its result rows from the search work (#14). The picker
  gains a way to word its own placeholder and to have no "a new person" answer; it does not gain a
  second search.
- The photo step reuses the entry's photo control as it is: the portrait slot, the device's own
  picker (JPEG and PNG), the check before the crop, the crop with "use photo" and "cancel", and the
  refusal sentences. It is saved at once when "use photo" is pressed, through the session command
  the entry uses (so it is in the event log, live to everyone, and on the undo stack). It is not a
  draft held until a page is confirmed, because "use photo" is its own explicit confirmation. The
  crop opens over the quiz sheet and keeps its own Escape; the quiz stays where it is. "Skip" before
  a photo is saved changes nothing; once one is saved the same place says "Next". A photo stays on
  the person it was saved to, even if the member then goes back and says that was not them: it
  can be removed in that person's entry.
- The date row is a new component used by pages 2 and 3: portrait slot, name, MM / DD / YYYY
  number blanks, the 🕊️ as a toggle button with an accessible name ("Has died"), and the death line
  when pressed. The 🕊️ is written with the emoji presentation selector, as the Calendar's is.

### Making the link (client)

- The "Quiz them when they join" choice joins the role pill in the share dialog and on the share
  screen, off by default. Turning it on or off mints a new link through the same path as changing
  the role, which already revokes a link that was never copied. The one line under it says what
  the quiz asks for the role the link grants.
- The list of working links labels a quiz link "quiz", next to the role and join count it shows
  today.
- The app's join path keeps the quiz flag from the join reply as "quiz pending" for that tree.

### Design system

- DESIGN.md's Two Marks Exception (🎂 and 🕊️ only, only in the Calendar) is extended to the quiz's
  🕊️ toggle, at the owner's request, and its "Don't add a colour emoji" line updated to match.
  PRODUCT.md gains the quiz link and the open-on-your-family behaviour.

## Testing Decisions

- A good test drives the behaviour a person sees through the public interface of the highest seam
  that shows it: the answers given and the pages, writes and endings that come back, not which
  helper computed them. A test should still pass if the module's internals are rewritten.
- **The quiz module is the main seam, and most of the testing lives there**, as unit tests beside
  it in the style of the FamilyGraph, families and delete-tree-flow tests, over one fixture family
  that has: a member with two parents and three of four grandparents; a member with children by two
  partners; a childless member with first cousins on both sides, including a half-cousin; a second
  cousin and a first cousin once removed (both left out); people marked by others; two people with
  the same name; a legacy date; a partial date; someone with a recorded death.
  - Page order for an editor with children, a childless editor, a viewer, a member with no parents,
    with no grandparents, with neither children nor cousins.
  - Page 1: taken people left out, the member's own mark shown as current, the "child of" line, a
    409 removing that person, "I'm not in the tree yet" ending with no person.
  - Page 2: one-parent wording by sex and with none recorded; "Not quite" skipping grandparents and
    making the ending open the entry; grouping and order by side.
  - Page 3b: first cousins only, half-cousins in, grouping under the aunt or uncle, canvas order;
    "None of them"; the per-cousin count and skipping the rest.
  - Writes: only changed fields; a refused date never written; a legacy date kept unless re-entered;
    the 🕊️ off on a recorded death writes an empty death; the 🕊️ on with nothing typed writes
    nothing; Skip writes nothing.
  - A person removed mid-page drops out with their draft; the member's own person removed ends the
    quiz.
  - Endings: with a mark, the member's person and whether the entry opens; without, none.
  - The photo step: shown after "That's me" and after "That's right"; left out when the person has
    a photo that is this tree's (and shown for a photo address from another tree, or a full URL);
    a viewer goes name, photo, end; "Skip" and "Next" both go on; Back returns to the name step; Back
    from page 2 after a photo exists lands on the name step; the page counter is unchanged.
- **Your family**: unit tests beside the families tests: a parent's family first, the leftmost of
  several, a child's family when there are no children, none for someone alone.
- **Server**: extend the existing access integration script (prior art: its invite expiry,
  join-limit and revocation steps): a quiz link is stored and listed as one; join returns the flag
  for a new member and for a member re-using the link; a plain link returns false; a quiz link obeys
  expiry, join limit and revocation like any other. The write policy is unchanged and needs no new
  test.
- **Browser**: one new spec on the editor harness, no server, in the default projects. The harness
  gains a `quiz` query parameter that sets "quiz pending" over the `family` fixture. One test walks
  page 1 (search, "That's me"), page 2 ("Yes", change a grandparent's birthday, press the 🕊️ and
  enter a date of death, save), the photo step (choose a picture, "use photo"), page 3a (save), and checks the canvas is framed on
  the member's family with their entry open saying this is you, showing the new dates and the new
  photo. A second test opens
  the harness with a marked member and no quiz and checks the canvas opens framed on their family.
  The existing share-dialog test gains an assertion that the quiz choice is there; no new test for
  it. Wording, ordering, the viewer path and the cousin path live in the unit tests.
- No spec here reaches the real stack. If one is ever needed, it follows CLAUDE.md: its own tree via
  the API, cleaned up before the assertions, in the `stack` project.

## Out of Scope

- Changing who is related to whom from the quiz: no adding, removing or reconnecting parents,
  children or partners. "Not quite" opens the entry, where that is already done.
- Adding the relative as a new person from the quiz. They add themselves with the existing relative
  chips, or ask someone who can.
- Recording that someone has died without a date. The data holds a date of death or nothing.
- Asking about parents' or siblings' birthdays, partners, wedding dates, or cousins beyond first
  cousins.
- Letting a viewer change dates through the quiz. That would need a new write right; the owner
  chose page 1 only for viewers (2026-11-30).
- Resuming an unfinished quiz after a reload, or retaking it from the dashboard.
- A camera built into the quiz (the device's own picker offers the camera on a phone), photos of
  anyone but the member, and changing or removing an existing photo from the quiz (the entry does
  that).
- Telling the person who sent the link what was answered. Changes show live and in the history;
  the access list already shows each member's person.
- Approving quiz changes before they count.
- A day-first date order or any other date format setting.
- Showing anything from the tree before sign-in.
- Changing plain invite links.

## Further Notes

- The owner asked for MM/DD/YY. This spec shows MM/DD/YYYY: a two-digit year cannot tell a
  grandparent born in 1924 from a grandchild born in 2024, and the date module already insists on a
  four-digit year.
- Plain links stay the default. The first design turned the quiz on by default; flip it here if the
  owner prefers.
- Opening on your family applies to every member with a mark, not only those who arrived by a quiz
  link. The owner described it as the reason to mark yourself, and a tree's creator is marked from
  the start, so they get it too.
- Page 2 asks for the grandparents' birthdays and not the parents', as the owner listed it. Adding
  the parents is a change to the quiz module's page 2 and nothing else.
- "Not quite" deliberately changes nothing. A relative who says their parents are wrong is better
  sent to their entry than given a way to rewire the tree from a quiz.
- Edits are held until the page is confirmed because the quiz is a sequence of quick taps on a
  phone, where an entry's save-as-you-go would turn a mis-tap into a write.
- The photo step was added on 2026-11-30 at the owner's request. It needs no server change: any
  member who has marked a person may already set that person's photo, and uploads are held to the
  entry's checks and limits. A photo is visible to everyone in the tree the moment it is saved, so
  the step says so before asking.
- This replaces the 2026-11-17 design. Its inviter-based questions found someone by deduction; the
  name search from #14 now finds them directly, and the quiz's job has grown to filling in dates.
