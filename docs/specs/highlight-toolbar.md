---
title: Highlight toolbar on the canvas
labels: [ready-for-agent]
created: 2026-10-10
---

## Problem Statement

When I select a person I can light up their immediate family, or one side of their family, and
everyone else on the canvas fades. That is a way of reading the canvas, but on a phone the
buttons for it are not on the canvas. They sit in the sheet, underneath the person's entry.

So to press one I must have the sheet open, and the open sheet covers most of the canvas I am
trying to read. I press, put the sheet away to see what happened, and open it again to try
another reading or to turn it off. When the entry is long I have to scroll to reach the buttons
at all.

On a wide screen the same options are already on the canvas, but as a note in the corner: a
title, a column of up to three options, and a "show everyone" line. That is more of the canvas
than three toggles need, and it looks nothing like what the phone has.

## Solution

- The highlight options become a **highlight toolbar**: one row of toggle buttons pinned to the
  top-right corner of the canvas. It is the same control on a phone and on a wide screen.
- It is on screen whenever a person is selected, whether the sheet is open or put away. With
  nobody selected it is gone and takes no room.
- It is one row and nothing else. There is no title and no "show everyone" line. The option
  that is on is filled gold, and pressing it again puts everyone back.
- The person's entry no longer carries highlight options.
- What each reading lights up does not change.

## User Stories

### Where the toolbar is

1. As a relative on a phone, I want the highlight options on the canvas instead of under the
   person's entry, so that I can press one while looking at the people it lights up.
2. As a relative on a phone, I want the toolbar to stay on the canvas when I put the sheet
   away, so that I can change the reading with the whole canvas in view.
3. As a relative on a phone, I want to reach the highlight options without scrolling a long
   entry, so that they are one tap away however much is recorded about a person.
4. As a relative on a phone, I want the person's entry to hold only what is recorded about the
   person, so that the sheet is shorter and covers less of the canvas.
5. As someone on a wide screen, I want the same toolbar in the same corner as on a phone, so
   that there is one control to learn.
6. As someone reading a tree, I want the toolbar to stay in its corner while I pan and zoom,
   so that it is always where I last pressed it.
7. As someone reading a tree, I want the toolbar gone when nobody is selected, so that it
   takes no room when it has nothing to offer.
8. As someone on a wide screen, I want the hint about how to use the canvas back in that
   corner when nobody is selected, so that the hint I have today is not lost.
9. As someone reading a tree, I want the toolbar to appear however I selected the person (a
   click on the canvas, a search result, a row in the phone's list of people, a name inside
   another person's entry), so that it does not depend on how I got there.
10. As a relative on a phone, I want the toolbar to stay where it is when the sheet rises or
    is put away, so that it does not move under my thumb.

### Taking little room

11. As someone reading a tree, I want the options in a single row, so that the toolbar costs
    the canvas one line.
12. As someone reading a tree, I want no title on the toolbar, so that the row is only the
    things I can press. The ring round the selected person already says whose relatives
    they are.
13. As someone reading a tree, I want no separate "show everyone" line, so that the row is not
    a second line taller whenever a reading is on.
14. As someone on a wide screen, I want the toolbar no taller than the search field it shares
    the top of the canvas with, so that the top edge reads as one line of controls.
15. As a relative on a phone, I want all the options to fit in one row across a phone held
    upright, so that nothing wraps or is pushed off the screen.
16. As someone whose parents are labelled by name, I want a long name cut short with an
    ellipsis, so that one long name does not widen the toolbar or wrap it.
17. As someone looking at a shortened label, I want to be able to read it in full, so that I
    know which parent's side it is.
18. As someone on a wide screen with the sidebar open in a narrow window, I want the toolbar
    and the search field never to overlap, so that I can use both.
19. As someone on a wide screen, I want the toolbar to stay clear of the command bar and the
    zoom controls, so that the canvas's corners still do not fight.

### Using it

20. As someone reading a tree, I want pressing an option to light up the same people it does
    today, so that the move changes where the control is and not what it means.
21. As someone reading a tree, I want the option that is on to be filled gold, so that I can
    see which reading the canvas is showing.
22. As someone reading a tree, I want pressing the option that is on to put everyone back, so
    that the control that turned a reading on is the one that turns it off.
23. As someone reading a tree, I want pressing a different option to switch readings in one
    press, so that comparing two sides of a family does not mean turning one off first.
24. As someone reading a tree, I want the options to be called what they are called today
    ("Immediate family", "Mom's side", "Dad's side", or a parent's name where their sex is
    not recorded or both share one), so that nothing has been renamed under me.
25. As someone reading a tree, I want a person with no recorded parents to be offered
    "Immediate family" alone, so that I am not offered a side that does not exist.
26. As someone reading a tree, I want pressing an option to leave the canvas where it is, so
    that the press does not pan, zoom or deselect anything.
27. As a relative on a phone, I want tapping an option to leave the sheet as it was, open or
    put away, so that a tap on the toolbar only changes the reading.
28. As a relative on a phone, I want a finger that lands on the toolbar and slides not to
    drag the canvas, so that a clumsy tap does not move the tree.
29. As someone reading a tree, I want selecting another person to clear the reading and show
    that person's options, so that a reading never carries over to someone it was not chosen
    for.
30. As someone reading a tree, I want a click on the empty canvas to let go of the person, put
    everyone back and take the toolbar away, so that one click returns the canvas to plain.
31. As a relative on a phone, I want closing a person's entry with its ✕ to do the same, so
    that both ways of letting go of a person agree.
32. As a relative on a phone, I want putting the sheet away with its handle to keep the
    person selected, the reading on and the toolbar up, so that hiding the entry is not the
    same as letting go of the person.
33. As someone reading a tree, I want the lines and couple markers between faded people to
    fade with them as they do today, so that the reading still looks whole.
34. As someone reading a tree, I want a reading to stay on while I pan, zoom and drag people,
    so that I can follow a side of the family across the canvas.

### Keyboard and screen reader

35. As someone using a keyboard, I want to reach each option with Tab and press it with Enter
    or Space, so that the toolbar does not need a mouse.
36. As someone using a keyboard, I want the option that has focus to carry the same dashed
    gold ring as every other control, so that I can see where I am.
37. As someone using a screen reader, I want the toolbar announced as highlighting around the
    selected person by name, so that losing the visible title costs me nothing.
38. As someone using a screen reader, I want each option to say whether it is on, so that I
    can tell the reading without seeing the gold.
39. As someone using a screen reader, I want a shortened label read out in full, so that an
    ellipsis is never what I hear.

### Readers

40. As a viewer, I want the toolbar in full on a phone and on a wide screen, so that reading
    a tree I may not edit is as good as reading one I may.
41. As a viewer, I want still to see no chips and no editing controls, so that I am offered
    only what my role allows.

### While a relative is being picked

42. As someone choosing an existing person as a parent or child, I want the toolbar away
    until I have finished, so that the canvas is asking me one thing at a time.
43. As someone on a wide screen, I want the note that says what the canvas is waiting for to
    take that corner as it does today, so that picking is unchanged.
44. As someone who had a reading on before picking, I want the toolbar back with that reading
    still on once I pick or cancel, so that picking does not cost me my place.
45. As someone picking on a phone, I want the note above the search box to look and behave as
    it does today, so that moving the highlight options has changed nothing else.

### Other people editing at the same time

46. As someone reading a shared tree, I want a new side to appear in the toolbar when a
    collaborator records a parent for the selected person, so that the options are current.
47. As someone reading a shared tree, I want the reading to end and everyone to come back
    when a collaborator unrecords the parent whose side I have on, so that the canvas never
    fades everyone for a side that no longer exists.
48. As someone reading a shared tree, I want an option's words to follow a collaborator's
    change to that parent's name or sex, so that the label is never stale.
49. As someone reading a shared tree, I want the toolbar to go when a collaborator removes
    the person I have selected, so that it never offers readings about nobody.
50. As someone reading a shared tree, I want my reading to stay mine (not saved, not sent,
    not shown to anyone else), so that looking at the tree changes nothing for the family.

### The notebook's look

51. As the owner, I want the toolbar drawn as a control in the notebook's existing hand (an
    ink outline on paper, gold only for the option that is on), so that it does not read as
    a hint or as a second kind of button.
52. As the owner, I want the design system to describe the toolbar and the corner it stands
    in, so that the next person to add something to the canvas knows the corner is taken.

## Implementation Decisions

### Vocabulary

- The **canvas** is what the request called the workbench.
- The **person's entry** (the details panel, in the sidebar or in the phone's sheet) is what
  the request called the edit person page.
- A **reading** is one way of lighting the canvas around the selected person: their immediate
  family, or one parent's side.
- The **highlight toolbar** is the new control: the row of options, one per reading.
- The **hint note** is the sticky note in the top-right of a wide screen's canvas. The
  **picking note** is what stands there while an existing relative is being chosen.

### Where it applies

- Both shells: the wide layout and the phone layout under 780px. It is one component, drawn
  in one place, with no per-shell variant of its content.

### Placement and presence

- It is pinned to the top-right corner of the canvas, with the gutters the hint note has
  today. It lies over the canvas and is not part of the surface that pans and zooms.
- It is on screen exactly when all three hold: a person is selected; the highlight module
  offers at least one option for them; no relative is being picked.
- On a wide screen three things share that corner, one at a time: the hint note (nobody
  selected), the highlight toolbar (somebody selected), the picking note (picking).
- On a phone the corner is empty with nobody selected, holds the toolbar with somebody
  selected, and is empty while picking, because the picking note leads the sheet there.
- On a phone the toolbar belongs to the canvas and not to the sheet. Whether the sheet is
  open has no bearing on it.
- The sheet no longer draws any highlight options.

### Shape

- One row. It never wraps to a second line.
- Options appear in the order the highlight module gives them: immediate family first, then
  one per recorded parent. There are at most three.
- There is no visible title and no "show everyone" control. Pressing the option that is on
  clears the reading, which is already how the options behave.
- The words on the options are the highlight module's labels, unchanged.
- On a wide screen the row is no taller than the search field.
- On a phone each option's pressable area is at least 44px tall. The drawn row may be
  shorter than the area that takes the press, the way the sheet's grab handle does it.
- The row is as wide as its options and never wider than the canvas less its gutters. When
  it would be, the side options give way: each is cut short with an ellipsis. "Immediate
  family" is always shown in full.
- A shortened option keeps its full label as its accessible name and as its tooltip.

### Sharing the top of a wide canvas with search

- The toolbar is wider than the note it replaces, and the search field's width is capped
  today to leave room for a 200px note. That cap is revisited.
- The requirement: the search field and the toolbar never overlap at any canvas width the
  wide layout can have. The narrowest is about 460px (a 780px window with the sidebar open).
- Where the two cannot share the top line, the toolbar drops to a line of its own directly
  under the search field, still against the right edge. The search field does not move.
- The open list of search results may lie over the toolbar, as it lies over everything else
  on the canvas while it is open.

### Visual language

- It is a control, not a hint. It is drawn with a solid ink outline on paper and the shadow
  of a floating control, with the option words in handwriting.
- The option that is on is filled Highlighter Gold with a Gold Deep border, as the active
  option is today. That is the One Highlighter Rule's "the one that is on".
- It does not use the Gold Wash or a dashed outline. The wash belongs to the hint note alone,
  and dashes mean provisional or pointed-at.
- Lift and press, hover only where the device can hover, and the dashed gold focus ring all
  follow the design system.
- The design system document is updated in the same change: the sentence listing what floats
  in which corner of the canvas, the paragraph on the layout below 780px, the Hint Note entry
  (it no longer turns into the highlight control), and a new entry for the highlight toolbar.

### Component boundaries

- The existing highlight panel component becomes the toolbar. It stays presentational: it is
  handed the selected person's name (for its accessible name), the options and which one is
  on, and it reports presses. It is never handed the graph.
- It stops drawing the hint. The hint note becomes a thing of its own, and the editor decides
  which of the three stands in the corner.
- Its switch between a canvas placement and a sheet placement is removed. There is one
  placement.
- The picking note borrows the highlight note's frame, title and cancel styling today. It is
  given styling of its own before the highlight's is changed. Its look and its behaviour must
  come out of this unchanged, in the corner and in the sheet.
- Each option keeps the hook that names its reading and keeps reporting whether it is
  pressed. Specs outside the highlight spec already find the options by that hook.
- A press on the toolbar must not reach the canvas underneath, by mouse or by finger. The
  guard the note has today is kept and must cover touch.

### What does not change

- The highlight module: who is lit for each reading, which options a person is offered, and
  what they are called.
- Where the reading is held and when it is dropped. It stays one viewer's state in the React
  adapter, cleared whenever the selection moves and never sent or saved.
- The active reading is still matched back against the current options on every render, so a
  side that stops existing ends the reading instead of fading everyone.
- The fade itself, on people, lines and couple markers.
- Picking taking over the fade without clearing the reading.
- Permissions. Highlighting is a way of looking, so every role gets the toolbar in full.
- The server, the schema, the wire format, the Tree session and its commands. The editor
  harness's stubbed adapter needs no new operation.

### Accessibility

- The toolbar is a named group. Its accessible name says it highlights around the selected
  person, by name, which is what the visible title used to say.
- Each option is a toggle button that reports its pressed state, has a tab stop, and answers
  Enter and Space through the helper every other pressable control uses.

## Testing Decisions

### What a good test is here

- It asserts what a person can see and do: whether the toolbar is on screen, that it is on
  the canvas and not in the sheet, which options it offers and what they are called, which
  one reports itself as on, and who on the canvas is faded.
- It finds the toolbar by its role and name, and the options by the hook that names their
  reading. It does not assert a frame's class name, which component drew it, or where the
  reading is stored.
- Where geometry matters (one row, no overlap) it compares rectangles read in a single
  evaluation of the page. It does not assert pixel values.
- It would survive the toolbar being rebuilt a different way.

### One seam: the offline editor harness (Playwright)

The real editor mounted over a stubbed session, with no server and no real tree. Everything
in this spec is tested here and nowhere else. Agreed with the owner on 2026-10-10.

- **The highlight spec is rewritten against the toolbar.** Its assertions about who is faded
  for each reading are kept exactly as they are. They are the proof that the move changed
  nothing about what a reading means.
- Covered on a wide screen: the hint note with nobody selected and no toolbar; the toolbar in
  place of the hint once someone is selected; the toolbar's accessible name carrying the
  person's name; the options' words; nobody faded until an option is pressed; each reading's
  faded set; lines and markers fading; the pressed option reporting itself as on; pressing it
  again clearing the reading; pressing another option switching in one press; no "show
  everyone" control anywhere; selecting someone else clearing the reading and renaming the
  toolbar; a click on the empty canvas removing the toolbar and bringing the hint back; a
  person with no recorded parents offered one option; a press not moving the viewport;
  keyboard operation with Tab, Enter and Space.
- Covered for a viewer: the toolbar in full, a reading that works, and no chips.
- Covered in the phone shell: the toolbar is on the canvas; the sheet contains no highlight
  options; a reading works; putting the sheet away leaves the person selected, the reading on
  and the toolbar up; closing the entry removes the toolbar and the reading.
- Covered for size: the options share one row; at a 390px-wide phone shell the row fits
  inside the canvas; on a wide screen the row is no taller than the search field and does not
  overlap it, at a comfortable width and at the narrowest canvas the wide layout allows; a
  long name is cut short and its accessible name is still the full label.
- Covered for picking: the toolbar is absent while a relative is being picked and back with
  its reading on afterwards. The existing test for picking with a highlight on is extended to
  say so. The picking note's own specs must pass untouched.
- **A touch spec is added** in the project that runs the touch specs, selected by file name:
  a tap on an option lights the reading, and neither pans the canvas, nor deselects the
  person, nor opens or closes the sheet.
- The three-generation seed with every sex recorded already has every shape the readings
  need, and the viewer and phone-shell flags serve those two shells. One small harness
  addition is likely: a person whose parents are labelled by long names (the seed of long
  names has the names but no parentage), so the shortened label has something to shorten.
- No spec for this feature reaches the server. None may open an existing tree.

### What is not tested, and why

- The highlight module has its own unit tests. They are left alone because the module does
  not change.
- No new pure function is pulled out to be unit-tested. What the toolbar shows is already a
  direct reading of the module's options.

### Prior art

- The highlight spec itself, for the fixture, the faded-names helper and the viewport check.
- The read-only spec, for a viewer getting a control but no chips.
- The relative-choice specs, wide and phone, for the corner changing hands and for finding
  controls by role and accessible name.
- The mobile pan and mobile relative-choice specs, for taps and for a touch that must not
  move the canvas.
- The person-search specs, for keyboard focus and for the search field's place on the canvas.

### Running them

- Pass the line reporter. The configured reporter serves a report and blocks when a test
  fails.
- Playwright reuses the developer's running dev server. A failure straight after a file was
  saved is probably a hot reload resetting the page mid-test: wait a moment and run again
  before believing it.
- The touch project lays the harness out 980px wide and scales it down, because the harness
  page sets no viewport. So the "fits a 390px phone" check belongs in the desktop project,
  using the phone-shell flag and a 390px viewport, where the layout is really that wide.
- Take a baseline of the whole offline suite before starting, and judge a suspected
  regression by reverting the change, not by assuming.

## Out of Scope

- New readings (grandparents, descendants, cousins), or any change to who counts as immediate
  family or as a side.
- Renaming the options.
- A reading that stays on when the selection moves, or a reading with nobody selected.
- Saving a reading across a reload, or showing it to collaborators.
- A way for the user to hide, collapse or move the toolbar, or folding the options into a
  single "highlight" menu button.
- Keyboard shortcuts for the readings.
- Moving or restyling search, the command bar, the zoom controls, or the hint's words.
- Any change to the picking note beyond giving it styling of its own.
- How the canvas re-centres on the selected person on a phone, and how tall the sheet may
  rise.
- Bringing the hint note to the phone.

## Further Notes

- **Decided by the owner on 2026-10-10:** both shells get the toolbar; it stands at the
  top-right of the canvas and is on screen only while a person is selected; the harness is
  the one test seam. Two alternatives were offered and not taken: a toolbar that is always
  there and locked until someone is selected, and a row at the foot of the canvas that would
  ride up and down with the sheet.
- **Why the title and "show everyone" go.** Both were there to explain a note. On a toolbar
  the selection ring says whose relatives these are, and the option that is on already turns
  itself off. Removing them is what makes it one row.
- **"Fixed" means fixed in place, not always present.** The options are questions about one
  person, so with nobody selected there is nothing to offer.
- **A wide screen gives up width to get back height.** The note was about 190px wide and
  110px tall with a reading on. The row is wider and a third of the height, and it is why the
  search field's width cap has to be looked at again.
- **Known limit on a phone.** The toolbar lies over the canvas and does not move people out
  from under it. When the sheet is at its tallest (70% of the screen) the canvas is barely
  taller than a person box with its chips, and the toolbar will lie over the ＋ parent chip
  until the sheet is put away or the canvas is dragged. For an entry of ordinary length there
  is room. Check this on a phone-sized shell before calling the work done. If ＋ parent is
  covered for an ordinary entry, raise it with the owner instead of changing the
  re-centring, which is out of scope here.
- **The earlier spec still reads correctly.** "New or existing person from the ＋ parent and
  ＋ child chips" says the picking note stands "in place of the highlight options" on a wide
  screen. That stays true of the toolbar.
- **There is no issue tracker.** This file is the issue, and `ready-for-agent` in its front
  matter is the triage label.
