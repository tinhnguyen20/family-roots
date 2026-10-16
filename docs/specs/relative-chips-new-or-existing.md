---
title: New or existing person from the ＋ parent and ＋ child chips
labels: [ready-for-agent]
created: 2026-10-10
---

## Problem Statement

When I select a person on the canvas, the chips around them (＋ parent, ＋ child, ＋ partner,
＋ sibling) always add a brand-new person. But a family is entered from several directions, so
the parent or child I want to record is very often already on the canvas.

Today the only way to join two people who are both already there is the Parents section of the
details panel, which offers a dropdown of everyone in the tree. There is no way at all to say
that someone already on the canvas is the selected person's child. So I end up minting a
duplicate and deleting it, or leaving the relationship unrecorded.

Two smaller things get in the way as well:

- ＋ parent is still offered for a person who already has two recorded parents. Pressing it
  does nothing, and nothing says why.
- A new parent or child lands 200px above or below the selected person. Generation lines are
  169px apart, so the new person sits off the line of the generation they belong to.

## Solution

- **＋ parent is not offered** for a person who already has two recorded parents.
- **Pressing ＋ parent or ＋ child no longer adds anyone.** That chip is replaced, in the same
  place, by two options: **new** and **existing**.
- **New** adds a new person, recorded as that relative, standing on the generation line above
  (a parent) or below (a child).
- **Existing** puts the keyboard in the search box. Picking a result records that person as the
  parent or child. So does clicking a person on the canvas.
- While an existing person is being chosen, the canvas says what it is waiting for, fades the
  people who cannot be picked, and offers a way to cancel.
- On a phone the same thing happens through the sheet: its search box and the list of people
  beneath it.

＋ partner and ＋ sibling are unchanged.

## User Stories

### No third parent

1. As someone editing a tree, I want ＋ parent to be absent for a person who already has two
   recorded parents, so that I am not offered something that cannot happen.
2. As someone editing a tree, I want ＋ parent to come back as soon as one of the two parents
   is unrecorded, so that I can replace a parent who was recorded wrongly.
3. As someone editing a tree, I want ＋ parent to disappear when a collaborator records a
   second parent for the person I have selected, so that what I am offered matches the tree as
   it is now.
4. As someone editing a tree, I want the other chips to stay exactly where they are when
   ＋ parent is absent, so that the controls I do have do not move.
5. As a relative on a phone, I want ＋ parent in the sheet's relationship grid to follow the
   same rule, so that the phone and the canvas never disagree about what is allowed. *(No longer applies: the sheet's relationship grid was removed on 2026-10-10.)*

### Choosing between new and existing

6. As someone editing a tree, I want pressing ＋ parent to show "new" and "existing" where the
   chip was, so that I can say whether the parent is already on the canvas.
7. As someone editing a tree, I want pressing ＋ child to show the same two options where that
   chip was, so that I can say the same about a child.
8. As someone editing a tree, I want pressing ＋ parent or ＋ child to record nothing by itself,
   so that a stray press no longer adds a person I then have to remove.
9. As someone editing a tree, I want only one pair of options open at a time, so that pressing
   ＋ child while the parent options are open swaps one for the other.
10. As someone editing a tree, I want Escape or a click on the empty canvas to put the chip
    back, so that I can change my mind without recording anything.
11. As someone editing a tree, I want an empty-canvas click that closes the options to leave
    my person selected, so that backing out does not cost me my place.
12. As someone editing a tree, I want the options to close when I select a different person,
    so that a half-made choice does not follow me to someone else.
13. As someone using a keyboard, I want to reach "new" and "existing" with Tab and press them
    with Enter or Space, so that the choice does not need a mouse.
14. As someone using a screen reader, I want each option to say which relative it is about and
    for whom, so that "new" is not ambiguous once the ＋ parent label has gone.
15. As someone editing a tree with one person in it, I want "existing" to be shown locked when
    nobody on the canvas could be that relative, so that it reads as a later step and not as
    something broken.
16. As someone editing a tree, I want ＋ partner and ＋ sibling to keep acting in one press, so
    that what already worked has not slowed down.

### New

17. As someone editing a tree, I want "new" under ＋ parent to add a person on the generation
    line above the selected person, recorded as their parent, so that they stand in the row
    they belong to.
18. As someone editing a tree, I want "new" under ＋ child to add a person on the generation
    line below, recorded as their child, so that the same is true downwards.
19. As someone editing a tree, I want the new person to be selected with their name ready to
    type, so that I can name them straight away, as today.
20. As someone editing a tree, I want a new parent for someone in the top generation to land
    one generation gap above them, so that a new generation starts where its line will be.
21. As someone editing a tree, I want a new child for someone in the bottom generation to land
    one generation gap below them, so that the same holds at the foot of the tree.
22. As someone editing a tree, I want the new person to land on the generation line even when
    I have dragged the selected person off their own line, so that one stray drag does not
    pull a whole branch out of line.
23. As someone editing a tree, I want a new person to move sideways along the line when the
    spot is taken, so that they neither cover someone nor leave the line.
24. As someone editing a tree, I want a new child to be recorded under both partners when the
    selected person has exactly one, and under the selected person alone when they have more
    than one, so that the existing rule about never guessing a couple still holds.
25. As someone editing a tree, I want a parent or child added from the details panel to land
    on the generation line too, so that where a person lands does not depend on which control
    added them.
26. As someone editing a tree, I want the placement to be the same whether or not I have
    generation guides switched on, so that hiding the lines does not change the tree.
27. As someone editing a tree, I want undo to remove a person I just added this way, so that a
    mistake costs one press.

### Existing: starting to choose

28. As someone editing a tree, I want pressing "existing" to put my keyboard in the search
    box, so that I can start typing a name at once.
29. As someone editing a tree, I want the canvas to say what it is waiting for, naming the
    selected person and the relative, so that I know what my next click will do.
30. As someone editing a tree, I want the search box itself to say what it is being asked, so
    that I do not mistake it for an ordinary search.
31. As someone editing a tree, I want the selected person to stay selected, ring and all, so
    that I can see whose relative I am choosing.
32. As someone editing a tree, I want the people who cannot be picked to fade and the people
    who can to stay at full strength, so that I can see my options on the canvas.
33. As someone editing a tree, I want a visible way to cancel, so that I am never stuck
    choosing.

### Existing: answering through search

34. As someone editing a tree, I want the search to find people exactly as it does today, by
    name or nickname, without diacritics and through near-misses, so that there is one search
    to learn.
35. As someone editing a tree, I want only the people who could be picked to be offered, so
    that I am not shown answers that would be refused.
36. As someone editing a tree, I want the empty box to offer the people I recently viewed who
    could be picked, so that the person I was just looking at is one press away.
37. As someone editing a tree, I want the arrow keys and Enter to pick a result, so that the
    whole thing can be done from the keyboard.
38. As someone editing a tree, I want clicking a result to pick it, so that the mouse works
    as well.
39. As someone editing a tree, I want picking a result to record the relationship instead of
    opening that person, so that the search answers the question I asked.
40. As someone editing a tree, I want the box to clear and the choosing to end once the
    relationship is recorded, so that the canvas is back to normal.
41. As someone editing a tree, I want the person I started from to still be selected
    afterwards, so that I can see their new line and carry on with them.
42. As someone editing a tree, I want the view to stay where it is after a pick, so that
    choosing someone far away does not carry me off.
43. As someone editing a tree, I want Escape to clear what I typed first and cancel the
    choosing second, so that it behaves as Escape in the search box already does.
44. As someone editing a tree, I want a query that matches nobody who could be picked to say
    so, so that I am not left looking at an empty panel.
45. As someone editing a tree, I want / and Cmd+K to bring the keyboard back to the search box
    without ending the choosing, so that I can go back to typing after looking at the canvas.

### Existing: answering by clicking the canvas

46. As someone editing a tree, I want clicking another person on the canvas to record them as
    the parent or child, so that I can point at someone I can already see.
47. As someone editing a tree, I want clicking from the search box onto the canvas not to end
    the choosing, so that reaching for the mouse does not cancel what I am doing.
48. As someone editing a tree, I want a click on a faded person to record nothing and tell me
    why, so that a refusal is never silent.
49. As someone editing a tree, I want a click on a faded person to leave me still choosing, so
    that one wrong click does not make me start again.
50. As someone editing a tree, I want a click on the empty canvas to cancel the choosing and
    keep my person selected, so that backing out is one click and costs nothing else.
51. As someone editing a tree, I want dragging a person or panning the canvas to neither pick
    anyone nor cancel, so that I can bring the right person into view first.

### Who can be picked

52. As someone editing a tree, I want a person not to be offered as their own parent or child,
    so that the tree cannot say something absurd.
53. As someone editing a tree, I want someone already recorded as that relative not to be
    offered again, so that a relationship is never recorded twice.
54. As someone choosing a parent, I want nobody at or below the selected person to be offered,
    so that ancestry cannot loop.
55. As someone choosing a child, I want nobody above the selected person to be offered, so
    that ancestry cannot loop from the other direction.
56. As someone choosing a child, I want a person who already has two recorded parents not to
    be offered, so that I am not led to a third parent by the back door.
57. As someone choosing a child, I want only the selected person recorded as the parent, even
    when they have exactly one partner, so that the product does not guess a second parent
    for someone who may already have their own.
58. As someone editing a tree, I want a child whose two recorded parents are a couple to hang
    from that couple's marker, so that linking the second parent draws what I expect.
59. As someone editing a tree, I want undo to take back a link I just made and leave both
    people on the canvas, so that undoing a link never removes a person.
60. As someone editing a tree, I want to be told when a link could not be saved, with no line
    left behind, so that the canvas never shows a relationship the tree does not have.

### Other people editing at the same time

61. As someone editing a shared tree, I want the choosing to end quietly if a collaborator
    removes the person I started from, so that I am not left choosing a relative for nobody.
62. As someone editing a shared tree, I want a person a collaborator has just made
    unpickable to fade and drop out of the results, so that what I see is current.
63. As someone editing a shared tree, I want the choosing of a parent to end if a collaborator
    records the second parent first, so that I cannot add a third.
64. As someone editing a shared tree, I want a person a collaborator has just added to be
    pickable at once, so that two of us can work on the same branch.

### Safety and roles

65. As someone editing a tree, I want Delete and Backspace to remove nobody while I am
    choosing, so that a key meant for the search box can never delete a person.
66. As a viewer, I want to see no chips, no options and no way into choosing, so that I am
    offered only what my role allows.
67. As someone who had a highlight on, I want the fading for choosing to take over while I
    choose and my highlight to be back afterwards, so that the two readings do not fight.

### On a phone

68. As a relative on a phone, I want the chips to offer the same new and existing options, so
    that the canvas works the same in my hand.
69. As a relative on a phone, I want ＋ parent and ＋ child in the sheet's relationship grid to
    offer the same two options, so that both ways in behave alike. *(No longer applies: the sheet's relationship grid was removed on 2026-10-10.)*
70. As a relative on a phone, I want "existing" to bring up the sheet's search box with the
    keyboard open and the people who could be picked listed beneath it, so that I can type or
    scroll.
71. As a relative on a phone, I want tapping a person in that list to record them, so that
    the list answers the question.
72. As a relative on a phone, I want tapping a person on the canvas to record them instead of
    opening them, so that pointing works on a phone too.
73. As a relative on a phone, I want a cancel I can tap, so that I do not need an Escape key.
74. As a relative on a phone, I want the sheet to return to the selected person's details once
    the relationship is recorded, so that I can see the result.

## Implementation Decisions

### Vocabulary

- **Chips** are the controls around a selected person, as the design system names them.
- **The choice** is the pair "new" / "existing" that stands in for ＋ parent or ＋ child.
- **Picking** is the state in which the editor is waiting for an existing person to be named
  as the selected person's parent or child.
- **Candidacy** is whether a given person may be picked, and if not, why.

### Where the behaviour applies

- The chips on the canvas, in both the desktop and phone shells.
- ＋ parent and ＋ child in the phone sheet's relationship grid. *(The grid was removed from
  the app on 2026-10-10 by the details-panel work, after this was built. The chips are now
  the only place the question is asked, on a phone as on a wide screen.)*
- The Parents and Descendants sections of the details panel keep their interaction. They
  change in two ways only: a person they add lands on the generation line, and the Parents
  section's list of people who could be a parent comes from the candidacy module.

### No server, schema or wire change

- Recording an existing person as a child needs no new Tree session command. It is the
  existing "record a parent" command with the picked person as the child and the selected
  person as the parent.
- That command already declines a person as their own parent, a duplicate, a loop in ancestry
  and a third parent. It already records its own undo and already reports a failed save.
- The server stores parentage without checking it today. That stays as it is.

### The React adapter over the session

- It gains one operation: record the selected person as the parent of a named person. Today
  it can only record a named person as the parent of the selected one.
- The editor harness's stubbed adapter grows the same operation and writes it to the actions
  readout, as it does for every other relationship command.

### Candidacy (new pure module)

- Plain TypeScript over the family graph: no React, no session, no fetch.
- Asked with the graph, the selected person, the relative being chosen (parent or child) and
  a candidate, it answers either "may be picked" or one reason why not.
- Reasons when choosing a parent: the candidate is the selected person; is already their
  parent; is at or below them.
- Reasons when choosing a child: the candidate is the selected person; is already their
  child; is above them; already has two recorded parents.
- It also answers two questions about the selected person alone: whether a parent may be
  added at all (fewer than two recorded), and whether anybody in the tree could be picked for
  a given relative.
- Every surface asks this one module: which chips to show, whether "existing" is locked,
  which people fade, which search results are offered, what a refused click says, and the
  Parents section's dropdown. The rule the session enforces and the rule the interface offers
  cannot then drift apart.

### The choice and picking are canvas chrome

- They live with the editor's other canvas-local state (the query, whether search has focus,
  whether the sidebar is open). They are not part of the tree, not part of the adapter's
  state, and never sent to anyone.
- Three states: nothing open; the choice open for one relative; picking for one relative.
- Pressing ＋ parent or ＋ child opens the choice. "New" runs the add and closes it.
  "Existing" starts picking.
- Everything returns to nothing-open when: a relationship is recorded; the user cancels; the
  selection changes; the selected person leaves the tree; or the relative can no longer be
  added (a second parent arrived).
- The reset on a change of selection happens during render, the way the sidebar already
  answers a new selection, and not in an effect.

### The person box stays presentational

- It is told which chips to show, whether a choice is open and for which relative, and
  whether "existing" is locked. It reports presses. It decides nothing.
- The data each box receives is built in the one place that already builds it, which grows to
  carry those values.
- The fade used while picking is the existing dimmed look. While picking, the set of people
  left at full strength is the selected person plus everyone who may be picked, and it takes
  precedence over a highlight reading without clearing it.

### One way to pick

- A search result chosen with Enter or a click, a row in the phone's list, and a click on a
  person on the canvas all go through one function in the editor.
- When picking, it asks candidacy. If the person may be picked it records the relationship
  and ends picking. If not it records nothing, stays picking and shows the reason.
- When not picking, it does what it does today: opens the person and centres on them.
- After a recorded relationship the selection does not move and the view does not move.

### Search

- The search panel stays a drawing of values handed to it. It gains the text that says what
  it is being asked, and a way to tell the editor that Escape was pressed on an empty box.
- Matching and ranking are untouched. While picking, the editor keeps only candidates who may
  be picked, before the cap is applied, so the "N more" count is a count of pickable people.
- Recently viewed people are filtered the same way.
- Losing focus does not end picking. Escape on an empty box does.

### Clicking the empty canvas

- With a choice open or while picking, the first click on the empty canvas closes that and
  keeps the selection. A click with nothing open deselects, as today.

### Delete shortcut

- The keyboard shortcut that removes the selected person is switched off while picking,
  wherever the focus is.

### Saying what is happening

- On desktop the note in the corner of the canvas carries the instruction while picking, in
  place of the highlight options: who and which relative, that a click or a search will
  answer, and a cancel control. A refusal's reason appears in the same note.
- On a phone the same instruction and cancel sit in the sheet above the search box.
- Visual language follows the design system: dashed gold for anything provisional, the
  existing fade for what is out of focus, the Locked treatment for an "existing" that has
  nobody to offer, pills for the two options.
- The two options are labelled "new" and "existing". Their accessible names carry the
  relative and the person. Together they must fit where the chip stood without covering the
  ⌫ chip.
- The design system's Chips entry is updated to describe the choice.

### Where a new parent or child lands

- This is a Tree session rule, so every control that mints a parent or child gets it: the
  chips, the phone grid, and the details panel's Parents and Descendants sections.
- The fixed 200px generation offset is retired for parents and children. The target is the
  generation line one row above (parent) or below (child) the line the selected person is
  standing on, with the new box centred on it.
- "The line" is the grid the generation guides draw: a fixed gap, anchored by the tree's
  structure. The session reads the same derivation the guides use.
- The grid carries on past either end of the tree, so a parent for someone on the first line
  lands one gap above it.
- Which line the selected person is on is read off where they stand: the grid line nearest
  to them. Left less than half a gap off their line, they are still on it, so a stray drag
  changes nothing. Moved further than that, they are in the row they were moved to.
  *(Amended 2026-10-10, during implementation review. The first version read the row off the
  layout's ranks, "not their current position". That put a child above its own parent for
  anyone free-standing, whom the layout ranks in the first generation wherever they were
  put, and for anyone dragged well down the canvas.)*
- A child added to a couple goes on the line below the lower-standing of the two,
  horizontally between them as today. The chip's child counts as the couple's when it
  records the sole partner as co-parent, and keeps its place under the selected person.
- Horizontal position is otherwise as today. If the spot is taken the new person moves
  sideways along the line until clear, and never off it.
- A free-standing ＋ Person, a partner and a sibling keep today's placement.

### Permissions

- No new permission. Chips still need both editing a person and editing relationships. The
  phone grid still needs editing relationships. The session still gates every command.

## Testing Decisions

### What a good test is here

- It asserts what a person can see and what the tree was asked to do: which controls are on
  screen, where the keyboard is, which command was recorded and about whom, where a new
  person stands.
- It does not assert how the choice is stored, which hook holds it, or a class name that
  carries no meaning for the user.
- It survives the choice being rebuilt a different way.

### Seam 1: the offline editor harness (Playwright)

The real editor mounted over a stubbed session, which writes every command it is asked for
to a readout. Everything about the chips, the choice, picking, search and clicks is tested
here. No server is involved.

- Covered: ＋ parent absent at two parents and present below that; the choice replacing the
  chip; one choice at a time; cancelling; "new" recording an add; "existing" moving focus to
  the search box; a search pick and a canvas click each recording the right command about
  the right two people; a faded person's click recording nothing; Escape's two steps;
  selection unchanged after a pick; Delete removing nobody while picking; a viewer getting
  none of it; the phone sheet's version of each.
- The family fixture already has every shape needed: a person with two parents, one with one
  parent, one with two partnerships, and one unrelated. The crowd fixture serves search, the
  single-person default serves the locked "existing", and the viewer and mobile flags serve
  those two shells.
- Harness changes are small: record the new adapter operation, and under the existing
  "apply" flag also apply a recorded parentage, so a spec can watch ＋ parent disappear once
  a second parent is linked.
- Phone specs go in the project that already runs the touch specs, selected by file name.
- Two existing specs press ＋ child and expect an immediate add: the junction-line spec
  (offline) and the canvas-sync spec (server-backed). Both go through "new". The canvas-sync
  spec keeps creating and deleting its own scratch tree and must never open an existing one.
- Prior art: the parents and descendants specs (a control pressed, the readout asserted), the
  person-search spec (focus, keyboard, ranking against the crowd fixture), the read-only spec
  (a viewer gets no chips), the mobile-search spec (the sheet's search), the highlight spec
  (fading).

### Seam 2: the Tree session over its in-memory transport (node:test)

Where a new person lands is session behaviour and is tested where the session's other
placement rules are.

- Covered: a new parent on the line above; a new child on the line below; the top and bottom
  generations; a selected person dragged a little off their line, a long way off it, and
  related to nobody; an occupied spot moving the new person sideways and not off the line; a
  couple's child below the couple, including a couple standing on different rows; the same
  placement from the panel's commands; undo.
- Linking an existing child needs no new session test: it is the existing "record a parent"
  command, and its refusals and undo are already pinned.
- Prior art: the existing session tests for a child placed below a couple, for ＋ parent
  refusing a third parent, and for recording someone already on the canvas as a parent.

### Seam 3: the candidacy module (node:test)

A pure function, tested as a table over small hand-built graphs.

- Covered: every reason, for both relatives; the boundary cases (the selected person, a
  direct parent, a grandchild, a grandparent, a candidate with one parent and with two); the
  two questions about the selected person alone.
- Prior art: the highlight module's tests and the family graph's tests, which build a small
  graph and ask one question of it.

### Running them

- Unit tests, the test type-check, and Playwright per spec and per project.
- At last check (2026-09-29) about a dozen Playwright specs were already failing, in the
  mobile-search, junctions and person-search files, along with a number of lint errors. Two
  of those files are prior art here. Take a baseline before starting, and judge a suspected
  regression by reverting the change, not by assuming.

## Out of Scope

- "Existing" for ＋ partner and ＋ sibling. A partner already on the canvas can be linked from
  the details panel today.
- Adding "existing child" to the Descendants section of the details panel, or changing the
  Parents section's dropdown into a search.
- Asking which couple an existing child belongs to, or inferring a second parent for them.
- Changing what "new" under ＋ child records: it still adds the sole partner as co-parent and
  nobody when there are several.
- Raising the limit of two recorded parents, or modelling step-parents.
- Checking parentage rules on the server.
- Moving an existing person onto the right generation line after they are linked. They stay
  where they are; auto-layout is the tool for that.
- Placement of a free-standing new person, a partner or a sibling.
- Picking several people in one go, or drawing a line between two people by dragging.
- New roles or permissions.

## Further Notes

- **Why an existing child gets one parent.** Decided by the owner on 2026-10-10. A person
  already on the canvas may already have a parent of their own, and the product's rule is
  never to guess a family fact. The second parent is recorded the same way, from either
  person. This is deliberately different from "new", where there is nothing to contradict.
- **Why placement changed.** Decided by the owner on 2026-10-10: on the line, everywhere a
  parent or child is minted. Before this, a new parent or child stood 200px from the selected
  person while the lines are 169px apart.
- **The grid re-derives after every change.** Generations come from the layout's ranks, so
  adding a parent above the top generation renumbers them. The placement rule is defined
  against the grid as it stands when the command runs; in a tree made of unconnected
  families the lines may re-anchor afterwards.
- **Placement follows where people stand (amended 2026-10-10).** A new parent or child is
  always on a grid line, and always on the far side of the person it was added to. The
  price is that a second parent for someone who was dragged two rows down lands one row
  above them, not on the first parent's row. Auto-layout puts that right.
- **A linked person is not moved.** Recording an existing person as a parent can leave them
  standing below their child until the tree is laid out again.
- **Phone is in scope because the product says so.** The phone is the main device, and the
  chips are drawn on it today.
- **The sheet's relationship grid is gone (2026-10-10).** It was built as specified and then
  removed with the "Define a relationship" button by the details-panel work. Stories 5 and
  69, and every mention of the grid above, describe something the app no longer has.
- **Collaboration.** Candidacy is asked again on every render and the session has the last
  word, so a pick that became invalid a moment ago is declined and nothing is drawn.
- **There is no issue tracker.** This file is the issue, and `ready-for-agent` in its front
  matter is the triage label.
