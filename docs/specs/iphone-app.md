---
title: An iPhone app for family-roots
labels: [ready-for-agent]
created: 2026-10-26
---

## Problem Statement

My relatives mostly open our tree on a phone. Today that means a web page. They tap the
invite link I texted them, it opens in a browser, they sign in, and the tree becomes one tab
among their others. There is nothing on their home screen to bring them back. To return they
have to find my text again, or remember an address nobody remembers.

The web app's phone layout is good. The bottom sheet, the chips, the family arrows and the
highlight toolbar were all built for a finger. But it is still a page in a browser, and
inviting someone from a phone means pressing "copy", switching to Messages and pasting.

I want an iPhone app my family can install and keep. It should be the same product, not a
cousin of it. It should look like the same notebook and behave the same way under a finger.
Above all it should work on the same trees as the web, live: if I am on my laptop and my aunt
is on her iPhone, we should be editing one tree and seeing each other do it.

Two versions of the rules worry me as well. The app decides which people can be someone's
parent, which couple a child belongs to, how search ranks a near-miss, where auto-layout puts
each branch, and which families the arrows stop at. Each of these was argued over and settled.
If the iPhone app had its own copy of those rules, the two would drift, and the same tree
would answer differently depending on which device asked.

## Solution

- **An iPhone app** that does everything the web app's phone layout does. It looks like the
  same family notebook: the same handwriting and typewriter faces, the same ink and paper,
  the one highlighter.
- **The same trees, live.** The app talks to the same server as the web. Someone on the app
  and someone on the web edit one tree at once and see each other's changes, and each other,
  as they happen.
- **One set of rules.** The app runs the same code as the web for everything about the tree
  itself: how edits are made and reconciled, who may do what, search, candidacy, families,
  highlight, generation guides and auto-layout. Only the screens are built twice.
- **Sign-in is unchanged.** A phone number and a texted code. The code fills itself in from
  the text message.
- **The app stays signed in** between launches, and opens on the list of trees.
- **The invite link is the same link.** It opens the app when the app is installed, and the
  web page when it is not. Links that have already been sent keep working.
- **Share uses the iPhone's share sheet**, so an invite goes straight into Messages,
  WhatsApp or Mail. Copying the link still works.
- **The app copes with being put away.** When it comes back from the background it catches
  up on what changed while it was gone. It never sends an edit late, or loses one.

## User Stories

### Getting the app and opening it

1. As a relative who has been sent an invite link, I want the link to open the app when I
   have it installed, so that I land in the tree and not in a browser.
2. As a relative who does not have the app, I want the same link to open the tree on the
   web exactly as it does today, so that nobody is shut out for not installing anything.
3. As the person who starts a tree, I want one link to work for everyone, so that I never
   send a phone link and a web link.
4. As someone who was invited before the app existed, I want the link I was sent back then to
   open the app now, so that old texts in the family thread still work.
5. As someone with the app installed, I want an icon on my home screen whose mark is the
   leaf, so that I find the tree again without hunting for the text it came in.
6. As someone opening the app for the first time, I want the same landing card as the web
   (the leaf, the name, "Create a new tree" and "Log in to a tree"), so that the app is
   recognisably the same thing my family uses on the web.
7. As someone who signed in before, I want the app to open on my list of trees, so that I do
   not pass through the landing card every time.
8. As someone whose session has run out, I want the app to open on the landing card and not
   on an error, so that signing in again is the obvious next step.

### Signing in

9. As someone signing in, I want to type my phone number with the same country picker the
   web has, so that signing in on the app works as it does on the web.
10. As someone signing in, I want the United States selected by default and offered as the
    only code, as the web does today, so that the two never accept different numbers.
11. As someone signing in, I want the number field to accept digits only, formatted as I type,
    so that I can see I have typed it right.
12. As someone signing in, I want the iPhone's number pad for the number, so that I am not
    handed a full keyboard.
13. As someone pasting my number with its +1, I want the country code not doubled, so that a
    paste just works.
14. As someone editing a digit in the middle of my number, I want the caret to stay where I am
    typing, so that formatting never throws me to the end.
15. As someone backspacing over a bracket or dash, I want the digit before it removed, so that
    the separators never get in my way.
16. As someone typing an eleventh digit, I want it refused rather than shifting the number
    along, so that a slip cannot change a number that was already right.
17. As someone with a half-typed number, I want the app to refuse it without contacting the
    server, so that I am told at once and no text is wasted.
18. As someone waiting for the code, I want the text message's code offered above the
    keyboard, so that I can fill it in with one tap.
19. As someone who typed the wrong code, I want to be told the code is incorrect or expired,
    in the same words as the web, so that I know to try again.
20. As someone asking for a second code too soon, I want to be told to wait, so that I know
    why nothing arrived.
21. As someone who pressed "back" from the code step, I want to return to the number step
    with my number still there, so that I can correct it.
22. As someone who arrived through an invite link and was not signed in, I want sign-in first
    and then to be taken straight into that tree, so that the link does what it promised.
23. As a developer running a development build, I want the same "Dev login (…)" buttons the
    web shows, for every test user in the fixture file, so that I can sign in without a text.
24. As the owner, I want those buttons and the test users to be absent from any build that
    could reach the App Store, so that no release can mint a session without a code.

### Staying signed in

25. As someone who has signed in, I want to stay signed in when I close the app and open it
    days later, so that the family tree is always one tap away.
26. As someone whose session token has quietly expired while the app was in the background, I
    want the app to renew it before it does anything else, so that I never see a failure I
    did not cause.
27. As someone who logs out, I want the app to forget my session on this phone completely, so
    that the next person to pick it up is not signed in as me.
28. As someone whose session has been revoked, I want to be taken back to the landing card the
    next time the app tries to use it, so that I am never left on a screen that silently fails.

### My list of trees

29. As someone signed in, I want to see "Your family trees" listing every tree I belong to,
    with my role on each, so that I know where I can edit and where I can only look.
30. As someone with many trees, I want the list to scroll inside the card and fade out at its
    foot, so that a row cut off by the edge reads as more to scroll to.
31. As someone with many trees, I want the buttons under the list to stay on screen, so that
    I can always start a new tree.
32. As someone signed in, I want to see the name my collaborators see me by, and my phone
    number beneath it, so that I know who I am in the tree.
33. As someone signed in, I want to change that name where it stands and save it with Return,
    so that relatives know who is editing.
34. As someone changing my name, I want a blank name refused without asking the server, and a
    name the server rejects kept in the box with the reason shown, so that I never lose what I
    typed.
35. As someone changing my name, I want a way to abandon the edit and get the old name back,
    the way Escape does on the web, so that a slip costs nothing.
36. As someone signed in, I want "log out" on the dashboard, so that I can hand the phone to
    someone else.
37. As someone on the dashboard, I want to tap a tree to open it, so that the tree is one tap
    from the list.

### Deleting a tree

38. As the admin of a tree, I want deleting it to take two presses and typing the tree's name
    back, exactly as on the web, so that a whole family's work is never lost to a stray tap.
39. As someone who has pressed delete once, I want a tree I then tap to be marked for
    deletion rather than opened, so that I can see what I have lined up.
40. As someone who is not an admin of a tree, I want that tree impossible to pick for
    deletion, so that I cannot try to destroy something I may not.
41. As someone with no tree that is mine to delete, I want no delete button at all, so that I
    am not offered something I cannot do.
42. As someone typing the name to confirm, I want the wrong name to delete nothing, so that
    only the tree I meant can go.
43. As someone who typed the name exactly, I want the tree deleted and dropped from my list,
    so that I can see it is gone.
44. As someone who changed their mind, I want cancel to leave the tree alone, so that backing
    out is safe at every step.
45. As someone whose delete was refused, I want to be told so, and to type the name again
    before another attempt, so that a failure never turns into an accidental second delete.
46. As someone whose delete never answers, I want to be able to walk away from it, so that a
    stuck request does not trap me on the dashboard.

### Starting a tree and inviting the family

47. As someone starting a tree, I want "New family tree" to create the tree straight away and
    show me its name and its invite link, as the web does, so that inviting is part of
    starting.
48. As someone starting a tree, I want to rename it on that screen and have the new name
    reach everyone in it, so that the family sees the name I chose.
49. As someone inviting, I want to tap the role to cycle it (view, comment, edit, admin), so
    that I choose what the link grants.
50. As someone inviting, I want to be stopped from granting a role higher than my own, with a
    reason, so that I never hand out more than I hold.
51. As someone inviting from a phone, I want a share control that opens the iPhone's share
    sheet with the link, so that the invite goes straight into the family's message thread.
52. As someone inviting, I want "copy" to keep working and to say the link was copied, so
    that I can paste it wherever I like.
53. As someone on that screen, I want "Open the editor →" to take me into the tree, so that I
    can start adding people.
54. As someone in the editor who may invite, I want Share in the top bar to bring me back to
    the invite screen, so that I can invite more relatives later.
55. As someone who may not invite, I want no Share control at all, so that I am not offered
    what I cannot do.

### Joining by link

56. As a signed-in relative tapping an invite link, I want to join the tree with the role the
    link grants and land in its editor, so that one tap takes me in.
57. As a relative who already belongs to the tree, I want a second tap on the link to open the
    tree without changing my role, so that an old link never demotes me.
58. As a relative tapping an expired or unknown link, I want to be told the invite was not
    found or has expired, so that I know to ask for a new one.
59. As a relative tapping a link while the app is already open on another tree, I want to be
    taken to the linked tree, so that the link always means the same thing.

### The editor's top bar

60. As someone in a tree, I want the leaf at the top left to take me back to my list of
    trees, so that the way home is where it is on the web.
61. As someone in a tree, I want the tree's name in the top bar, trailing off when it is long,
    so that I know which tree I am in and the bar never overflows.
62. As someone in a tree, I want the round avatars of everyone else in the tree right now, so
    that I know who might be changing things as I look.
63. As someone signed in on my phone and my laptop at once, I want to appear as one avatar,
    not two, so that the row counts people, not devices.
64. As someone in a tree, I want the top bar to sit below the iPhone's status bar and notch,
    so that nothing is hidden behind them.

### The canvas under a finger

65. As someone reading a tree, I want to drag the empty canvas with one finger to move around
    it, so that I can reach any part of a tree wider than the phone.
66. As someone reading a tree, I want to pinch to zoom, centred between my fingers, between
    the same limits as the web, so that I can see the whole tree or read one name.
67. As someone reading a tree, I want names to stay sharp at every zoom, so that zooming in
    makes them easier to read and not blurrier.
68. As someone reading a tree, I want the dotted paper ground, the inked boxes and the lines
    between people drawn as they are on the web, so that the tree looks the same on both.
69. As someone reading a tree, I want a couple's line with a small outlined heart on it, a
    marker between them where their children's line starts, and a dashed line for a
    marriage that ended, so that I read relationships the way the web shows them.
70. As someone reading a tree, I want the zoom controls at the bottom right (zoom in, zoom
    out, fit), so that I can get back to the whole tree in one tap.
71. As someone reading a tree, I want the generation guides toggle there too, and to have my
    choice remembered on this phone, so that the lines stay the way I like them.
72. As someone who may edit, I want auto-layout in those controls, placing the tree exactly as
    the web's auto-layout does, so that pressing it on either device gives the same tree.
73. As someone who may only read, I want no auto-layout control, so that I am not offered what
    I cannot do.
74. As someone panning, I want my finger's movement to be the only thing that moves the
    canvas, so that it never jumps back when the app redraws.
75. As someone who just panned, I want the canvas to stay where my finger left it when I open
    or close the sheet or turn the phone, so that I keep my place.
76. As someone who may edit, I want to drag a person's box with one finger to move them, so
    that I can arrange the tree.
77. As someone dragging a person, I want the box to follow my finger the whole way, and the
    move recorded once when I let go, so that collaborators see one move and not a stream.
78. As someone dragging a person with the guides on, I want them to land centred on a nearby
    generation line, and with the guides off to land where I dropped them, so that snapping
    works as it does on the web.
79. As someone who may only read, I want a person's box to stay put when I drag it, so that I
    cannot rearrange a tree I may only look at.
80. As someone panning, I want a finger that lands on the family bar, the parents note or the
    highlight toolbar and then slides to leave the canvas still, so that pressing a control
    never drags the tree.

### Selecting a person

81. As someone reading a tree, I want to tap a person to open them, bringing their box into
    view and raising the sheet with their entry, so that one tap shows me who they are.
82. As someone who has panned away, I want tapping another person to centre on them again, so
    that the person I asked for is always in view.
83. As someone with a person open, I want a dashed gold ring around their box, so that I can
    see whose entry the sheet holds.
84. As someone who may edit, I want chips around the open person (＋ parent above, ＋ child
    below, ＋ partner right, ＋ sibling left, and a red ⌫ at the corner), so that adding a
    relative starts from where they will go.
85. As someone who may edit, I want ＋ partner and ＋ sibling to add a new person at once, in
    the place the web puts them, so that the tree grows the same on both.
86. As someone who may edit a person with two recorded parents, I want no ＋ parent chip, so
    that I am never offered a third parent.
87. As someone who may only read, I want tapping a person to show their entry with no chips,
    so that I get the person and not the controls.
88. As someone tapping a chip, I want it to take a press at least 44 points tall and wide, so
    that I hit it with a thumb.

### New or existing

89. As someone who may edit, I want ＋ parent and ＋ child to ask "new" or "existing" before
    they add anyone, as two pills in the chip's place, so that I can record a relative who is
    already on the canvas.
90. As someone choosing "new", I want a new person recorded as that relative, standing on the
    generation line above (a parent) or below (a child), so that they land where they belong.
91. As someone choosing "existing", I want the sheet to become the question ("who is Dan's
    parent?"), a search box with the keyboard up, and the list of people who could be the
    answer, so that I can find them by name.
92. As someone choosing an existing relative, I want typing to narrow the list to the people
    who could be picked, so that I am never offered an impossible answer.
93. As someone choosing an existing relative, I want tapping someone in the list to record
    them, and the sheet to go back to the person I started from, so that I see the result.
94. As someone choosing an existing relative, I want tapping a person on the canvas to record
    them instead of opening them, so that I can answer by pointing.
95. As someone choosing an existing relative, I want the people who cannot be picked faded
    on the canvas, so that I can see who is possible.
96. As someone who tapped someone who cannot be picked, I want nothing recorded, a sentence
    saying why, and the question still waiting, so that a wrong tap costs nothing.
97. As someone choosing an existing relative, I want a cancel I can tap that puts the sheet
    back, so that I can stop at any time.
98. As someone in a tree of one, I want "existing" shown locked, so that I can see why there
    is nobody to pick.
99. As someone adding a child to a person with partners, I want to be asked which partner is
    the other parent, or "no second parent", so that the app never guesses a parent.

### A person's entry

100. As someone with a person open, I want their entry to read as a few sentences (born and
     died, child of, sibling of, married to, parent of), the same sentences as the web, so
     that the entry reads the same on both.
101. As someone with a person open, I want their photo slot, their name as the title and their
     sex sign beside it, so that I see who they are at a glance.
102. As someone who may edit, I want to change a name, date or note right where it stands in
     the sentence, so that editing is reading with a pen.
103. As someone typing into a field, I want what I type to reach everyone shortly after I stop
     typing, and not one write per letter, so that collaborators see the word and not every
     keystroke.
104. As someone who may edit, I want the sex sign to open the iPhone's own picker, with "not
     recorded" a real answer and shown as a dashed ring, so that sex can be recorded or left
     unrecorded.
105. As someone who may edit, I want to add nicknames under the name as tags with Return, and
     remove one with its ✕, so that "also known as" works as it does on the web.
106. As someone adding nicknames, I want the caret to stay in the blank between one nickname
     and the next, and an empty Return to do nothing, so that adding several is quick.
107. As someone with a half-typed nickname, I want switching to another person to drop the
     draft, so that it never lands on the wrong person.
108. As someone who may edit, I want a list of relatives to open in place when I tap the words
     in front of it, with each name a tag carrying ✕, a picker and a small gold Add, and
     "done" to put it away, so that relationships are edited the way the web edits them.
109. As someone editing, I want only one clause open at a time, so that the entry stays
     readable.
110. As someone reading an entry, I want the facts nobody has recorded gathered into one line
     of hints ("add parents · add a partner"), each opening its clause ready to add, so that
     gaps are easy to fill.
111. As someone who may edit, I want a partnership's kind to be "Married" or "Previously
     married", and nothing else, so that the tree records the partnerships lineage runs
     through.
112. As someone reading an entry, I want each relative's name to take me to that person, so
     that I can walk the tree through the entry.
113. As someone on a phone, I want every field at least 16 points and every sentence large
     enough to read, matching the web's phone sizes, so that the entry is comfortable under a
     thumb.
114. As someone whose entry is open, I want the whole person still in view above the sheet,
     even with a clause open, so that I can see whose entry I am editing.
115. As someone with a long entry, I want the sheet to grow to at most 70% of the screen and
     scroll inside it, so that the canvas never disappears entirely.
116. As someone with the keyboard up, I want the field I am typing in kept above the keyboard,
     so that I can see what I type.
117. As someone with the sheet up, I want to put it away with its handle or a downward swipe,
     so that I can get back to the canvas.

### Removing a person

118. As someone who may edit, I want "⌫ Remove person" at the foot of the entry and the ⌫ chip
     on the canvas, so that removing is where the web puts it.
119. As someone removing a person, I want their relationships to go with them and the canvas
     to update for everyone, so that no line is left hanging.
120. As someone whose removal was refused by the server, I want the person to stay and a
     reason given, so that a failed delete never looks like a successful one.

### Search and recently viewed

121. As someone in a tree, I want the search box in the sheet, present even with the sheet put
     away, so that a name is always the quickest way to a person.
122. As someone searching, I want answers to appear under the box as I type, filtering the
     list of members, ranked best first, so that the person I mean is at the top.
123. As someone searching, I want a name found without its diacritics, and a mistyped name
     still found and marked as a close match, so that "Nguyen" finds "Nguyễn".
124. As someone searching, I want the matched letters underlined in gold in each name, so that
     I can see why it matched.
125. As someone searching, I want each row to say what the person is to whoever is open and
     when they lived, so that I can tell two people with one name apart.
126. As someone searching, I want a person found by their nickname, so that the family's pet
     names work.
127. As someone searching, I want a query nobody matches to empty the list rather than leave
     it whole, so that "nobody" looks like nobody.
128. As someone tapping an answer, I want that person opened and brought to the middle of the
     canvas, zoomed in far enough to read if I had zoomed out, so that I can see who I found.
129. As someone with an empty search box, I want the five people I viewed most recently on
     this phone, newest first, so that the people I keep coming back to are one tap away.
130. As someone who closes and reopens the app, I want my recently viewed people still there,
     so that they last between launches.
131. As someone whose phone refuses to store anything, I want search to work anyway, so that a
     storage failure never blocks finding a person.
132. As someone in a tree, I want "All members" to list everyone and "Hide members" to put it
     away, and the footer's "⊟ Members" to reach the list while someone is open, as the web's
     sheet does.
133. As someone who may edit, I want "＋ Add member" in the sheet, so that I can add someone
     unrelated to anyone yet.

### Highlighting a family

134. As someone with a person open, I want the highlight toolbar pinned to the top right of
     the canvas, whether the sheet is up or put away, so that I can light their immediate
     family, their mother's side or their father's side while looking at the canvas.
135. As someone highlighting, I want the active option filled gold, and tapping it again to
     put everyone back, so that turning a reading off is one tap.
136. As someone highlighting, I want everyone outside the reading faded but still tappable, so
     that faded never looks like deleted.
137. As someone highlighting, I want each option to take a press 44 points tall even though the
     row is drawn shorter, so that I hit it with a thumb.
138. As someone highlighting, I want a tap on an option to change the reading and nothing else,
     so that the sheet and the canvas stay where they were.

### Stepping through families

139. As someone reading a tree, I want the family bar at the bottom of the canvas with ‹ and ›
     stepping through the families at the bottom of the tree, left to right, so that I can
     read the tree one couple and their children at a time.
140. As someone stepping, I want each family moved and zoomed onto the screen whole, lit, with
     everyone else faded, so that the family I am reading is the only thing that stands out.
141. As someone stepping, I want the position to read "5 families", "2 of 5" or "above 2 of 5"
     in typewriter type, at one width so the arrows never move under my thumb, and tapping it
     to frame that family again.
142. As someone at the first or last family, I want the arrow that cannot go further shown
     locked, so that I know I have reached the end.
143. As someone stepping, I want an arrow tap to leave the sheet as it was, up or put away, so
     that stepping never rearranges my screen.
144. As someone reading a framed family, I want the parents note standing on the bar saying
     whose children the parents are ("Mona, child of Maya and Miguel"), so that I know where
     this family hangs.
145. As someone reading the parents note, I want to tap a name in it to go up to that family,
     framed and lit, so that I can climb the tree.
146. As someone tapping the note, I want each name to take a press as tall as its line, and no
     two names to share one, so that I go up to the person I meant.
147. As someone in a tree with no family to step through, I want no arrows and no position,
     so that the bar never offers nothing.
148. As someone who opens a person, or starts picking a relative, I want the parents note put
     away, so that it never says what the entry already says.

### Other people editing at the same time

149. As someone in a tree on the app, I want an edit made on the web to appear on my canvas
     without my doing anything, so that I always see the tree as it is.
150. As someone on the web, I want an edit made on the app to appear on my canvas the same way,
     so that it does not matter which device a relative uses.
151. As someone typing a name while a relative edits another person, I want my edit kept and
     theirs shown, so that a collaborator never reverts what I am typing.
152. As someone reading a person a relative has just removed, I want the entry to close and
     the person to go, so that I am never left editing someone who is gone.
153. As someone whose relative renames the tree, I want the new name in my top bar, so that we
     are calling it the same thing.
154. As someone whose relative changes the role I hold, I want the app to offer me only what my
     new role allows the next time it asks, so that I am never offered what the server will
     refuse.
155. As someone whose tree contains data written by older versions (an edge from before
     unions, a person from before nicknames, a partnership kind that has since been
     retired), I want the app to read it exactly as the web does, so that old trees open
     cleanly.

### Coming and going

156. As someone who switches to Messages mid-edit, I want what I had typed sent before the app
     is put away, so that an edit is never lost to the app being suspended.
157. As someone coming back to the app after a while, I want the tree to catch up on everything
     that changed while I was away, so that I never edit a stale tree.
158. As someone coming back after an hour, I want my session renewed and the live connection
     rebuilt without my noticing, so that I can carry on where I was.
159. As someone coming back, I want the tree, the person and the viewport I had open to be the
     ones I see, so that putting the phone down does not lose my place.
160. As someone who loses signal for a moment, I want the live connection to come back by
     itself, so that I do not have to reopen the tree.
161. As someone whose edit fails while the connection is down, I want to be told the way the
     web tells me, so that I know it did not save.

### Readers

162. As someone who can only view or comment, I want a person to open as plain sentences, with
     nothing to type into, no hints and no ✕, so that I can read the tree without
     tripping over controls.
163. As a reader, I want to be told what is recorded and nothing about what is not, so that
     the entry is a statement and not a form.
164. As a reader, I want no chips, no "＋ Add member", no auto-layout and no dragging, and still
     the search, the highlight toolbar, the family bar and the parents note, so that I can
     walk the whole tree.

### The notebook's look

165. As a member of the family, I want names in the handwriting face and dates, roles and
     labels in the typewriter face, exactly as on the web, so that the app keeps the Two
     Hands Rule.
166. As a Vietnamese family, I want every ễ, ơ and Đ in a name drawn in handwriting, never
     dropped to the iPhone's system font, so that our names look as written.
167. As a member of the family, I want names on a box set on two lines and shrunk to fit,
     never below the web's smallest size, so that long names still fit a box.
168. As a member of the family, I want boxes, buttons, fields and cards with the same uneven
     corners, ink outlines and hard un-blurred shadows as the web, so that it looks drawn and
     not machine-cut.
169. As a member of the family, I want Highlighter Gold only on the main action and the current
     selection, and red only on things that remove data or report a failure, so that colour
     keeps meaning what it means on the web.
170. As someone pressing an inked control, I want it to sink a little under my finger, so that
     I can feel the press as the web shows it.
171. As someone whose phone is set to reduce motion, I want framing and centring to jump rather
     than glide, as the web does for reduced motion, so that the app respects my setting.
172. As someone whose phone is in dark mode, I want the notebook still drawn as ink on paper,
     as the web draws it, so that the app looks the same at night.

### VoiceOver

173. As someone using VoiceOver, I want every control announced with the same words the web
     gives it ("Back to your trees", "Remove person", "Search people in this tree", "Browse
     families"), so that the app is as usable without sight as the web.
174. As someone using VoiceOver, I want each person's box announced by their name and dates,
     so that I can find a person on the canvas.
175. As someone using VoiceOver, I want the sex sign, the family position and the highlight
     options announced by what they mean, not by their glyphs, so that ♀ and ‹ are not read
     aloud as symbols.

### Keeping the app and the web the same

176. As the owner, I want a change to a tree rule (who can be a parent, how search ranks,
     where auto-layout puts a branch) made once and shipped to both, so that the web and the
     app never disagree about my family.
177. As the owner, I want every behaviour the web's phone layout is tested for to have a
     matching test on the app, so that "identical" is checked and not assumed.
178. As the owner, I want the web app's behaviour unchanged by this work, so that building the
     app costs the family nothing on the web.

### Developing it

179. As a developer, I want the app to run in the iOS simulator against the local stack, so
     that I can work on it without a device.
180. As a developer, I want the editor's screens testable over a stubbed session, with the
     same fixtures the web harness offers (a family, a viewer, a refusal), so that most of the
     app is tested without a server.
181. As a developer, I want the one test that needs the server to make and delete its own
     tree, so that the family's real trees on the dev stack are never touched.
182. As a developer, I want the server and web URLs to come from the build's configuration and
     not from the code, so that the same app points at the local stack, a staging host or
     production.

## Implementation Decisions

### Vocabulary

- **The app**: the iPhone app this spec describes. **The web client**: the existing browser
  app. **The server**: the existing API and Yjs WebSocket server, which both clients use.
- **The shared core**: the plain-TypeScript modules both clients run, with no React DOM, no
  React Flow, no browser globals and no build-tool globals.
- **Tree controller**: the app's adapter over a Tree session. It is the app's counterpart of
  the web's tree hook, and the one object the editor screen reads.
- **Canvas model**: the renderer-neutral description of what the canvas draws. That is each
  person box, each junction marker and where it sits, and each line with its route and its
  style. The web maps it to React Flow. The app draws it itself.
- **Inked shape**: the app's one drawing primitive for a container with the notebook's uneven
  corners, ink outline and hard shadow.
- **Native session**: a session whose refresh token the app holds in the Keychain and presents
  itself, instead of a browser cookie.
- Everything else keeps the names the web and the product use: tree, person, member, parent,
  partner, child, sibling, union, junction, role, invite link, entry, clause, blank, chip,
  sheet, family bar, parents note, highlight toolbar, generation guides.

### Platform and toolchain (chosen by the owner on 2026-10-26)

- **React Native through Expo**, chosen over a native SwiftUI app and a Capacitor shell
  around the web build. See Further Notes for why.
- iPhone only. The app has one layout, the web's phone layout (the web's below-780px shape).
- The app lives in this repository, beside the web client and the server. The repository
  root stays the web client's package and also declares npm workspaces for the shared core
  and the app. The server stays outside the workspaces, as it is today.
- Native builds go through Expo's build service, and the simulator is the development target.
  The app uses Expo's development build, not Expo Go, because it needs the native modules
  below.
- Native dependencies, each chosen because the web's behaviour needs it: gesture handling and
  UI-thread animation (pan, pinch, drag, sheet), a GPU 2D canvas for the tree's lines and
  ground, vector drawing for inked shapes, secure storage (Keychain), the share sheet,
  key-value storage (recently viewed, guides visibility), safe-area insets, bundled fonts, and
  a random-values polyfill for Yjs's ids.

### The shared core

- These modules move into the core package unchanged in behaviour: the Tree session and its
  transport interface; FamilyGraph; relations (union kinds, edge normalisation); person
  normalisation; sex; permissions; candidacy; families; highlight; personSearch;
  personEntry; personSummary; personName; generationGuides; anchors; framing; layout;
  activeUsers; recentPeople; guidesVisibility; deleteTreeFlow; fitText; the phone-number
  rules; the display-name rules.
- **Their tests move with them** and run under node:test as they do today. The web imports
  the core from the package. The web's build, unit tests, type check and Playwright specs pass
  unchanged before and after the move. That is the acceptance check for the move.
- **Boundary rule:** nothing in the core may import React DOM, React Flow or a browser or
  build-tool global (window, document, localStorage, navigator, import.meta.env). A lint
  rule enforces it, so a later edit cannot quietly break the app. The core may import React's
  types only where an existing module already does. Storage, time and platform services are
  injected, as recentPeople and guidesVisibility already inject storage.
- **The HTTP client joins the core.** The tree API client (its mapping between wire and
  domain shapes, roles from the wire, edge kinds from the wire) and the auth client (one
  refresh in flight at a time, retry once after a 401, a proactive refresh before expiry)
  move into the core. Two things are injected: the base URL, and a **refresh carrier**. The
  web's carrier is the browser cookie, as today. The app's carrier is the Keychain (see
  Session). Neither client re-implements the retry or the wire mapping.
- **The canvas model joins the core.** The parts of the web's flow-node and flow-edge builders
  that decide geometry and meaning move into a renderer-neutral canvas model in the core:
  which boxes exist and where, where each junction sits (including the lowered union), which
  lines join which points, their routing with the web's 10-point corners, and their style by
  union kind (solid, dashed for a former marriage, the heart marker). The web keeps a thin
  mapping from that model to React Flow nodes and edges. Its output to React Flow is
  identical before and after, and the existing flow-node and flow-edge tests pin that. The
  app draws the same model.
- **Line routing:** the app must draw the same orthogonal routes React Flow draws. The canvas
  model therefore produces each line's route as a path, using the same smoothstep routing the
  web gets from React Flow. Use React Flow's framework-free path helpers if they load
  without a DOM. Otherwise use a port whose test compares its output with theirs for the
  fixtures.

### Live sync, shared

- The Yjs wiring in the web's sync hook moves into a platform-neutral live-sync module in the
  core. It takes the WebSocket base URL, the tree id, a token and the user to publish. It
  hands out persons, edges and active users. The web's hook becomes a thin React wrapper over
  it, and the app's tree controller uses the same module.
- **The first-sync rule moves with it and is not re-implemented:** nothing leaves the doc
  until the provider has finished its first sync. An unsynced doc reconciled over the session
  erases the tree. This rule is why the module is shared and not rewritten.
- Normalisation on the way out (the old edge spelling, persons with no nicknames key) stays in
  the module. The compatibility paths in relations and person normalisation are therefore the
  web's own, and must not be deleted for the app's sake.
- Presence colours, and grouping by account so that two devices show as one avatar, stay as
  the web has them.
- The server's WebSocket contract is unchanged: the token as a query parameter on the room
  URL, and the y-websocket sync and awareness protocols.

### The tree controller

- The app's tree controller is a React hook over one Tree session per open tree, built from
  the core's HTTP transport and live-sync module. It exposes the same contract the web's tree
  hook exposes to its editor (state, graph, permission check, active users, and every action
  from select to auto-layout), minus what only a browser has (a root element ref, the
  viewport-width test, clipboard copy), plus share.
- The editor screen reads nothing but this contract. That is what lets the iOS harness stub
  it, just as the web harness stubs the web's hook.
- **Every gate asks the permissions module.** No screen compares roles. The controller and the
  session refuse what the role does not allow, as the web does.
- Sheet state follows the web's phone rules: selecting someone raises the sheet, an arrow tap
  leaves it as it was, picking turns it into the question, and cancel puts it back.

### Lifecycle (new, app-only)

- **Going to the background:** the controller asks the session to flush its debounced writes
  (field edits, rename) at once, without disposing it. The session gains this flush. Its
  dispose already flushes, and from now on it uses flush.
- **Coming back to the foreground:** if the access token has expired or will within five
  minutes, the session is restored first, because the proactive refresh timer does not fire
  while the app is suspended. Then the tree's snapshot is reloaded and live sync reconnects
  with the current token. Pending local ops survive the reload, as they do today.
- The app restores the screen it was on (the tree, the open person, the viewport) from memory
  when it resumes. Restoring it after the system has ended the app is out of scope.
- A dropped connection reconnects through the provider's own retry. When the token it carries
  has expired, the controller rebuilds the connection with a fresh one.
- The app shows nothing about connection state beyond what the web shows. The web shows
  nothing, so neither does the app.

### Session (the one server change)

- **The app keeps its refresh token in the Keychain, not in a cookie jar.** The server gains
  a native-session variant of its session routes. When the client says it is native (by a
  request header), sign-in by code, dev login and refresh return the refresh token in the
  response body and set no cookie. Refresh and logout accept it in the body. Everything else
  about refresh is unchanged: tokens are hashed at rest, rotated on every refresh and revoked
  on logout. The cookie flow the web uses is unchanged.
- The access token stays a bearer header on REST and a query parameter on the WebSocket, with
  the same one-hour life.
- The app writes the rotated refresh token to the Keychain before it uses the new access
  token. A refresh whose response never arrives leaves the old token, which the server has
  already revoked. The app then signs out cleanly and does not retry in a loop.
- Logout deletes the Keychain item even when the server cannot be reached.
- The Keychain item is readable after first unlock and does not move to another device.
- This server change ships first, alone, and the web keeps working untouched.

### Sign-in

- The number step reuses the core's phone-number rules: the country table, digits only,
  formatting as you type, the caret measured in digits, the paste rule, the length cap and
  E.164 conversion. The field uses the number pad.
- The code field asks iOS for the one-time code from Messages (the one-time-code content
  type), so the texted code is offered above the keyboard. The web's OTP widget is not
  ported.
- The same sentences as the web for every refusal: an incorrect or expired code, wait before
  asking again, a half-typed number.
- **Dev login guards mirror the web's three:** the server route 404s in production; the test
  fixture file is not bundled into a release build; and the buttons exist only in development
  builds. To check the second, the release bundle is searched for a fixture phone number,
  the way the web's README checks its bundle.

### Invite links (universal links)

- **The link keeps its current shape**: the web origin with a `join` query parameter. Links
  already sent go on working, on the web and in the app.
- The web host serves an Apple app-site-association file claiming its root path when it
  carries a `join` query, and nothing else. Every other web address stays in the browser. The
  app declares the web domain as an associated domain.
- The app reads the token from the link and follows the web's join flow: signed in, join and
  open the editor; not signed in, sign in first, then join and open.
- In development there is no associated domain on localhost. The app also accepts a
  development-only custom scheme carrying the same token, so the join flow can be tested on
  the simulator.
- The share screen builds the link from the configured web origin, not from wherever the app
  happens to be running.

### Share

- The invite screen keeps the web's layout and words: tree name, "Invite by link", the role
  pill and "copy" with its confirmation line. It adds a "share…" control beside "copy" that
  opens the system share sheet with the link and a short line naming the tree.
- The role pill cycles in the permissions module's order, which is the web's. A role higher
  than the inviter's own is refused by the server, and the app shows that refusal.

### Configuration

- The API base URL, the WebSocket base URL and the web origin for links come from the
  build's configuration. Development builds point at the local stack on the Mac running the
  simulator (API on 4000). A physical device needs the Mac's address. Production values wait
  on the open hosting decision (see Further Notes).
- App Transport Security stays on. Only development builds carry a plain-HTTP exception for
  the local stack.

### The canvas

- **One gesture surface:** one finger on empty canvas pans, two fingers pinch about their
  focal point, and a tap selects. One finger on a box drags it if the role allows and the
  editor is not picking. Otherwise it pans. Zoom is limited to 0.4–2, as on the web.
- **One transform:** the viewport (x, y, zoom) is a UI-thread value. The lines, the junction
  markers, the dotted ground and the generation guides are drawn in one screen-sized GPU
  canvas transformed by that value. The person boxes, chips and anything you can press are
  native views in a layer transformed by the same value. Neither re-renders React while you
  pan or pinch. React state learns the viewport when a gesture ends.
- **Sharp at every zoom:** text on boxes must stay crisp up to zoom 2. If scaling the views'
  layer blurs text, the box layer re-renders at the settled zoom when the gesture ends.
- **Framing and centring** (search results, family steps, tapping a person) use the core's
  framing module for where the viewport lands, and animate it on the UI thread. With Reduce
  Motion on, they jump.
- **Dragging** follows the finger on the UI thread and commits one move on release, through
  the same snapping to generation lines the web uses when the guides are on.
- **Fading:** everyone outside an active highlight, family or picking is drawn at the web's
  faded opacity, and stays tappable.
- **Box contents** match the web: the hatched portrait slot with the initial, the given names
  over the surname on two lines, fitted by the core's fit rules and measured with the
  platform's text layout, and the dates in the typewriter face.
- Large trees: the canvas mounts every person, as the web does. Only boxes near the viewport
  need to be drawn if a large tree is slow, but that is not part of this spec.

### The look

- **Tokens:** the app's colours, type scale, radii, spacing and shadows come from the design
  system's front matter as one token module. No colour or size is written at a call site.
- **Fonts:** Gaegu, Patrick Hand and Spline Sans Mono are bundled.
- **The handwriting fallback:** React Native takes one font per text run, with no CSS-style
  fallback chain. So a pure function in the core chooses the handwriting face per string:
  Gaegu when it has every glyph in the string, Patrick Hand otherwise. A Vietnamese name is
  therefore drawn in one hand, never in Gaegu with system-font holes. The web falls back per
  glyph, so this is a visible difference (see Further Notes).
- **The inked shape** draws a vector path from a design-system radius token (four corners,
  horizontal and vertical radii), with its fill, its 2, 2.5 or 1.5 point ink line, and its
  hard offset shadow. Every wobbly container (card, button, choice, tree row, field, person
  box, chip, the sheet's top) is built on it, because native views cannot draw elliptical
  per-corner radii.
- **Dashed lines** (selection ring, hint, dashed ring for an unrecorded sex, a former
  marriage) are drawn, never imitated with a border style.
- **Press feedback:** an inked control sinks one point down and right while pressed. There is
  no hover state.
- **Touch targets:** every press is at least 44 points where the web's phone specs ask for
  44. The parents-note names follow the web's own line-height rule instead.
- **Light only:** the notebook is drawn the same whatever the system appearance.
- **Status bar and safe areas:** the top bar sits under the status bar, and the sheet and
  family bar stay clear of the home indicator.

### Words

- The app uses the web's strings: titles, buttons, hints, refusals, accessibility labels and
  the sentences of an entry. Strings that the core builds (refusal reasons, family
  descriptions, position words, "who is Dan's parent?") come from the core and are not
  retyped. Strings written in the web's components are copied, and the harness tests assert
  them by text, so drift shows up as a failing test.

### What does not change

- No new roles, no new permissions, and no change to how roles are checked on the server.
- No schema change, no migration and no new TreeEvent. The app writes through the same REST
  routes and WAL as the web.
- No change to the web's behaviour. The web's only changes are internal: it imports the core
  package, its sync hook wraps the shared module, and its flow builders map from the canvas
  model.

## Testing Decisions

The owner chose these three seams on 2026-10-26.

### What a good test is here

- It asserts what a person sees and what the tree was asked to do: which controls are on
  screen for which role, what a refusal says, which command the session received, what the
  tree holds afterwards, and what a second client sees.
- It never asserts which gesture library, drawing library or storage library was used, or how
  the canvas keeps its transform.
- On the app it finds controls by their accessibility labels and visible text, the same words
  the web uses. A control VoiceOver cannot find is a control the tests cannot find.
- Geometry (where a family is framed, where auto-layout puts a branch, where a junction sits)
  is asserted in the core's unit tests, not by measuring pixels in a simulator.

### Seam 1: the Tree session over its in-memory transport (node:test, existing)

- This is the existing seam. It moves with the core and covers both clients at once.
- New coverage:
  - flush sends every debounced field edit and a pending rename at once, and the session
    keeps working afterwards;
  - nothing is sent twice when the debounce timer would have fired after a flush;
  - dispose still flushes, now through flush;
  - a reload after resuming keeps pending local ops over the new snapshot, which is the
    existing rule and is tested here in the order the app uses it.
- The core's other unit tests (FamilyGraph, layout, families, candidacy, search, framing,
  highlight, guides, relations, permissions, phone number, recently viewed, delete flow,
  flow nodes and edges re-pointed at the canvas model) move with their modules. They are not
  a new seam.
- New pure functions get table tests in the same suite: the handwriting face chooser (ASCII,
  Vietnamese, mixed, empty), and the canvas model's line routes compared with React Flow's
  for the existing fixtures.
- The auth client's retry and single-flight refresh are tested here with a stub fetch and
  both refresh carriers: a 401 refreshes once and retries once, two 401s at once share one
  refresh, and a failed refresh signs out.

### Seam 2: the iOS editor harness (Maestro on the simulator, new)

- The app gets a harness build: the real editor screen, and the real dashboard and invite
  screens, mounted over a stubbed tree controller that records every action to an on-screen
  readout. No server, no auth and no Yjs are involved. It is a port of the web's editor
  harness, and it takes the same fixtures as launch arguments: a family, a viewer, a refusal
  of removals, applying chip actions, and the larger fixtures (sides, clan) the web specs
  use.
- Flows are Maestro YAML, run against the harness build on the simulator. Maestro is Expo's
  documented route for end-to-end tests. It is black-box, which suits tests that only look
  at what a person sees.
- **There is one flow file for each web phone spec**, named after it, plus the wide-screen
  specs whose behaviour the phone shares. That covers: entry, family browser, highlight, pan,
  relative choice, search, share, read-only, nicknames, partners, parents, descendants,
  delete, drag and generation guides. Each flow covers the same tests its web spec does,
  except tests about a wide screen, a keyboard or hover, which have no phone counterpart.
  Sign-in, dashboard delete and rename flows answer API calls from a local stub, as the web
  specs mock them.
- The app's own additions are covered here too: the share sheet opens with the link; flush on
  backgrounding (background the app mid-edit and the readout shows the write); and a join
  link received while signed out leads through sign-in and then into the tree.
- Prior art: the web's editor harness and its Playwright specs, especially the mobile-*
  specs. The readout is the same idea as the web harness's command log.

### Seam 3: live sync against the local stack (simulator, new)

- One flow, modelled on the web's canvas-sync spec. A development build of the app signs in
  by dev login with a native session, joins a scratch tree by invite link and opens it. A web
  client (Playwright) opens the same tree as the second test user. Then:
  - an edit on the web appears in the app;
  - an edit in the app appears on the web;
  - both clients show each other in presence;
  - a person removed on the web leaves the app's canvas and closes its entry;
  - the app put in the background and brought back catches up on an edit made while it was
    away;
  - the native session refreshes and logs out against the real server.
- **Safety, from the project's rules:** the test creates its own tree over the API (dev login
  for a token, then create a tree) and reaches it only by its invite link. It never opens a
  tree from the dashboard, and never removes a person, edge or tree it did not create in that
  run. It deletes its tree before it asserts, collecting what it observed first, so a
  failing run still tidies up. Its tree's name starts with "ZZ e2e", like the web's.
  Afterwards, listing trees with a dev-login token shows none by that name.
- This is the only test of the server's native-session change. The server's existing collab
  tests still cover the WAL and the rooms.

### Running them

- Core and web: unit tests, the test type check, lint on what changed, and the web's
  Playwright specs with the line reporter. Take a baseline before the core moves. About a
  dozen Playwright specs and some lint errors were already failing on 2026-09-29, so judge a
  suspected regression by reverting the change, not by assuming.
- App: the harness build and its Maestro flows on one pinned simulator model. Seam 3 needs the
  local stack running and is run on its own.

## Out of Scope

- iPad, Android, Mac and the wide-screen layout (sidebar, keyboard shortcuts, hover). React
  Native makes Android close, but nothing here tests it.
- Any behaviour the web does not have. That includes undo (the web has none in its interface),
  comments, adding photos, a connection indicator and haptics. When the photos spec ships on
  the web, the app follows it in its own spec.
- Push notifications, widgets, Siri, Spotlight and contacts import.
- Editing while offline, and queueing edits made without a connection.
- Restoring the screen after the system has ended the app.
- Drawing only the boxes in view on very large trees.
- Sign in with Apple or any other sign-in. Phone and code is fixed.
- App Store listing, screenshots, pricing, privacy labels and review.
- Choosing where the server and the web are hosted in production.
- New server routes, schema changes or permission changes, beyond the native-session variant
  and serving the association file.

## Further Notes

### Why React Native and not SwiftUI or a web shell

- **SwiftUI** would feel the most native, but every rule would exist twice: layout's strict
  columns, candidacy, search's tiers and diacritic folding, families, highlight sides,
  permissions and the session's pending-op reconciliation. Yjs would also go over a
  different library speaking the same protocol. Each of those rules was argued over and
  settled, and two copies would drift without anyone seeing it.
- **A Capacitor shell** would be identical by construction and the cheapest option, but the
  canvas would stay a web view under a finger. The cookie session would need native help
  anyway. Apple also rejects apps that are mainly a repackaged website (guideline 4.2).
- **React Native** reuses about four thousand lines of tested core unchanged, including the
  first-sync rule and the compatibility paths for old trees. It rebuilds only the screens and
  the canvas, natively. The cost is that every screen is built a second time, and keeping
  them identical becomes a testing job, which is why seam 2 mirrors the web's specs one for
  one.

### Deliberate differences from the web

- **The app opens on the list of trees when a session restores.** The web always starts on
  the landing card. Opening an installed app onto a card that asks you to log in, when you
  already are, would feel broken.
- **The handwriting fallback is per name, not per glyph.** On the web a Vietnamese name mixes
  Gaegu with Patrick Hand letter by letter. In the app a name that needs Patrick Hand is set
  wholly in it. This is a visible difference, and the owner may want to see both before it
  ships.
- **"share…" beside "copy"** on the invite screen.
- **Stale copy is copied faithfully.** The landing card's sub-line says "you'll need a tree-id
  + password", which has not been true since phone sign-in. The app copies the web's words as
  they stand. Fixing them is a web change that both then follow.

### Things that follow from the decisions

- **Refresh rotation and the Keychain.** If the app is ended between the server rotating a
  refresh token and the Keychain write, the old token is already revoked and the person is
  signed out. That is rare, safe and recoverable with a code. It is the price of rotation,
  which the web pays the same way with its cookie.
- **Two devices, one account, one avatar.** Presence groups by account, so a person on their
  phone and laptop at once is one avatar showing two sessions, as two web tabs are today.
- **Old trees.** A tree whose persisted live document still carries the pre-union edge
  spelling or retired partnership kinds opens the same in the app, because the app runs the
  web's normalisers.
- **A web deploy and an app release drift apart in time.** The app on someone's phone may be
  a version behind the server. The server already treats role names and union kinds as data
  the client interprets, and the core degrades what it does not recognise (an unknown role
  reads as viewer, an unknown union kind as marriage). An old app therefore fails safe
  against a newer server.

### Open decisions this depends on

- **Production hosting** for the API, the WebSocket and the web origin. Universal links need
  an HTTPS web domain serving the association file, and a release build needs real URLs.
  Development and the simulator do not.
- **The product's name.** The App Store needs one. The interface says "our family tree", and
  neither that nor "family-roots" has been confirmed.
- **An Apple Developer account** to sign builds and claim the associated domain.

### Not checked

- That React Flow's path helpers load in Hermes without a DOM, or how much a port would need.
- That y-websocket and lib0 run in Hermes with only a random-values polyfill.
- That dagre lays out a large tree fast enough on an older iPhone.
- That npm workspaces at the repository root leave the web with a single copy of React. The
  web uses React 19.2, and the Expo SDK chosen must pair with a compatible React.
- That iOS offers the texted code above the keyboard for the Twilio sender in use.
- That scaling the box layer up to zoom 2 blurs text enough to need the re-render after a
  gesture.

### There is no issue tracker

This file is the issue, and `ready-for-agent` in its front matter is the triage label.
