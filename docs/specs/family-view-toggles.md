---
title: Grandparents and partners in the family view
labels: [ready-for-agent]
created: 2026-11-18
extends: family-browser.md
---

## Problem Statement

Stepping through the families at the bottom of a tree works well: one couple and their children
at a time, framed and lit. But the family is only ever the parents and the children. To see who
the parents' own parents are I have to leave the family by pressing a name in the parents note,
and then the children are gone. When those grandparents have many children of their own, they
stand far off to one side of the canvas, so zooming out to find them makes everyone too small to
read.

The children's partners are faded out with everyone else, and are often just outside the frame.
I can see a line leading off the edge but not who is on the end of it.

I want to see these people with the family, as a way of looking. Nobody's place in the tree
should change: the tree is shared, and what I choose to look at is nobody else's business.

## Solution

- The family bar gets two toggles, **Grandparents** and **Partners**. They are there whenever a
  family is in focus.
- With **Grandparents** on, each parent's recorded parents are lit and drawn in the row directly
  above that parent, with their couple line and the line down to their child. They are only drawn
  there on this screen. The tree is unchanged, nothing is sent, and they go back to where they
  really stand the moment the toggle is turned off or the family is let go.
- With **Partners** on, each child's current partner is lit, with the line between them. They
  stand where they really are; the frame widens to include them.
- Turning either toggle on or off moves and zooms the canvas so that everyone lit is whole on
  screen, the same way stepping to a family does.
- Both toggles stay as they are while I step, go up, or come back, and are remembered on this
  device the next time I open any tree.

## User Stories

### The toggles

1. As someone reading a tree, I want a Grandparents toggle and a Partners toggle in the family
   bar, so that I can bring those people into the family I am looking at.
2. As a relative on a phone, I want the toggles in the same bar as the arrows, so that they are
   under my thumb with the rest of the browsing controls.
3. As someone on a wide screen, I want the toggles in the bar I already have, so that there is
   still one bar and not two.
4. As someone reading a tree, I want each toggle to show clearly whether it is on, so that I know
   why more people are lit than the family.
5. As someone reading a tree, I want the toggles only once a family is in focus, so that I am not
   offered a control that has nothing to act on.
6. As someone reading a tree, I want the toggles out of the way while a relative is being picked,
   so that the canvas asks one thing at a time, as the arrows already do.
7. As someone stepping through families, I want a toggle I turned on to stay on when I press next
   or previous, so that I do not have to turn it on at every family.
8. As someone going up through the parents note, I want the toggles to stay on, so that the
   family above is shown the same way.
9. As someone coming back to my place with the position, I want the toggles to stay as they were.
10. As a returning visitor, I want the toggles remembered on this device, so that the view I like
    is the one I get next time.
11. As someone with access to several trees, I want the same toggle setting in every tree, so that
    the choice is about how I like to look, not about one tree.
12. As a viewer who may only read, I want both toggles in full, so that looking at my family is
    never an edit I need permission for.

### Grandparents

13. As someone reading a family, I want each parent's recorded parents lit and drawn directly
    above that parent, so that I can see whose child each parent is without leaving the family.
14. As someone reading a family whose grandparents have many children, I want them drawn above
    the parent even though they really stand far away, so that I do not have to zoom out until
    nothing is readable.
15. As someone reading a family, I want both parents' parents shown side by side, so that I see
    both sides of the family at once.
16. As someone reading a family, I want the two sides' grandparents never to overlap each other,
    so that every name can be read.
17. As someone reading a family, I want each side's grandparents as centred over their own child
    as there is room for, so that it is plain which grandparents belong to which parent.
18. As someone reading a family with only one recorded grandparent on a side, I want that one
    person shown alone above their child.
19. As someone reading a family where a parent has no recorded parents, I want nothing drawn
    above them, so that the canvas never says "unknown".
20. As someone reading a family where nobody has recorded parents, I want the Grandparents toggle
    to say there are none, so that I know it worked and there is nothing to show.
21. As someone reading a family whose grandparents already stand in the row above and within the
    frame, I want them left where they are, so that nobody moves for no reason.
22. As someone reading a family, I want the line between the grandparents and the line down to
    their child lit, so that the relationship is drawn, not just implied by position.
23. As someone reading a family, I want the lines from the drawn-up grandparents to their other
    children (the aunts and uncles) left out while they are drawn up, so that no line stretches
    across the whole canvas.
24. As someone reading a family, I want any faded person a drawn-up grandparent would sit on top
    of hidden while the grandparent is there, so that boxes never pile up on each other.
25. As someone who went up to a family above, I want the Grandparents toggle to show that
    family's parents' parents, so that the toggle means the same thing wherever I am.
26. As someone reading a family, I want a grandparent who is also a parent or a child in the
    family shown once, where the family already has them, so that nobody appears twice.

### Partners

27. As someone reading a family, I want each child's current partner lit, so that I can see who
    each child is with.
28. As someone reading a family, I want the line between a child and their partner lit, so that
    the couple reads as a couple.
29. As someone reading a family, I want partners shown where they really stand, so that the
    picture stays the tree I know.
30. As someone reading a family, I want the frame to widen to include the partners, so that
    nobody lit is cut off at the edge.
31. As someone reading a family, I want a child's previous partners left out, so that the toggle
    shows who each child is with now.
32. As someone reading a family, I want the parents' other partners left out, so that the toggle
    is only about the children.
33. As someone reading a family where no child has a partner, I want the Partners toggle to say
    so, and nothing else to change.

### Framing

34. As someone turning a toggle on, I want the canvas to move and zoom so that the family and
    everyone the toggle brought in are whole on screen, so that I do not have to pan to find them.
35. As someone turning a toggle off, I want the canvas to frame the family again, so that it does
    not stay zoomed out round people who are no longer lit.
36. As someone reading a tree, I want the move to glide like a step does, and to be instant when
    I have asked for reduced motion.
37. As someone reading a tree, I want nothing lit to sit under the search box, the bar, the note
    or the zoom controls.
38. As someone reading a small family, I want the canvas never to zoom in past natural size, so
    that a couple and their grandparents are not blown up to fill the screen.
39. As a relative on a phone, I want the frame kept when the sheet rises or falls, as it is for a
    family today.
40. As someone who panned or pinched away, I want a resize not to drag me back, as today.

### Not an edit

41. As someone sharing a tree, I want nothing about these toggles saved or sent, so that my
    collaborators' canvases never change because of what I am looking at.
42. As someone reading a tree, I want the people I see drawn up to keep their real place in the
    tree, so that auto-layout, the next visit and everyone else see them where they belong.
43. As an editor, I want a drawn-up grandparent not to be draggable, so that I cannot save the
    borrowed position by accident.
44. As an editor, I want everyone not drawn up to drag as usual while the toggles are on, so that
    looking does not get in the way of arranging.
45. As someone reading a tree, I want pressing a drawn-up grandparent to open their entry like
    any other box, so that the borrowed position is only a position.
46. As someone reading a tree while a collaborator moves a drawn-up grandparent, I want nothing to
    jump on my screen, and the grandparent to go back to their new place when I let them go.
47. As someone pressing auto-layout or Fit while the toggles are on, I want them to work from the
    tree as it really is.

### Ending

48. As someone letting a family go (Escape, or pressing the paper), I want everyone back to full
    strength and every drawn-up grandparent back where they really stand.
49. As someone starting to pick a relative while grandparents are drawn up, I want them put back
    where they really stand while I pick, so that I am picking from the real tree, and drawn up
    again when I am done.
50. As someone whose family stops being a family because of a collaborator's edit, I want
    everything to end as it does today.

### Accessibility

51. As someone using a screen reader, I want the toggles to be buttons named "Show grandparents"
    and "Show partners" that say whether they are pressed.
52. As someone using a screen reader, I want turning a toggle on to say who it brought in
    ("Grandparents: Maya and Miguel, Rosa"), or that none are recorded.
53. As a keyboard user, I want each toggle on a tab stop, answering Enter and Space like every
    other pressable control.
54. As a relative on a phone, I want each toggle's press area at least 44px tall, and the whole
    bar to fit a 360px-wide screen.

## Implementation Decisions

### One new question beside the families module

- A pure question, beside the existing families questions, takes the family graph, the family in
  focus and the two switches, and answers a **family view**: who is lit, who is drawn somewhere
  other than where they stand (and where), which faded people are hidden, which lines from a
  drawn-up couple are left out, and the box to frame. Indicative shape, from planning (not a
  prototype):

  ```ts
  interface FamilyView {
    lit: Set<string>                                // family + grandparents + partners shown
    drawnAt: Map<string, { x: number; y: number }>  // display-only positions (drawn-up grandparents)
    hidden: Set<string>                             // faded people a drawn-up box would cover
    unlinkedChildren: Set<string>                   // aunts/uncles whose line to a drawn-up couple is left out
    box: FamilyBox                                  // every lit person's drawn box
  }
  ```

- With both switches off the view is exactly today's family: its members lit, nothing drawn
  elsewhere, nothing hidden, and the family's own box.
- It reads the tree's committed positions only, like the order of the stops, so a drag in flight
  changes nothing. It walks at most two steps from the family, so a cycle in the parentage cannot
  hang it.
- Whose parents a parent has is the existing "family this person is a child of" question; the
  view does not group parents a second way.
- A current partner is a partner through a union recorded as married. A previously-married union
  is not a current partner.

### Placement of drawn-up grandparents

- The row is one generation above the parents' row: the parents' top, less the layout's row
  spacing and a person box's height.
- Each side's grandparents (one or two people) are centred over their child, in the order they
  stand. If the two sides would overlap, both are pushed apart from the middle by the overlap
  plus the layout's partner gap.
- A grandparent who already stands in that row and inside the family's horizontal span keeps
  their own position and is only lit.
- Any faded person whose box intersects a drawn-up box is hidden while it is there.
- The lines from a drawn-up couple to their children other than the family's parent are left out
  while drawn up. The couple's own line and the line down to the parent are drawn and lit.

### The editor

- The two switches are a per-device display preference, kept with the same storage guards as the
  generation-guides toggle: one key for every tree, and a storage refusal reads as off.
- The editor asks for the family view of the family in focus. The view's `lit` replaces the
  family's members as the lit set; whoever is selected is still added, and picking a relative
  still takes over the fade. While picking, the view's display positions and hiding are not
  applied.
- The display positions are applied to the people **as drawn**, before person nodes, junction
  markers and edges are built. They are never applied to anything that is committed: the move a
  drag commits, auto-layout, the session, the transport. Junction markers already follow the
  drawn positions of their two people, so a drawn-up couple's marker comes with them.
- Drawn-up people are not draggable. Hidden people are hidden from the canvas, with their lines.
- Framing uses the view's box with the existing framing arithmetic, unchanged. Flipping a switch
  asks for a frame, as a focus move does, and the canvas follows resizes again until the user
  moves it.
- Each switch flip is announced politely, through the existing announcement, with who was
  brought in or that nobody is recorded.

### The family bar

- The family bar gains the two toggles as values and callbacks, like its arrows and position. It
  decides nothing about who is shown.
- The toggles are quiet text toggles in the command bar's existing hand, with a pressed state.
  Nothing is gold. Short labels; on a phone they may be shortened or iconed as long as the
  accessible names stay as above and the bar fits a 360px screen.

### What does not change

- The server, the schema, the wire format, the Tree session and its commands.
- The family graph, the anchors module, auto-layout and the generation guides.
- The framing arithmetic, the parents note (still the way to go up), the highlight toolbar, the
  search box, the zoom controls and the phone sheet.

### Documents

- The design system document's command bar entry gains the two toggles.
- The product description's list of what the editor does gains the two toggles.

## Testing Decisions

### What a good test is here

- It asserts what a person can see and do: who is lit, who is drawn where on screen compared with
  where they are saved, whether everyone lit is whole on screen, what a toggle says about itself.
- It finds controls by role and accessible name and people by their names. It does not assert
  class names, exact zoom values, or which component drew something.
- Geometry is compared as rectangles read in one evaluation of the page after the canvas has
  stopped moving, as the family browser's tests already do.

Two seams, agreed with the owner on 2026-11-18.

### Seam 1: the family view (node:test)

Pure, beside the families tests, on a family graph built from two arrays. Covered:

- both switches off gives today's family exactly;
- both parents' parents are drawn above their own child, in the row above, and do not overlap;
- a lone recorded grandparent is drawn alone; a parent with no recorded parents gets nothing;
- a grandparent already in the row above and inside the family's span keeps their position;
- aunts and uncles are in no lit set and their lines to a drawn-up couple are left out;
- a faded person under a drawn-up box is hidden, and nobody lit is ever hidden;
- current partners of the children are lit; previous partners and the parents' other partners
  are not; a child with no partner adds nothing;
- the box holds every lit person's drawn box, not their saved one;
- a family reached by going up gets its own parents' parents.

Prior art: the families tests and the framing tests.

### Seam 2: one browser test (editor harness, no server)

In the existing family browser spec, on the editor harness:

- step to a family, turn on Grandparents and Partners, and everyone lit is whole on screen, with
  the grandparents above the parents even though the seed has them standing far to one side;
- turn Grandparents off, and the harness has recorded no committed move for anyone.

The harness seed is extended with a grandparent couple standing far to one side, and a child's
partner, if no existing fixture has that shape. The test runs in the `chromium` project; it
reaches no server, so it does not belong in `stack`.

## Out of Scope

- Drawing anyone other than grandparents somewhere they do not stand, including partners.
- Great-grandparents, or any step further than one generation up.
- Previous partners, the parents' other partners, and those partners' children.
- Saving the drawn-up positions, or any "make this the layout" action.
- Animating boxes into their drawn-up place.
- Any server, schema or session change.

## Further Notes

- A child's partner who married in from a family laid out far away widens the frame rather than
  being drawn up. If that turns out to be common, drawing partners up beside their child is the
  natural follow-up, using the same view.
- A chip on a drawn-up box (＋ child and the rest) places the new person relative to that
  person's saved position, not the borrowed one.
- This changes no layout rule and no sibling order: auto-layout's strict columns and canvas-order
  siblings stay the owner's choice.
