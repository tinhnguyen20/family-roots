---
title: Family browser on the canvas
labels: [ready-for-agent]
created: 2026-10-10
---

## Problem Statement

A tree of any size is much wider than a phone. The part of it I most often want to read is the
bottom: one couple and their children, then the next couple and theirs. Today I get from one to
the next by dragging the canvas and pinching until the names are readable, and I lose my place
on the way. When I arrive I still cannot tell whose family it is, because the parents' own
parents are somewhere off the top of the screen.

The canvas can frame the whole tree (Fit). On a phone that is a tree of boxes too small to
read. Nothing frames one family.

On a wide screen the bar at the bottom of the canvas holds ＋ Person, ⤢ Fit and ↺. None of
them helps me move through the tree, and on a phone there is no bar at all.

## Solution

- The bar at the bottom of the canvas gets two arrows, **previous** and **next**, and it is on
  the canvas on a phone as well as on a wide screen.
- The arrows step through the **bottom families** of the tree, left to right. A family is one
  or two parents and their children. It is a bottom family when none of those children has
  children of their own.
- Stepping to a family moves and zooms the canvas so the whole family is on screen, lights its
  members and fades everyone else.
- A **parents note** above the bar says whose children the family's parents are ("Mona, child
  of Maya and Miguel"). Pressing a name in it goes up to that family and frames it the same way.
- On a wide screen the Left and Right keys do what the arrows do.
- ⤢ Fit and ↺ leave the bar. ＋ Person stays for now.

## User Stories

### Which families are stops

1. As someone reading a tree, I want the arrows to stop at each couple and their children at
   the bottom of the tree, so that I can read the tree one family at a time.
2. As someone reading a tree, I want a lone recorded parent and their child to count as a
   family, so that a family is not skipped because only one parent is recorded.
3. As someone reading a tree, I want two co-parents who were never recorded as a couple to be
   one family with their children, so that a missing marriage does not split a family in two.
4. As someone reading a tree, I want a person with children from two partners to head two
   families, one per set of children, so that each stop is one set of parents.
5. As someone reading a tree, I want a couple with no children not to be a stop, so that every
   stop has at least a parent and a child in it.
6. As someone reading a tree, I want a person joined to nobody not to be a stop, so that the
   arrows never frame one box.
7. As someone reading a tree, I want a family whose children have children of their own not to
   be a stop, so that the arrows keep to the bottom of the tree.
8. As someone reading a tree, I want the stops in the order the families stand on the canvas,
   left to right, so that next always moves the way I read.
9. As someone who arranges a tree by hand, I want the order to follow where I dragged people,
   so that the arrows agree with the canvas I am looking at.
10. As someone reading a tree, I want two families that stand one above the other to be taken
    top first, so that the order never depends on chance.

### The bar

11. As a relative on a phone, I want the arrows on the canvas, at its bottom centre, so that
    they are under my thumb whether the sheet is open or put away.
12. As someone on a wide screen, I want the arrows in the bar I already have at the bottom of
    the canvas, so that there is one bar and not two.
13. As someone reading a tree, I want the bar to say how many families there are before I
    press anything, so that I know what the arrows will step through.
14. As someone reading a tree, I want the bar to say where I am ("2 of 5") once I have
    stepped, so that I know how far along the tree I am.
15. As someone reading a tree, I want next at the last family to wrap round to the first, and
    previous at the first to wrap round to the last, so that I can keep going in one direction.
16. As someone reading a tree, I want next before I have stepped at all to land on the leftmost
    family, and previous on the rightmost.
17. As someone reading a tree with no family in it yet, I want no arrows drawn, so that I am
    not offered a control that can only be declined.
18. As someone reading a tree, I want the bar to stay in its place while I pan and zoom, so
    that the arrows are always where I last pressed them.
19. As a relative on a phone, I want the bar to stay where it is when the sheet rises or is
    put away, so that it does not move under my thumb.
20. As a relative on a phone, I want the bar and the zoom controls never to overlap, so that I
    can press either.

### Stepping

21. As someone reading a tree, I want next to move to the family to the right and previous to
    the family to the left, so that I can go forward and come back.
22. As someone reading a tree, I want each press to move one family, so that I never skip one.
23. As someone reading a tree, I want to press the position ("2 of 5") to frame that family
    again, so that I can get back to it after dragging the canvas away.
24. As someone reading a tree, I want nothing framed or faded until I press an arrow, so that
    opening a tree looks the way it does today.

### Framing

25. As a relative on a phone, I want the canvas to move and zoom so the whole family is on
    screen, so that I do not have to pan or pinch to see it.
26. As someone reading a tree, I want nobody in the family hidden under the bar, the note, the
    search field or the zoom controls, so that whole really means whole.
27. As someone reading a small family, I want the canvas never zoomed in past its natural
    size, so that two boxes do not fill the screen.
28. As someone reading a very wide family, I want the canvas zoomed out as far as it takes,
    even further than I can pinch, so that the whole family is still on screen.
29. As someone reading a tree, I want the move animated briefly, so that I can see which way
    the canvas travelled.
30. As someone who has asked their device for less motion, I want the canvas to jump instead
    of glide, so that browsing does not make me unwell.
31. As a relative on a phone, I want the family framed again when the sheet opens or closes
    over it, so that it stays whole in the canvas that is left.
32. As someone reading a tree, I want that re-framing to stop once I pan or zoom by hand, so
    that the canvas is mine to move.

### Who is lit

33. As someone reading a tree, I want the parents and children of the family lit and everyone
    else faded, so that I can see who belongs to it.
34. As someone reading a tree, I want the lines and couple markers between faded people to
    fade with them, so that the family reads whole.
35. As someone reading a tree, I want faded people to stay clickable, so that browsing never
    locks me out of anyone.
36. As someone reading a tree, I want a fade and never a hiding, so that a person out of the
    light never looks like a person who was removed.

### The parents note

37. As someone reading a family, I want a note saying whose child each parent is, so that I
    know where this family hangs in the tree without scrolling up.
38. As someone reading a family, I want one line per parent, so that I can tell the mother's
    parents from the father's.
39. As someone reading a family, I want no line for a parent with no recorded parents, so that
    the note never says "unknown".
40. As someone reading a family where neither parent has recorded parents, I want no note at
    all, so that an empty note takes no room.
41. As someone reading a family, I want the note to stay by the bar while I pan, so that it is
    always in the same place.
42. As a relative on a phone, I want a long name in the note shown whole, the sentence running
    on to another line, so that the note fits the screen and I can still read who it names.

### Going up

43. As someone reading a family, I want to press a grandparent's name in the note to go up to
    their family, so that I can see the parent among their brothers and sisters.
44. As someone who went up, I want that family framed and lit the way an arrow would, so that
    going up looks like any other step.
45. As someone who went up, I want the note to name the generation above, so that I can keep
    climbing.
46. As someone who went up, I want the arrows to carry on from the bottom family I left, so
    that climbing does not lose my place.
47. As someone who went up, I want the bar to say that I am above my place ("above 2 of 5"),
    so that I know the arrows will not start from here.
48. As someone who went up, I want to press the position to go back down to the family I
    left, so that I can return in one press.

### Keyboard

49. As someone on a wide screen, I want the Right key to be next and the Left key to be
    previous, so that I can browse without the mouse.
50. As someone typing in the search box or in a person's entry, I want Left and Right to move
    my caret and nothing else, so that editing a name never moves the canvas.
51. As someone using browser shortcuts, I want Left and Right with a modifier held left alone,
    so that going back a page still works.
52. As someone on a wide screen, I want Left and Right never to nudge a person's box, so that
    browsing cannot move anyone.
53. As someone using a keyboard, I want to reach the arrows and the names in the note with Tab
    and press them with Enter or Space, so that the bar does not need a mouse.
54. As someone on a wide screen, I want Escape to put everyone back, so that I can stop
    browsing from the keyboard.

### On a phone

55. As a relative on a phone, I want each arrow and each name to take a press at least 44px
    tall, so that I can hit them with a thumb.
56. As a relative on a phone, I want a tap on an arrow to leave the sheet as it was, open or
    put away, so that a tap on the bar only moves the family.
57. As a relative on a phone, I want a finger that lands on the bar or the note and slides not
    to drag the canvas, so that a clumsy tap does not move the tree.
58. As a relative on a phone, I want a tap on the bar not to count as a tap on the empty
    canvas, so that pressing next never ends the browsing.

### Selecting people while browsing

59. As someone reading a family, I want to tap one of its members and read their entry with
    the family still lit, so that I can look closer without losing the family.
60. As someone reading a family, I want whoever I select never to be faded, even from outside
    the family, so that the person I am reading about is always legible.
61. As someone reading a person's entry, I want the note put away while they are selected, so
    that the canvas is not crowded and the entry is what says whose child they are.
62. As someone who turns on a highlight reading for the selected person, I want that reading
    to take over the fade and the family to be lit again when I turn it off, so that the two
    do not fight.
63. As someone with a person selected, I want pressing an arrow to let go of them and move to
    the next family, so that the entry on screen is never about someone no longer in view.

### Ending it

64. As someone reading a tree, I want a click on the empty canvas to put everyone back, so
    that one gesture returns the canvas to plain.
65. As someone with a person selected, I want the first click on the empty canvas to let go of
    the person and the next to end the browsing, so that I never lose two things in one click.
66. As someone who put everyone back, I want the bar to remember my place, so that the next
    press of an arrow carries on from there.

### While a relative is being picked

67. As someone choosing an existing person as a parent or child, I want the arrows and the
    note away until I have finished, so that the canvas is asking me one thing at a time.
68. As someone who was browsing before picking, I want the family lit again once I pick or
    cancel, so that picking does not cost me my place.
69. As someone picking, I want Left and Right to belong to the search box, so that typing a
    name never moves the canvas.

### What left the bar

70. As someone editing a tree on a wide screen, I want ＋ Person still in the bar, so that I
    can add someone to a tree with nobody in it.
71. As someone on a wide screen, I want ⤢ Fit gone from the bar, so that the bar is about
    moving through families.
72. As someone who wants the whole tree at once, I want the fit button in the zoom controls
    to stay, so that I can still see everything.
73. As the owner, I want ↺ gone from the bar, so that the bar holds only what I decided it
    should.

### Readers

74. As a viewer, I want the arrows, the note and the keys in full, so that reading a tree I
    may not edit is as good as reading one I may.
75. As a viewer, I want still to see no ＋ Person and no chips, so that I am offered only what
    my role allows.

### Other people editing at the same time

76. As someone browsing a shared tree, I want the count and my position to follow a
    collaborator's changes, so that the bar is never out of date.
77. As someone browsing a shared tree, I want the family I am on to stay in focus when a
    collaborator moves people around, so that a re-ordering does not throw me elsewhere.
78. As someone browsing a shared tree, I want a child a collaborator adds to the family to
    light up with the rest, so that the family on screen is the family in the tree.
79. As someone browsing a shared tree, I want the canvas left where it is when the tree
    changes under me, so that somebody else's edit never moves my view.
80. As someone browsing a shared tree, I want everyone put back when a collaborator's change
    means the family I am on is no longer a family, so that the canvas never fades everyone
    for a family that does not exist.
81. As someone browsing a shared tree, I want the note to follow a collaborator's change to a
    grandparent's name or to who a parent's parents are, so that it is never stale.
82. As someone browsing a shared tree, I want my browsing to stay mine (not saved, not sent,
    not shown to anyone else), so that looking at the tree changes nothing for the family.

### Screen reader

83. As someone using a screen reader, I want the arrows named "Previous family" and "Next
    family", so that I am not read a bare glyph.
85. As someone using a screen reader, I want each step announced with the position and the
    parents' and children's names, so that I know which family I landed on.
86. As someone using a screen reader, I want a shortened name in the note read out in full, so
    that an ellipsis is never what I hear.

### The notebook's look

87. As the owner, I want the arrows drawn as quiet controls in the bar's existing hand, with
    ＋ Person still the one gold thing on a wide screen, so that the bar has one main action.
88. As the owner, I want the note drawn as a small sheet of paper with sentences like a
    person's entry, so that it does not read as the gold hint note or as a second toolbar.
89. As the owner, I want the design system and the product description updated in the same
    change, so that the next person knows what the bar holds and that undo is gone.

## Implementation Decisions

### Vocabulary

- The **canvas** is what the request called the workbench.
- A **family** is what the request called a sub family: one or two recorded parents and the
  children they share. Two generations, never fewer.
- A **bottom family** is what the request called a lowest family: a family none of whose
  children has a recorded child.
- The **place** is which bottom family the arrows are standing on. There is none until the
  first press.
- The **focus** is the family the canvas is framed on and lighting. It is usually the family
  at the place. After going up it is a family above the place.
- The **family bar** is the arrows and the position between them. It lives in the command bar.
- The **parents note** is what the request called the tool tip.
- **↺** is Undo. The request called it refresh.

### Where it applies

- Both shells: the wide layout and the phone layout under 780px.
- The command bar is drawn in both shells from now on. It used to be wide-only.

### The families module (new, pure)

- A new plain-TypeScript module beside the highlight module answers every question about
  families from a family graph. It has no React, no canvas and no session, and it stores
  nothing.
- It builds on the existing sibling-group derivation (the anchors module), which already
  groups each set of children under their parents: on the couple's union where one is
  recorded, on the parent set where it is not. It must reuse that and not derive groups a
  second way. A group with at least one child is a family. A couple with no children is not.
- A family is identified by its parents (the set of them). It is not identified by a position
  in a list, nor by whether the parents' union is recorded, so recording a marriage between
  two co-parents does not change which family it is.
- It answers, at least:
  - every bottom family, in order;
  - the family a given person is a child of, or none;
  - who is lit for a family: its parents and its children;
  - the box a family occupies on the canvas, from the tree's committed positions and the
    fixed size of a person box;
  - what the parents note says for a family.
- **Bottom** means no child of the family has a recorded child. A child's partner does not
  change that. A childless sibling of someone who has children is in no bottom family, and
  that is intended.
- **Order** is by where the family's children stand: the midpoint between the leftmost and
  the rightmost child. Ties go to the family standing higher, then to the order recorded.
  Positions are the tree's committed ones, not a drag in flight.
- **Who is lit** is parents and children only. A child's partner is not a member. This is the
  same judgement the highlight module makes for immediate family, and it lives in this module
  alone.
- A cycle in the parentage must not hang it. Nothing here walks further than one step.

### The bar

- Wide screen, left to right: ＋ Person (editors only, unchanged, still the one gold action), a
  divider, previous, the position, next.
- Phone: previous, the position, next. ＋ Add member stays where it is in the sheet.
- The arrows are the glyphs ‹ and ›, the ones the sidebar's toggle is already drawn with.
- The position reads:
  - the count, before any step or when there is no place: "5 families", "1 family";
  - the place, once there is one: "2 of 5";
  - "above 2 of 5" while the focus is a family reached by going up.
- The position states the place. It does not say whether anything is lit.
- The arrows wrap. Next from the last lands on the first; previous from the first lands on the
  last. With no place, next lands on the first and previous on the last. Neither arrow is
  locked while there is at least one bottom family.
- With no bottom family in the tree the arrows and the position are not drawn. On a wide
  screen the bar is then ＋ Person alone. For a viewer, and on a phone, there is then no bar.
- The bar sits in the bottom-centre panel the canvas library places, as it does today. It lies
  over the canvas and is not part of the surface that pans and zooms.
- A press on the bar or the note must not reach the canvas underneath, by mouse or by finger:
  it must not start a pan and must not count as a click on the empty canvas.
- On a phone held upright (390px) the bar and the note stay clear of the zoom controls and
  inside the canvas less its gutters.

### Stepping and the place

- An arrow moves the place one bottom family along and focuses the family it lands on. With no
  place, next lands on the first and previous on the last.
- Pressing the position, when there is a place, focuses the family at the place and frames it
  again. It is how a reader returns after dragging away or after going up.
- The arrows wrap round at both ends. (The first version had no wrap-around; the owner asked
  for it on 2026-10-14.)
- Nothing is focused when a tree opens. The opening viewport is unchanged.

### Framing

- Focusing a family moves and zooms the canvas so that every member's box is inside the
  visible canvas and not under anything that floats over it: the bar, the note, the top line
  (search, hint or highlight toolbar) and the zoom controls.
- The zoom never goes in past 100%.
- The zoom goes out as far as it takes to show the whole family, including past the floor a
  hand-zoom stops at (0.4 today). If the canvas library cannot hold a zoom below its hand
  floor, lower the hand floor instead of leaving a family cut off, and say so when handing
  the work back.
- The move is animated for about a quarter of a second, like Fit today. With reduced motion
  asked for, it is immediate.
- After a focus move the family is framed again whenever the canvas changes size (the sheet
  rising or being put away, the sidebar opening, the window resizing), until the user pans or
  zooms by hand. A resize in flight must end in one settled framing and not a chase.
- While a person is selected on a phone, the existing re-centring on that person governs a
  resize, and the family is not re-framed.
- A move the app makes must not count as the user's own. The existing rule that only a gesture
  retires re-centring is kept.
- A change to the tree never moves the viewport. Only a focus move and a resize do.

### The fade

- The focus supplies a set of lit people to the same fade the highlight readings use, so
  people, lines and couple markers fade exactly as they do for a reading.
- One owner of the fade at a time, most specific first: picking a relative, then the selected
  person's highlight reading, then the family focus. Each takes over without clearing the one
  beneath it and gives it back when it ends.
- Whoever is selected is never faded by the family focus.

### The parents note

- It stands directly above the family bar, fixed, and moves with it and not with the canvas.
- It has one line per parent of the focused family who has at least one recorded parent, in
  the order the parents stand on the canvas: "Mona, child of Maya and Miguel", or "Mona, child
  of Maya" where one is recorded.
- A parent with no recorded parents has no line. With no lines there is no note.
- People are named the way the rest of the editor names a person in a sentence, the unnamed
  included.
- Each grandparent's name is pressable. The parent's own name is not.
- The note is on screen exactly when all hold: a family is in focus, nobody is selected, no
  relative is being picked, and it has at least one line.
- It is never wider than the canvas less its gutters. A sentence that would make it so runs on
  to another line; no name is ever cut short.

### Going up

- Pressing a name in a parent's line focuses the family that parent is a child of. Both
  grandparents' names in one line lead to the same family.
- It is framed and lit like any focus. The note then describes that family's parents, so the
  reader can keep climbing.
- The place does not change. The arrows carry on from it, and the position leads back to it.

### Selection

- Family focus selects nobody and does not open the sheet.
- Any focus move (an arrow, the position, a name in the note, the Left and Right keys) first
  lets go of whoever is selected, and with them their reading. It leaves the phone sheet as
  it is, open or put away.
- Selecting a person, by any route, leaves the focus in place.

### Ending it

- A click on the empty canvas ends the focus when there is no question open and nobody
  selected. The order is: an open new-or-existing question, then the selection, then the focus.
- On a wide screen Escape ends the focus when no question is open and the search box has not
  claimed the key. It leaves the selection alone.
- Ending the focus puts everyone back at full strength and keeps the place.

### Picking

- While an existing relative is being picked, the arrows, the position and the note are not
  drawn and the Left and Right keys do nothing here. ＋ Person is unchanged.
- The focus is not cleared. The family is lit again when the picking ends.

### Keyboard

- Wide screen only, listened for on the document like the existing shortcuts.
- Right is next, Left is previous, and they wrap as the arrows do.
- Ignored while the caret is in a text field, a select or anything editable, while a relative
  is being picked, and whenever a modifier key is held.
- The canvas library has a keyboard nudge of its own: with a person clicked, the arrow keys
  move their box on screen. That move is never committed to the tree, so the next sync puts
  the box back. It is turned off for all four arrows, the way the library's own delete key
  already is. (Read from the library's source and not exercised: confirm it before relying on
  this description.)

### State

- The place and the focus are canvas chrome, held in the editor beside the search query and
  the new-or-existing question. They are not in the Tree session or its React adapter, never
  sent and never saved. The editor harness's stubbed adapter needs no new operation.
- Both are held as family identities and matched back against the families module on every
  render, never trusted:
  - a focus that is no longer a family ends, and everyone comes back;
  - a place that is no longer a bottom family is no place: the position reads the count and
    next starts from the left. A family still in focus stays in focus.
- The list of families is derived per snapshot of the tree, like the highlight options.

### What leaves the bar

- ⤢ Fit and ↺ are removed from the command bar.
- The fit button in the zoom controls is untouched.
- After this change no control in the app undoes anything. The session's undo and its history
  are left as they are.
- ＋ Person stays, in the same place and with the same permission gate.

### Permissions

- Browsing is a way of looking. Every role gets the arrows, the note and the keys in full.
- ＋ Person keeps its existing gate.

### Visual language

- The arrows and the position are quiet text actions in the command bar's existing hand. The
  position is a count, so it is typed (mono).
- The parents note is a small sheet of paper with an ink outline and the shadow of a floating
  control. Its sentences are in the softer ink and its names in ink, as in a person's entry.
  It does not use the Gold Wash or a dashed outline: those belong to the hint note.
- Nothing in the family bar or the note is gold.
- Lift and press, hover only where the device can hover, and the dashed gold focus ring all
  follow the design system.
- The design system document is updated in the same change: the sentence listing what floats
  in which corner, the paragraph on the layout below 780px (the bar no longer goes away), the
  Command Bar entry, the icon list, and a new entry for the parents note.
- The product description's list of what the editor does is updated too: undo goes and
  browsing the bottom families is added.

### Accessibility

- The family bar is a named group. The arrows are buttons named "Previous family" and "Next
  family".
- The position, where pressable, is a button whose name says what it does.
- Each focus move is announced politely with the position and the family: the parents' names
  and the children's.
- Every pressable thing has a tab stop and answers Enter and Space through the helper every
  other pressable control uses.
- On a phone every pressable area is at least 44px tall. The drawn control may be shorter than
  the area that takes the press, as the sheet's handle and the highlight toolbar do it.

### What does not change

- The server, the schema, the wire format, the Tree session and its commands.
- The family graph, the anchors module, auto-layout and the generation guides.
- The highlight module and toolbar, apart from sharing the fade with a third owner.
- The search box, the hint note, the picking note, the zoom controls and the phone sheet.
- How the phone re-centres on a selected person and how tall the sheet may rise.

## Testing Decisions

### What a good test is here

- It asserts what a person can see and do: which arrows can be pressed, what the position
  says, who on the canvas is faded, what the note says, whether the family is whole on screen.
- It finds controls by role and accessible name and people by their names. It does not assert
  class names, which component drew something or where the place is stored.
- Where geometry matters (whole on screen, nothing covered, no overlap) it compares rectangles
  read in a single evaluation of the page after the canvas has stopped moving. It does not
  assert pixel positions or exact zoom values, only bounds (not past 100%, below the hand
  floor when the family needs it).
- It would survive the bar being rebuilt a different way.

Two seams, agreed with the owner on 2026-10-10.

### Seam 1: the families module (node:test)

Pure: a family graph built from two arrays, and questions about families. Covered:

- a couple with children none of whom has children is a bottom family;
- a lone parent with a child is a family, and co-parents with no union are one family;
- a childless couple and a person joined to nobody are not families;
- a family with a child who has a child is not a bottom family, including the mixed case
  where a sibling has none, and that childless sibling is in no bottom family;
- a child's partner does not stop a family being bottom and is not lit;
- a person with children by two partners heads two families;
- order follows where the children stand, the tie rules hold, and moving someone reorders;
- a family keeps its identity when its parents' union is recorded afterwards;
- the family a person is a child of, and none for someone with no recorded parents;
- the note's lines: one per parent with recorded parents, one name or two, none for a parent
  without, no lines at all when neither has;
- who is lit, and the box a family occupies;
- a parentage cycle returns instead of hanging.

### Seam 2: the offline editor harness (Playwright)

The real editor mounted over a stubbed session, with no server and no real tree. Everything
on screen is tested here.

- Wide screen, with the three-generation seed (two bottom families, grandparents on both
  sides): the count before any step; previous locked; next lighting the left family and
  fading everyone else, lines and markers included; the position; next again; next locked at
  the last; previous going back; the note's words for each family, with no line for the
  parent who has no recorded parents; pressing the position after a hand pan framing the
  family again.
- Framing: every member inside the canvas and clear of the bar, the note, the search field
  and the zoom controls; the zoom not past 100%; the viewport changed by a step; the canvas
  re-framed after it changes size and not re-framed once the user has panned; a jump with
  reduced motion emulated.
- Going up: pressing a name lights that family; the position reads "above"; the note
  describes the generation above or is gone; the arrows carry on from the place; the position
  leads back down.
- Selection: a member selected with the family still lit and the note away; a selected
  outsider not faded; a reading taking the fade over and giving it back; an arrow letting go
  of the selected person.
- Ending: the clicks on the empty canvas in their order; Escape; the place kept afterwards.
- Keyboard: Right and Left stepping; nothing happening from inside the search box, from a
  field in a person's entry, or with a modifier held; a clicked person's box not moving on
  screen or in the committed positions; Tab, Enter and Space on the arrows and the names.
- Picking: the arrows and the note absent while a relative is picked, and the family lit
  again afterwards.
- Collaborators, through the harness's existing hook that changes parentage from the page: a
  grandchild recorded under the focused family changes the count; the focused family's only
  child unlinked ends the focus and puts everyone back.
- A viewer: arrows, note and keys in full, and no ＋ Person.
- The single-person seed: ＋ Person alone in the bar, and no ⤢ Fit or ↺ anywhere in it.
- The seed where one person has children by a partner and a child alone: two stops that share
  a parent.
- The phone shell: the bar on the canvas with arrows and no ＋ Person; at 390px the bar and the
  note inside the canvas and clear of the zoom controls; a long name never cut short, its
  sentence running on to another line; an arrow leaving the sheet as it was; the family whole in the canvas above
  the sheet.
- **A touch spec is added** in the project that runs the touch specs, selected by file name:
  a tap on an arrow steps; a tap on a name goes up; neither pans the canvas, ends the focus,
  nor opens or closes the sheet; a finger that lands on the bar and slides does not drag the
  canvas; an arrow takes a press 44px tall.
- **One new harness seed is likely.** No existing seed has a mixed family (a sibling with
  children beside one without), three or more bottom families, or a bottom family too wide
  for a phone at the hand-zoom floor. One seed can hold all three.
- **The read-only spec changes.** It asserts ⤢ Fit in the bar for a viewer today. That
  assertion gives way to the arrows.
- No spec for this feature reaches the server. None may open an existing tree.

### What is not tested, and why

- How long the animation takes. Only that the canvas arrives, and that reduced motion skips it.
- The session and the server. Neither changes.

### Prior art

- The highlight module's unit tests, for a pure reading over a graph built from two arrays.
- The highlight spec, for the faded-names helper, rectangles read in one evaluation, the
  settled-layout wait and the collaborator hook.
- The person-search spec, for reading the viewport's transform, polling a move that animates,
  and the keyboard guards around the search box.
- The read-only spec, for a viewer getting a control but no editing affordances.
- The mobile highlight and mobile pan specs, for taps, a slide that must not pan, and the
  44px press band.

### Running them

- Pass the line reporter. The configured reporter serves a report and blocks when a test fails.
- Playwright reuses the developer's running dev server. A failure straight after a file was
  saved is probably a hot reload resetting the page mid-test: wait a moment and run again
  before believing it.
- The touch project lays the harness out 980px wide and scales it down, because the harness
  page sets no viewport. So every "fits a 390px phone" check belongs in the desktop project,
  using the phone-shell flag and a 390px viewport.
- Take a baseline of the whole offline suite before starting, and judge a suspected regression
  by reverting the change.

## Out of Scope

- Stops at families that are not bottom families, and any way to reach a childless sibling or
  a childless couple with the arrows.
- Lighting a child's partner as part of a family.
- Wrap-around from the last family to the first.
- Going down by pressing a child's name, and Up or Down keys for climbing.
- Swiping the canvas to change family.
- Starting a tree already focused on a family, a link to a family, or remembering the place
  across a reload.
- Showing one person's browsing to collaborators.
- Removing the fit button from the zoom controls, or changing what it does.
- Moving ＋ Person out of the bar, or adding it to the phone's bar.
- A new home for undo, a keyboard shortcut for it, or removing it from the session.
- Putting the phone sheet away when an arrow is pressed.
- Any change to auto-layout, the highlight readings, search, or the selected-person
  re-centring on a phone.

## Further Notes

- **Decided by the owner on 2026-10-10:**
  - Only bottom families are stops. The alternatives offered and not taken were also stopping
    at a family with at least one childless child, and stopping at every family.
  - ＋ Person stays in the bar "for now", because a tree with nobody in it would otherwise
    leave an editor with nothing to press.
  - ⤢ Fit leaves the bar: family focus is meant to replace it there. The fit button in the
    zoom controls stays.
  - ↺ leaves the bar and gets no new home. The owner was told it is Undo and the app's only
    undo control before choosing this.
  - Pressing a name in the note goes up to that family. Opening the person, and only bringing
    them into view, were offered and not taken.
  - The two test seams.
- **Decided while writing this spec and not put to the owner.** Each is a judgement and can be
  overturned without disturbing the rest: the order rule and its ties; the
  phone's bar holding the arrows alone; the position being pressable; the zoom limits; a
  child's partner not being lit; the family staying lit under a selection while the note goes
  away; a focus move letting go of the selected person; a click on the empty canvas and Escape
  ending the focus while keeping the place; the note standing above the bar and not beside the
  parents on the canvas; the wording "N families", "2 of 5" and "above 2 of 5"; turning the
  canvas library's arrow-key nudge off.
- **What bottom-only costs.** A childless brother or sister of someone with children is never
  lit by an arrow, and neither is a married couple with no children. They are lit only when
  their parents' family is reached by going up. The owner chose this knowingly.
- **Undo.** With ↺ gone a mistaken edit cannot be taken back from the app. Deleted people and
  relationships are still recoverable from the event log by whoever maintains the server, as
  the repository's working notes describe. That is a repair by hand and not something a
  relative can do.
- **Past the hand-zoom floor.** A family framed further out than a pinch can go will jump in
  to the floor the moment the user pinches or scrolls. That is accepted. A family that wide
  has names too small to read at any zoom that shows all of it, and the fade is what makes it
  legible as a shape.
- **Known limit on a phone.** With the sheet at its tallest the canvas is barely taller than a
  person box, and the bar, the highlight toolbar and a selected person share it. The note is
  put away while someone is selected partly for this reason. Check a phone-sized shell with a
  long entry open before calling the work done, and raise it with the owner if the bar covers
  the selected person for an entry of ordinary length.
- **"Tool tip" means a note that stays.** The request's tool tip has names to press, so it
  cannot be something that appears on hover: a phone has no hover.
- **The earlier specs still read correctly** except in one place: the highlight toolbar spec
  says the toolbar must stay clear of "the command bar". That stays true of the bar with
  arrows in it.
- **There is no issue tracker.** This file is the issue, and `ready-for-agent` in its front
  matter is the triage label.
