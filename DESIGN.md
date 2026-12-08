---
name: rootedbranches
description: A shared family notebook — ink on paper, one highlighter, handwriting for people and typewriter for facts.
colors:
  ink: "#2b2b2b"
  ink-soft: "#6a6a63"
  ink-faint: "#74746d"
  highlighter-gold: "#f2c14e"
  gold-deep: "#c9a227"
  gold-ink: "#5a4d18"
  gold-wash: "#fff7d6"
  danger: "#a23b3b"
  danger-deep: "#7d2d2d"
  danger-ink: "#7a5454"
  danger-wash: "#fdf4f4"
  desk: "#e7e5df"
  paper: "#fdfdfb"
  canvas: "#fbfbf8"
  bar: "#f7f7f1"
  field: "#ffffff"
  field-locked: "#f1efe8"
  rule: "#cfcfc7"
  rule-strong: "#b8b6ad"
typography:
  display:
    fontFamily: "'Gaegu', 'Patrick Hand', cursive"
    fontSize: "27px"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0"
  headline:
    fontFamily: "'Gaegu', 'Patrick Hand', cursive"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0"
  title:
    fontFamily: "'Gaegu', 'Patrick Hand', cursive"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "'Gaegu', 'Patrick Hand', cursive"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.3
  data:
    fontFamily: "'Spline Sans Mono', ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Spline Sans Mono', ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.04em"
rounded:
  sm: "8px"
  md: "10px"
  lg: "12px"
  pill: "18px"
  sheet: "20px 20px 0 0"
  wobble-field: "9px 7px 10px 8px / 7px 10px 8px 9px"
  wobble-node: "11px 9px 12px 8px / 8px 12px 9px 11px"
  wobble-button: "12px 9px 13px 8px / 8px 13px 9px 12px"
  wobble-choice: "13px 10px 14px 9px / 9px 14px 10px 13px"
  wobble-card: "18px 14px 20px 12px / 12px 20px 14px 18px"
  leaf: "50% 50% 50% 4px"
spacing:
  tight: "6px"
  row: "10px"
  group: "14px"
  section: "20px"
  card: "28px"
components:
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-card}"
    padding: "30px 28px"
  button-primary:
    backgroundColor: "{colors.highlighter-gold}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.wobble-button}"
    padding: "14px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
    rounded: "{rounded.wobble-button}"
    padding: "11px"
  button-danger-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    typography: "{typography.title}"
    rounded: "{rounded.wobble-button}"
    padding: "11px"
  button-danger-quiet-hover:
    backgroundColor: "{colors.danger-wash}"
  button-plain:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "11px 13px"
  choice-primary:
    backgroundColor: "{colors.highlighter-gold}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-choice}"
    padding: "20px"
  choice-secondary:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-choice}"
    padding: "20px"
  tree-row:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-choice}"
    padding: "13px 16px 12px"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-field}"
    padding: "11px 12px"
  input-disabled:
    backgroundColor: "{colors.field-locked}"
    textColor: "#5f5f58"
  person-node:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.wobble-node}"
    width: "140px"
    height: "58px"
    padding: "0 8px"
  chip:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
  person-entry:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-soft}"
  hint-note:
    backgroundColor: "{colors.gold-wash}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  option-active:
    backgroundColor: "{colors.highlighter-gold}"
    textColor: "{colors.ink}"
  pair-choice-current:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    padding: "4px 11px"
  calendar-row-today:
    backgroundColor: "{colors.highlighter-gold}"
    textColor: "{colors.ink}"
    padding: "6px 12px 6px 10px"
---

# Design System: our family tree

## Overview

**Creative North Star: "The Family Notebook"**

This is a notebook that gets passed around a family and added to. Names are written in by hand. Dates, phone numbers and roles are typed. Every box is an inked outline on paper, and there is one highlighter in the pencil case, used for the thing you are meant to do next and the thing you are pointing at. Nothing else on the page is coloured unless it is about to remove something, save the two marks the owner asked for: 🎂 and 🕊️ in the Calendar view, and the 🕊️ a relative presses in the quiz.

The mood is playful and careful at once. Playful shows in the hand: lowercase copy, corners that are never quite even, a pen line that wobbles. Careful shows in what the system refuses to be casual about: a control that deletes is red and says so, a field you may not change is visibly locked, and a person who fades out of view never looks like a person who was removed. The interface is quiet until needed. Boxes are plain and stay out of the way; only the main action and the current selection speak up.

It must never look like genealogy software (dense record forms, data tables, pedigree charts), like corporate SaaS (clean sans-serif, blue accents, soft grey cards under blurred shadows), or like a children's app (bright primaries, mascots, bubbly shapes). The hand-drawn quality is a working notebook, not a cartoon.

**Key Characteristics:**
- Ink outlines on off-white paper; almost no fills.
- One accent, Highlighter Gold, reserved for the main action and the current selection.
- Two faces with two jobs: handwriting for what people say, typewriter for what the system records.
- Corners with four slightly different radii, so nothing looks machine-cut.
- Hard, un-blurred offset shadows that mean one sheet is lying on another.
- Dashed lines for anything provisional or pointed-at: a selection ring, a focus ring, a hint, a placeholder.

## Colors

Graphite ink and warm off-white paper, with one highlighter and one red pen.

### Primary
- **Highlighter Gold** (`highlighter-gold`): the single accent. It fills the one main action on a screen (Create a new tree, New family tree, ＋ Person, Share, Send code) and whichever option or row is currently on (the active highlight reading, the active search result, an active toggle). In the Calendar view it fills today's rows, the day being pointed at.
- **Gold Deep** (`gold-deep`): the line version of the same accent. The dashed ring round the selected person, the keyboard focus ring, the frame of a focused field, the border of a gold option, the caret.
- **Gold Ink** (`gold-ink`): small text that sits on gold or on the gold wash, where grey would go muddy.
- **Gold Wash** (`gold-wash`): the paper of the hint note in the corner of the canvas, and the ground of Share on a dashboard row: the highlighter's colour without its weight, so it answers to the editor's gold Share while "New family tree" stays the one full gold thing.

### Secondary
- **Red Pen** (`danger`): destruction and errors only. Delete a tree, the bin that removes a person (in their entry and beside their box), the remove dialog, the frame of the tree lined up for deletion, error messages (among them the line under a person's dates when a date is refused, and the rule of the blank that holds it).
- **Red Pen Deep** (`danger-deep`): the border of a filled red button.
- **Red Wash** (`danger-wash`): the ground of the delete confirmation box and the hover of the outlined delete button.
- **Red Ink** (`danger-ink`): small text on the red wash.

### Neutral
- **Ink** (`ink`): every outline, every connecting line on the canvas, and all primary text.
- **Ink Soft** (`ink-soft`): secondary text. Labels, roles, dates, sub-lines, ✕ glyphs. It is the lightest grey that still reads on the paper.
- **Ink Faint** (`ink-faint`): placeholder text only.
- **Desk** (`desk`): the surface behind a card on the landing, sign-in, dashboard and new-tree screens.
- **Paper** (`paper`): cards, the sidebar, the phone sheet, floating panels.
- **Canvas** (`canvas`): the editor's dotted ground.
- **Bar** (`bar`): the editor's top bar.
- **Field** (`field`): anything you can type in or press that is not the main action: inputs, person boxes, plain buttons, list rows.
- **Field Locked** (`field-locked`): a field that can be read but not changed, and the hover wash on quiet controls.
- **Rule** (`rule`): the canvas dots, dashed dividers, the command-bar divider.
- **Rule Strong** (`rule-strong`): the border of a locked field, scrollbar thumbs.

### Named Rules
**The One Highlighter Rule.** Gold means exactly two things: "this is the main thing to do here" and "this is the one that is on". A screen has one gold action. If a second thing wants gold, one of them is not the main action.

**The Red Pen Rule.** Red appears only on something that removes data or reports a failure. A destructive control is outlined in red while it is merely available, and filled red only once there is something lined up to destroy.

**The Tinted Small Print Rule.** Secondary text on a coloured ground is tinted from that ground (`gold-ink` on gold, `danger-ink` on the red wash). Paper grey on colour is never used.

**The Two Marks Exception.** 🎂 and 🕊️, which mark a birthday and the day someone died in the Calendar view, are the only emoji in the app, and an exception to the rule that nothing is coloured unless it is the highlighter or about to remove something. The owner asked for them. The same 🕊️ is the toggle in the quiz's date row that says someone has died, also at the owner's request, and it is the one place a mark is pressed rather than read; until it is pressed the bird is drawn in grey. They are each platform's own emoji, so they look a little different on an iPhone, an Android phone and Windows. Nothing else gets a colour emoji or an icon drawn in colour.

## Typography

**Display Font:** Gaegu (with Patrick Hand, then cursive)
**Body Font:** Gaegu (with Patrick Hand, then cursive)
**Label/Mono Font:** Spline Sans Mono (with ui-monospace, monospace)

**Character:** A thin, loose handwriting next to a plain typewriter face. The handwriting carries warmth; the mono carries precision. Patrick Hand stands behind Gaegu because Gaegu has no Vietnamese glyphs, and without it every ễ, ơ and Đ in a name drops to the system cursive.

### Hierarchy
- **Display** (400, 27px, 1.1): the product name beside the leaf mark on the way in. Used once.
- **Headline** (700, 26px, 1.15): the title of a card screen — "Your family trees", "Sign in", "New family tree".
- **Title** (400, 19–21px, 1.2): the words on a main button, a choice, a tree's name in a row or in the top bar, the delete confirmation's question, a month's heading in the Calendar view.
- **Body** (400, 15–16px, 1.3): every other handwritten word — small buttons, chips, search results, hints, empty-state remarks. On a person box the name is set at 13px (given names) over 16px (surname) and shrinks to fit, never below 9px.
- **Data** (mono 400, 13px): values the system holds exactly — dates, phone numbers, the options in a select, notes.
- **Label** (mono 400, 10–11px, 1.4, 0.04em, written in capitals for field labels): field labels, roles, sub-lines, section heads, counts, the tree id.

### Named Rules
**The Two Hands Rule.** If a person would say it or name it, it is handwritten: names, titles, buttons, remarks. If the system records or measures it, it is typed: dates, numbers, roles, labels, ids. A date in handwriting or a button in mono is a mistake.

**The Own Leading Rule.** The page hands down a line-height in pixels sized for 18px text. Any text under 13px sets its own unitless line-height (1.3–1.5), or a wrapped line opens to more than twice its type size.

**The Readable Grey Rule.** No text is lighter than `ink-soft`, and no placeholder lighter than `ink-faint`. Both clear 4.5:1 on the paper; anything paler does not.

## Layout

There are two layouts.

**Card screens** (landing, sign-in, dashboard, new tree) are one card centred on the desk with 28px of screen padding around it. The card is 400–460px wide at most and takes the full width on a phone. It is centred with auto margins so a card taller than the window scrolls from its first line. Landing and sign-in are centre-aligned. The dashboard is a list to read down, so everything in it starts from the left edge.

**The editor** fills the window. A top bar carries the leaf (the way back to the list), the tree's name, the switch between the tree and the Calendar view, who else is here, and Share. Below it the canvas is a dotted sheet on a 20px grid. Things float over the canvas in fixed corners so they never fight: search top-left (260px), the hint or highlight note top-right (200px at most), the command bar bottom-centre with the parents note standing on it, zoom controls bottom-right. A details sidebar sits on the left: 320px open, 28px collapsed. It holds the open person's entry. It follows the selection: picking a person opens it on them, picking another keeps it open on the new one, and letting go of everybody (a click on the paper, ✕) folds it away. The people on the canvas do not slide as it opens and folds: folding moves nobody, and opening moves the tree right only as far as it must to keep anyone from being covered, and only while there is room on the right, so once room is made nothing moves again. Person boxes are a fixed 140 × 58px. Choosing Calendar lays the Calendar view over everything under the bar, sidebar and sheet included (see Calendar View); the canvas stays laid out beneath it, so nothing on it moves.

**Below 780px** the editor changes shape rather than shrinking. The sidebar becomes a sheet rising from the bottom, and search moves into it as the sheet's first line, pinned there whatever else the sheet holds: its answers come in beneath it, and with nobody open and nothing typed the sheet is the box and nothing more. The sheet has no handle and is never put away; ✕ on an entry takes it back down to the box. Open on a person, the sheet stops at 45% of the viewport height, so the canvas showing them keeps the larger share; their entry scrolls inside it under a pinned header and fades out over its last 22px. The room comes from the sheet, never from smaller type. Anything else in the sheet may take up to 70%. The command bar stays on the canvas, at its bottom centre, slimmer than on a wide screen and holding the family arrows alone. The zoom controls lose + and −, since two fingers zoom, and the guides toggle, since a phone's guides are always on; Fit, the lock and Auto-layout stay. The bar and the parents note keep clear of them and of the canvas's 16px gutters. Heights use `dvh` so the sheet is not cut off by a phone's URL bar.

Spacing has no formal scale. The steps that recur are 6px (inside a control), 10px (between rows in a list), 14px (between fields in a form, between a button and the link beside it), 20px (between sections of a card) and 28px (a card's own padding). Forms are left-aligned with each label directly over the start of its field.

## Elevation & Depth

Depth is paper lying on paper. A shadow is hard, un-blurred, and offset down and to the right, and it means this sheet sits on top of that one. The further the offset, the higher the sheet. Things drawn directly on a sheet — fields, rows inside a card, sections of a form — have no shadow at all.

### Shadow Vocabulary
- **On the canvas** (`box-shadow: 2px 2px 0 rgba(43, 43, 43, 0.1)`): person boxes, the chips around a selected person. The lowest sheet.
- **Floating control** (`box-shadow: 2px 2px 0 rgba(43, 43, 43, 0.12)`): the search field, the sidebar toggle, the highlight toolbar, the parents note.
- **Raised** (`box-shadow: 3px 3px 0 rgba(43, 43, 43, 0.14)`): main buttons, the gold choice, the command bar, the zoom controls, the search results panel.
- **Card** (`box-shadow: 5px 5px 0 rgba(43, 43, 43, 0.12)`): the one card on a card screen. The highest sheet.
- **Sheet** (`box-shadow: 0 -4px 0 rgba(43, 43, 43, 0.06)`): the phone sheet, which rises from below, so its shadow falls upward.
- **Gold** (`box-shadow: 2px 2px 0 rgba(201, 162, 39, 0.25)`): a focused field.
- **Red** (`box-shadow: 3px 3px 0 rgba(162, 59, 59, 0.18)`): the tree lined up for deletion.

### Named Rules
**The Paper on Paper Rule.** A shadow states that one sheet lies on another. It is never blurred, never centred, never coloured for decoration, and never put on something that is drawn on the sheet it sits in.

**The Lift and Press Rule.** An inked control lifts one pixel up and left under the pointer and sinks one pixel down and right when pressed (`translate`, 0.12s, `cubic-bezier(0.22, 1, 0.36, 1)`). A control that cannot be pressed right now does not move. Hover effects apply only where the device can hover.

## Shapes

Everything is an outline drawn in pen. The standard line is 2px of ink; the structural boxes (the card, main buttons, choices, the sidebar's edge, the phone sheet's top) are 2.5px. Inside a person box and the zoom controls the line thins to 1.5px.

Corners are uneven on purpose. The main containers each carry four different radii with different horizontal and vertical values, so a box looks drawn rather than cut: fields (`wobble-field`), person boxes (`wobble-node`), buttons (`wobble-button`), choices and rows (`wobble-choice`), the card (`wobble-card`). Small utility controls inside the editor use a plain 8–12px radius. Chips around a person are pills (18px). Avatars for people present in the tree are circles; a person's placeholder portrait is a rounded square hatched with diagonal stripes.

The mark is a leaf: a circle with one corner left nearly square (`leaf`), drawn as a 2px outline. It is the logo, the favicon, and the way home from the editor.

A dashed line always means provisional or pointed-at. Dashed gold is the selection ring, the focus ring and the hint note. Dashed grey is an empty photo slot, a tertiary button, a divider, and in a person's entry an empty blank or a hint. A marriage that ended is drawn as a dashed line between two people.

### Named Rules
**The Unruled Corner Rule.** A main container never has four equal corners. If a new box needs a radius, give it four, a pixel or two apart.

**The Dashed Means Not Fixed Rule.** Solid ink is a fact or a control. Dashes are attention, a placeholder, or something that is no longer so. Do not use a dashed line as plain decoration.

**The Three Underlines Rule.** Inside a sentence, a solid rule under words means they can be changed, a dotted one under a name goes to that person, and a dashed one marks something nobody has recorded yet. All three are 1.5px in Ink Soft. A word that is only being said is never underlined.

## Components

Components are quiet until needed: white or paper-coloured boxes with an ink outline, saying nothing until they are the main action or the current selection.

### Buttons
- **Shape:** uneven inked corners (`wobble-button`), 2.5px ink outline, a raised shadow.
- **Primary:** Highlighter Gold fill, ink handwriting at 20px, 14px padding, full width in a card. One per screen.
- **Plain:** white fill, 2px ink outline, 15px handwriting, plain 10px radius. Used for every secondary action in the editor.
- **Quiet pair:** two text actions side by side with the current one marked: the view switch ("Tree", "Calendar") and the Calendar view's filter ("Living", "Everyone"). Handwriting at 16px. The current one is drawn the way a field is, a 2px ink outline on white with uneven corners and its words in Ink; the other is words in Ink Soft that take the Field Locked wash under a pointer. Neither is gold: Share stays the top bar's one gold control, and in the Calendar view today's rows are the one gold thing. Neither lifts or sinks. Locked, a pair takes the Locked treatment and its choices stay tab stops. Each choice tells a screen reader whether it is the current one.
- **Danger:** outlined in Red Pen with red handwriting while it is only the way into deleting; filled Red Pen with paper-coloured text once a target is chosen. Removing a person starts at a bin, not a button: see Person Entry and Remove Dialog.
- **Leave and Delete:** the two ways off the list of trees, on one row under "New family tree", each half the row, Leave first. They are the only places a tree is left or deleted; the editor and the share screen offer neither. Leave is outlined in ink, not red, because leaving takes away only the person's own access. Armed, it becomes a plain white button, the chosen tree is framed in Gold Deep (pointed at, not about to be destroyed), the trees its owner holds dim and say so, and a press on the chosen one leaves it, with no name to type. Arming either one hides the other. On a phone both stay one line: the words drop to 17px and the bin glyph goes.
- **Locked:** 45% opacity, no shadow, no movement, default cursor. It stays legible so it reads as the next step and not as something broken.
- **Hover / Focus:** lifts one pixel and its shadow grows a pixel; pressed, it sinks and the shadow shrinks to 1px. Keyboard focus is a 2.5px dashed gold outline, 3px out.
- **Text link:** handwriting at 15px with a wavy underline in grey ("log out", "cancel", "done"). The wavy underline is the mark of a clickable word.

### Chips
- **Style:** white pills (18px radius) with a 2px ink outline and 13px handwriting. They appear around a selected person, one on each side: ＋ parent above, ＋ child below, ＋ partner right, ＋ sibling left, and a red-outlined bin at the corner, drawn slightly larger than the 13px words so its lid and ribs read.
- **New or existing:** ＋ parent and ＋ child ask a question before they add anyone. Pressed, the chip gives its place to two pills, "new" and "existing", side by side and together narrower than the person box, so the pair above a person stays clear of the bin. "existing" fills Highlighter Gold for as long as the canvas is waiting for someone to be picked, and takes the Locked treatment when nobody in the tree could be.
- **No third parent:** a person with two recorded parents has no ＋ parent chip at all. The other chips keep their sides.
- **Tags:** the same pill at 14px radius, for a nickname or for a relative inside an open clause of a person's entry, each carrying the ✕ that unrecords it.

### Cards / Containers
- **Corner Style:** the most uneven corners in the system (`wobble-card`).
- **Background:** Paper on the Desk.
- **Shadow Strategy:** the Card shadow, the highest sheet. There is one card per screen and cards are never nested.
- **Border:** 2.5px ink.
- **Internal Padding:** 30px top and bottom, 28px at the sides.
- **Choices and rows:** inside a card, a choice is an inked box (`wobble-choice`) holding a handwritten line over a typed sub-line. On the landing screen there are two, centred, 20px padded, one gold and one white. On the dashboard each tree is the same box set tighter and from the left. A tree the person may share carries a small Share on its right end (Gold Wash, 2px ink, 17px handwriting, drawn 34px and pressed at 44px) that opens that tree's invite link and who has access; it is a sibling of the row, not inside it, rises with the row under the pointer, and is never full gold. A viewer's or commenter's row has none, and no row has one while a tree is being picked for deletion. A long list scrolls inside the card and fades out over its last 22px, so a row cut off by the edge reads as more to scroll to.
- **Confirmation box:** a red-outlined box on the red wash, sitting directly under the list it refers to, asking for the tree's name to be typed back.

### Inputs / Fields
- **Style:** white, 2px ink outline, uneven corners (`wobble-field`), 11px by 12px padding. Names are typed in handwriting at 18px; dates and other exact values in mono at 13px.
- **Label:** mono capitals in Ink Soft, left-aligned directly above the field.
- **Focus:** the frame turns Gold Deep and gains a gold shadow. A field made of several parts (search, the phone number with its country picker) carries the frame on its wrapper and turns gold as one.
- **Disabled:** Field Locked ground, Rule Strong border, darker grey text. Still legible, visibly not a place to type.
- **Select:** the same field with one drawn ink chevron on the right, replacing each platform's own arrow.
- **In a sentence:** a person's details are not framed fields. See Person Entry for the blank.

### Navigation
- **Top bar:** Bar-coloured strip with a 2px ink rule beneath. Left: the leaf (22px, fills gold on hover, goes back to the list of trees), the tree's name in handwriting, the tree id in small mono. Then the view switch, "Tree" and "Calendar", a quiet pair (see Buttons), locked while a relative is being picked. On a desktop it stands in the middle of the screen, sliding left of centre only when the bar runs out of room; on a phone it follows the name, which needs every bit of room it can get there. Right: overlapping circular avatars of who is present, then a small gold Share button, which opens the Share Dialog over the canvas rather than leaving it. A long tree name trails off before the switch, the avatars or Share is pushed out of the bar. The bar stays whichever view is under it, and a tree always opens on the canvas.
- **Phone:** the same bar without the tree id. The switch is set at 15px and drawn no taller than the bar, but each of its choices takes a press 44px tall: the part a thumb can hit is bigger than the part drawn.
- **Sidebar:** Paper, 2.5px ink rule on its right edge, collapsed to a 28px strip by a small round toggle. Its header, the open person's photo, name and ✕, stays put while the entry scrolls. The phone sheet pins the same header, with a short paper fade under it so a line scrolling beneath dissolves rather than being cut through.

### Person Box
The unit of the canvas. A fixed 140 × 58px white box with a 2px ink outline, uneven corners and the lowest shadow. Inside: the portrait slot, a 30px square that is hatched and holds the person's initial until their photo has arrived, then holds the photo cropped to fill it, at the same size so nothing on the box moves; then the name on two handwritten lines (given names in a softer ink above, surname in full ink below) and the years in small mono, "1952–2011" or "1952", however much of a date is recorded. A date written before dates had fields is shown as it was written. The photo is only shown here: a press on it is a press on the person, and beside a written name it says nothing to a screen reader. Selected, it gains a dashed gold ring 6px outside it and the chips appear. Outside an active highlight it fades to 22% opacity and stays clickable. Lines between people are 2px ink; a marriage is marked by a small outlined heart on the line.

### Person Entry
The details panel, in the sidebar and in the phone sheet. It is a few sentences about one person rather than a form, and it is changed where it stands. From the top: a 44px photo, the name as its title (handwriting, 24px, 700) with the sex sign beside it and what they are also known as beneath, and “This is me” under that; then one line per kind of fact (born and died, child of, sibling of, married to, parent of); then notes. The bin that removes them stands in the header between the name and ✕, frameless, in Red Pen, the size of the ✕ (44px to a finger); in the phone sheet it is pinned with the header, so it is in reach however far the entry has scrolled. The sentences are set in Ink Soft at 17px, and what is recorded in them (a name, a date) in Ink, so the facts are what the eye lands on. On a phone the sentences are 20px and every field at least 16px, the size below which a phone zooms the page into a field.

- **Photo:** the 44px portrait slot. Empty, it is hatched with the initial inside a dashed grey outline, the mark of something not filled in; a photo is a fact, so once there is one its outline is solid ink. Its text alternative is the person's name. For someone who may change it (an editor on anyone, anyone else on the person they marked) the slot is the control, lifting under a pointer like a button. Empty, a press opens the device's own picker, asked for JPEG and PNG only. With a photo, a press opens a small inked card under the slot with "choose another" and, in Red Pen, "remove"; a press anywhere else or Escape puts it away. Remove acts at once. A chosen file that will not do is refused in a line of its own under the whole header, in Red Pen handwriting at 15px, and the crop does not open. For anyone else the slot is the photo or the initial and nothing to press.
- **This is me:** a quiet word under the name, handwriting at 15px (17px in the phone sheet), in Ink with the wavy underline of a word that can be pressed. It is not a button, because saying who you are is not what anyone opens the entry to do, and it is not on the canvas. On the member's own person the line reads "this is you · This isn't me". On a person someone else has marked there is nothing, so nobody is told that anyone has. A press acts at once; if someone else has just taken the person, the line says so in Red Pen.
- **Blank:** a typed value is a field inside the sentence, as wide as what is in it, with a 1.5px rule under it and no frame. Names are in handwriting, dates and notes in mono, and the hint an empty blank shows is in handwriting. It is always a field, never text that turns into one. Focused, its rule turns Gold Deep.
- **Picked blank:** a value chosen from a list (a month, a day) is a blank too. Its words are drawn with the same rule, and a real select is laid over them unseen, as on the sex sign, so a phone brings up its own picker and nothing here draws a menu. Empty, it says what belongs in it ("month", "day") in handwriting in Ink Faint over a dashed rule, like a typed blank's hint. Focused from the keyboard, its rule turns Gold Deep.
- **Dates:** the born-and-died line reads "Born [month] [day], [year], died [month] [day], [year]", each date three blanks standing in the sentence. The month and the day are picked; the day cannot be opened until there is a month, and offers only the days that month has. The year is typed: digits only, four at most, with the number pad on a phone. Each date keeps its word and its blanks on one line, so the line breaks between the two dates and never inside one. The date of death is optional and looks it: three empty blanks with the same hints, and nothing more made of them.
- **Refused:** a choice that breaks a rule (a day that never happened, a date later than today, a death before the birth) is not saved. The blank's rule turns Red Pen, and one line under the dates, in Red Pen handwriting at 15px, says why. A year left half-typed goes back to what was saved when the blank is left. The same line in Ink Soft says when a change of month or year cleared a day it no longer has. The line is announced politely and takes no room when it is empty.
- **Written before the fields:** a date entered before dates had fields stands after its empty blanks as "(written 3:4:1980 before dates had fields)", the words in Ink Soft and the old text in Ink and mono. The first thing saved in that date's blanks replaces it. Nothing replaces it by itself.
- **Clause:** a list of relatives, or of nicknames, is a sentence until the words in front of it are pressed. Then it opens in place: each name becomes a tag carrying the ✕ that unrecords it, a picker and a small gold Add appear beneath, and "done" puts it away. One clause is open at a time, and its words carry a 2px Gold Deep rule while it is.
- **Hints:** a fact nobody has recorded gets no line of its own. The empty clauses are gathered into one line of hints ("add parents · add a partner"), each of which opens its clause ready to add.
- **Sex sign:** ♀ or ♂ in Ink Soft beside the name, with the platform's own picker laid over it unseen. Unrecorded, it is a small dashed ring for someone who may change it and nothing at all for a reader.
- **Reader:** someone who may not edit gets the same sentences as plain text: no rules, hints, pickers or ✕, and nothing said about what is not recorded. Names still go to their person. Dates are said in words, as far as they are recorded ("Born March 14, 1952, died 2011.", "Born March 1952.", "Died 2011."), and a date written before the fields as it was written.

### Remove Dialog
One of the app's four dialogs (the others are the Crop, the Share Dialog and the Quiz), and every way of removing a person ends at it: the bin in the entry, the bin by the selected box, and the Delete key on a wide screen. A press only asks. It is the dashboard's type-the-name box lifted off the page: the same 2.5px Red Pen frame on Red Wash, the card's uneven corners, and the card's 5px shadow in red, over the page dimmed in ink at 32% and never blurred. It is a real modal (`showModal`): the page behind is inert, Tab stays inside, Escape or a press on the dimmed page cancels, and focus goes back to what opened it.

- **Title:** the drawn bin and "Remove “Ann”?" in Red Pen handwriting, 23px, 700.
- **Warning:** handwriting at 18px in Red Ink, large enough to be read rather than skipped. It says the person comes off the tree for everyone who shares it, how many relationships go with them (their parents, partners and children), that the people at the other end stay, and that nothing in the editor brings them back. Their name in it is in Ink.
- **The name, typed back:** a mono-caps label ("TYPE THEIR FULL NAME TO CONFIRM") over a white handwriting field that has the focus as the dialog opens. It matches when trimmed and otherwise exact, capitals and accents included, with two allowances for differences nobody can see: a run of spaces is one space, and accents compare the same however the keyboard composed them. Someone unnamed is confirmed by typing "remove". A full-length answer that is still wrong gets one mono line in Red Pen, "not quite — capitals and accents count", in a line kept open for it so nothing jumps.
- **Buttons:** "Remove forever", filled Red Pen and Locked until the name matches (Enter does nothing until then), with "cancel" as a wavy-underlined link beside it.
- **On a phone:** it stands at the top of the screen, set a little tighter, leaving as much of it as can be above the keyboard; the keyboard's Enter is labelled "go".

### Crop
The step between choosing a picture and saving it, opened from the photo in a person's entry, or from the quiz's photo step. It is the remove dialog's frame drawn in ink rather than Red Pen, because nothing is lost here: Paper ground, a 2.5px ink outline, the card's uneven corners and its 5px shadow, over the page dimmed in ink at 32% and never blurred. It is a real modal (`showModal`): the page behind is inert, Tab stays inside, Escape or a press on the dimmed page cancels, and focus goes back to the photo. While it is open the Delete key removes nobody, wherever the focus is. If the person leaves the tree it closes with nothing saved. Opened over the quiz it stands over the quiz's own sheet, one modal over another: Escape closes the crop and the quiz stays where it is.

- **Title:** "A photo of Ann" in handwriting, 23px, 700.
- **Picture and frame:** the picture fills a square stage with a 2px ink outline and uneven corners, and starts centred, scaled so the frame is just covered. The frame is square with a portrait's rounded corners, outlined in 2.5px dashed Highlighter Gold: until "use photo" it is only a suggestion. Outside it the picture is dimmed in ink, not hidden, so one face can be found in a group. The picture is the right way up, as the file says; there is no rotate.
- **Moving and zooming:** drag, or the arrow keys once the frame has the focus, which it takes as the picture appears; pinch, the wheel, the + and − keys, or the slider. The picture never leaves a gap in the frame. Zoom runs from just covered to five times that, or until the frame would hold fewer than 64 of the picture's own pixels across. The slider is the platform's own range input in Gold Deep, after the word "zoom" in Ink Soft handwriting, and is disabled for a picture too small to zoom.
- **Buttons:** "use photo", the one primary button, with "cancel" as a wavy-underlined link beside it. While saving it takes the Locked treatment and says "saving…". A save that fails keeps the crop open with the reason in Red Pen handwriting at 15px, in a line kept open for it so nothing jumps, and "use photo" can be pressed again.
- **On a phone:** the whole screen, with no outline, corners or shadow: the picture as large as the width allows, and the slider and buttons under the thumb. Over the quiz on a phone it is the same whole screen, standing over the quiz's.

### Share Dialog
What the editor's Share opens: the tree's invite link and only what is needed to send it, over the canvas, so a link is sent without anyone losing their place in the tree. Who has access, the links still working and taking either back stay on the share screen, one link away. It is the Crop's frame in ink (Paper, 2.5px ink, the card's uneven corners and 5px shadow, the page dimmed in ink at 32% and never blurred), because nothing is lost here, and it rises the way the Remove Dialog does. It is a real modal (`showModal`): the page behind is inert, Tab stays inside, Escape, ✕ or a press on the dimmed page closes it, and focus goes back to Share. While it is open the canvas's keys stand down. Everything in it starts from the left edge.

- **Title:** Share “Nguyen Family Tree” in handwriting, 23px, 700, with the person entry's ✕ at the right end of its first line: mono, Ink Soft, a Field Locked wash under the pointer, and a 44px press to a finger.
- **The sentence:** "Anyone with this link joins as Can edit. It works for a week, or for ten people." Handwriting at 17px in Ink Soft, with the role in Ink because it is the fact that matters.
- **The link:** typed in mono at 12px (13px to a finger) in a white inked box, trailing off rather than wrapping. A press selects the whole of it. While it is being made the box is greyed and says "making a link…" in handwriting.
- **Role:** the share screen's role pill beside the link. Each press steps through the roles this person may hand out, and the uncopied link it replaces is revoked.
- **Quiz them when they join:** a toggle (`aria-pressed`) under the link and its role, here and on the share screen, off to start with. Handwriting at 16px after a small inked box, quiet until pressed; on, the box takes a ✓ and the toggle keeps the Field Locked wash with a 1.5px inset ink outline, as the family view toggles do. Nothing gold. Each press makes a new link, the way a new role does, and revokes the uncopied one. Under it, one line in Ink Soft handwriting at 15px says what the quiz will ask, worded for the role the link grants: "They'll be asked who they are, for a photo, and to check some birthdays." for a role that may edit people, "They'll be asked who they are, and for a photo." for one that may not. On a phone the toggle takes a 44px press. In the list of links that still work, a quiz link says "quiz" before its expiry and joins.
- **copy link:** the dialog's one gold thing. It has the focus as the dialog opens, so Enter copies. Done, it reads "copied ✓". A clipboard that refuses leaves the link selected and says so in Red Pen.
- **send…:** a plain white button beside copy, on a phone whose browser has a share sheet, and nowhere else. It hands the link to the phone's own sheet (Messages, WhatsApp, Mail).
- **The line under them:** handwriting at 15px, kept open whether or not it has something to say so nothing jumps. It is green for a copied link ("✓ Copied. Paste it in a message to the family."), and Red Pen for a refused clipboard or a link that could not be made, with a wavy-underlined "try again".
- **Footer:** under a dashed rule, "Manage tree’s access", a text link to this tree's share screen.
- **Unconfirmed account:** the sentence, link and buttons give way to the share screen's "confirm your email to invite people". The footer stays.
- **On a phone:** the same dialog, centred, with every press at least 44px tall.

### Quiz
What a quiz link asks whoever joins by it, before the tree: who they are, a photo of themselves, then their family's birthdays, one step at a time and every step skippable. It opens over the canvas the moment the tree's first snapshot is in. On a wide screen it is a card over the tree, so the tree is there to go to: the Share Dialog's frame (Paper, 2.5px ink, the card's uneven corners and 5px shadow, the page dimmed in ink at 32% and never blurred), 480px wide, rising the way the Remove Dialog does. On a phone it is the whole screen, as the Crop is, with no outline, corners or shadow: the question at the top and the answers at the foot, under the thumb. It is a real modal (`showModal`): the page behind is inert and Tab stays inside. Escape does nothing, because a quiz left is not asked again, however many times it is pressed; "Skip to the tree" is the way out. Everything in it starts from the left edge.

- **Top line:** the page as a count, typed like the family bar's position ("2 of 3", mono, 11px, Ink Soft), and at the other end "Skip to the tree", a wavy-underlined word.
- **Question:** handwriting at 26px, 700 (28px on a phone), the card's headline, and the dialog's name. The keyboard starts on it at every step, so it is what is read first.
- **People:** a person is their 44px portrait slot, the entry's (hatched, with the initial, until a photo arrives), and their name in handwriting at 21px, as the tree writes it. Groups ("Hana's parents", "Hoa's children") are headed in handwriting at 17px in Ink Soft. On page 1 the member's own person ("You're Kim") also carries the line that tells them apart, typed: "1988– · child of Hoa and Dung".
- **What's your name?:** the tree's own picker (see Search), a size up, saying "type your name", with each answer's line the same "child of" line. A person someone else has just taken leaves the answers, and one line under the box says so in Red Pen handwriting at 15px.
- **Photo of yourself:** the step after "What's your name?", still page 1 ("1 of 3", or "1 of 1"), asked of everyone, whatever their role, and left out when their box already has a photo. The question is "Want to add a photo of yourself?"; under it the entry's own photo control (see Person Entry: the device's own picker, the check before the crop, the Crop, the refusal sentences in Red Pen at 15px), with its slot drawn a size up, 96px, because here it is the thing to press, and a small ＋ in Ink Soft mono in its corner while it is empty, the app's one glyph for adding, so the slot reads as pressable. Beside the slot, in Ink Soft handwriting at 18px: "Everyone in this tree will see it." A refusal takes the line under both. The photo is saved the moment "use photo" is pressed, not held until a page is confirmed; the slot then shows it in a solid ink outline and the ＋ goes. There is no gold answer until then, and the way on is "Skip", at the foot as everywhere; once a photo is saved "Next", the full-width gold answer, takes its place and "Skip" goes. The crop opens over the quiz: Escape closes it and the quiz stays, focus returns to the slot, and the same slot offers "choose another" and "remove" as in the entry.
- **Cousins:** each one is a toggle (`aria-pressed`) in the quiz choice's manner: a small inked box, the portrait and the name, quiet until chosen, then a ✓ in the box and the Field Locked wash with a 1.5px inset ink outline. Nothing gold. While the chosen are asked about one at a time, "2 of 5" is typed under the question.
- **Answers:** the step's one gold answer, the full width ("That's me", "That's right", "Yes", "Yes, that's right", "Next", which on the photo step appears only once a photo is saved), and the other it offers in white beneath it ("I'm not in the tree yet", "Not me", "Not quite", "None of them"). "That's me" and "Next" take the Locked treatment until there is someone to say it of. Under them "‹ Back", on every page after the first, and "Skip" at the right end, wavy-underlined words in handwriting at 16px. To a finger every press is at least 44px tall.

### Date Row
One person on the quiz's pages of birthdays: their parents' parents, their children, a cousin. A few lines of the person's entry, laid out for a thumb rather than as a sentence.

- **Layout:** the portrait slot at the left. Beside it, the name on the first line with the 🕊️ at its far end; under the name, "born" in Ink Soft handwriting and the birthday as three blanks, MM / DD / YYYY, the slashes typed in Ink Soft. Rows are 14px apart, and nothing is drawn round them: they are written on the card.
- **Blanks:** the entry's, typed rather than picked: mono at 16px (18px to a finger) on a 1.5px Ink Soft rule, dashed while empty, Gold Deep where the caret is, with handwritten hints ("MM", "DD", "YYYY") in Ink Faint and the number pad on a phone. Two digits for a month or a day, four for a year, and a year counts once all four are in. A press on a filled blank selects what is in it, so typing replaces it.
- **Refused:** a date that never happened, one later than today, or a death before the birth is not kept. The blank's rule turns Red Pen and one line under the row says why in Red Pen handwriting at 15px, in the entry's words; leaving the blank puts back what the row holds. The same line in Ink Soft says when a change cleared a day. It takes no room while it has nothing to say.
- **Written before the fields:** a date entered before dates had fields stands above its empty blanks, "written Tết 1931 before dates had fields", the words in Ink Soft and the old text in Ink and mono, until something is typed in them.
- **The 🕊️:** a toggle (`aria-pressed`) named "Has died", written with the emoji presentation selector as the Calendar's is. Off, the bird is grey inside a dashed Rule Strong frame, the mark of something not said; pressed, it is in its own colours on the Field Locked wash inside an inked frame, and a "died" line of the same blanks opens under the birthday. Never gold. It is 40 × 34px, and 48 × 44px to a finger. See The Two Marks Exception.
- **For a screen reader:** each row is a group named by the person, so each "Has died" and each "Year of birth" is about somebody, and the refusal line is announced politely.

### Hint Note
A sticky note in the top-right of the canvas: Gold Wash ground, 2px dashed Gold Deep outline, Gold Ink handwriting. With nobody selected it says how to use the canvas. With someone selected it becomes the highlight control: a small mono title and a column of white options, of which the active one is filled gold. While a parent or child is being picked from the people already in the tree it says that instead: whose relative, how to answer (click a person, or search), why the last click recorded nothing, and a cancel. On a phone the same note leads the sheet, with the cancel as a dashed button beside it.

### Search
A white field top-left with a mono ⌕, opening a paper panel of result rows beneath it. Each row is a small inked box with a hatched circle (the person's photo, once there is one), the name in handwriting with the matched letters underlined in translucent gold, and a typed line beneath. While a relative is being picked the placeholder becomes the question ("who is Dan’s parent?") and only people who could be the answer are listed. The row under the cursor is filled gold, and its match mark switches to ink so it stays visible. Picking a row brings that person to the middle of the canvas at full size, or closer if the canvas was already closer: wherever the app moves the canvas to show a person or a layout, the names there can be read. Only a pinch, the zoom buttons, Fit and the family bar take it further out.

### Command Bar
A paper pill at the bottom centre of the canvas with a raised shadow, in both layouts. On a wide screen it holds a small gold ＋ Person for someone who may edit, a short grey rule, and then the family bar. On a phone it holds the family bar alone. While a family is framed, the family view toggles follow the arrows.

- **Family bar:** two arrows, ‹ and ›, with the position between them. They step through the families at the bottom of the tree, left to right: one or two parents and their children, where none of those children has children of their own. Each step moves and zooms the canvas until the whole family is on screen, however far out that takes it, and never further in than full size: nobody in the family is left off the edge to be found by panning. A pinch or the wheel afterwards can go at least as far out as that, so the first touch never throws the family back off the edges. It lights the family's members and fades everyone else.
- **Style:** quiet text actions in the bar's own hand, with the Field Locked wash on hover. Nothing in the family bar is gold, so ＋ Person is still the one main action beside it.
- **Position:** a count, so it is typed: mono, 11px. It reads "5 families" before the first step, "2 of 5" once there is a place, and "above 2 of 5" while the canvas is on a family reached by going up. Once there is a place it can be pressed, to frame that family again. It keeps one width whatever it reads, so the arrows never move under a thumb.
- **Locked:** previous before the first step and at the first family, next at the last. The Locked treatment: 45% opacity, no hover wash, no movement, still a tab stop.
- **Parents brought in:** when a family's parents stand far from their children (a parent with several partners stands among them, and the children by one stand in a group of their own), the parents are drawn side by side over the middle of the children, on their own row, when that saves at least a box of width, or whenever someone (an earlier partner) stands between the two of them. Grandparents are then drawn over them. Same rules: this screen only, not draggable.
- **Stacked children (phone):** three or more children are drawn two across under their parents, in the order they stand, with one line down between the columns and a stub into each. On this screen only, like drawn-up grandparents: nothing is saved and a stacked box cannot be dragged. Children who have children of their own are not stacked, nor is a family while Partners shows a partner.
- **Opening on a phone:** a member who has marked themselves opens on their family, as everywhere; anyone else with no view kept for the tree opens on the first family.
- **Nothing to step through:** with no family in the tree the arrows and the position are not drawn. The bar is then ＋ Person alone, and for a reader or on a phone there is no bar.
- **On a phone:** the same bar drawn slimmer and nearer the edge: a 2px line, 2px of padding, 6px off the sheet, about 35px tall in all. With the sheet open on somebody it stops short of half the screen, so the canvas keeps room for their box, the chips round it and the bar together. Each arrow still takes a press at least 44px tall and wide.
- **Family view toggles:** Grandparents and Partners, after the arrows and a short grey rule, only while a family is framed. Grandparents lights each parent's recorded parents and draws them in the row directly above that parent, on this screen only: nothing is saved, a drawn-up box cannot be dragged, its lines to anyone outside the view are left out, and a faded box it would sit on is put out of sight. Partners lights each child's current partner where they stand. Either one frames the family again round everyone it lights. They are toggles (`aria-pressed`): quiet text in the bar's hand at 14px, and when on they keep a Field Locked wash with a 1.5px inset ink outline, so they read as pressed without a hover. Nothing gold. They stay as set through every step and climb, and are remembered on the device. On a phone they wrap onto a line of their own above the arrows, with no rule, so the arrows keep the bottom line; each still takes a 44px press.
- **What it does not hold:** fit and undo. The whole tree at once is the fit button in the zoom controls. Nothing in the app undoes an edit.

### Parents Note
A small sheet of paper standing directly on the command bar while a family is framed: Paper ground, 2px ink outline, uneven corners and the Floating control shadow. It says whose children the family's parents are, one sentence per parent who has a recorded parent ("Mona, child of Maya and Miguel"), set like a line of a person's entry: the words in Ink Soft at 15px, the names in Ink. A parent with nobody recorded above them gets no line, and with no lines there is no note.

- **Names:** each name after "child of" carries the dotted rule of a name that goes somewhere, and pressing it goes up to that family, framed and lit like any other. The parent's own name is only being said, so it has no rule and cannot be pressed.
- **Width:** never wider than the canvas less its gutters and the zoom controls. A name is never cut short. A sentence that does not fit runs on to another line, set flush left with a hanging indent so each sentence's start still reads. It breaks only between names, and a name keeps the comma after it. Only a name longer than the whole note breaks, between its own words.
- **Under a finger:** 16px on a 28px line, a run-on line included, and a name takes the whole height of its line, so its press is 28px tall and two names never share a strip. Below the 44px the bar's arrows get: at 44px a sentence run on to a second line stood the note too tall over the canvas.
- **When it is away:** while someone is selected, whose entry says the same thing, and while a relative is being picked.
- **Not the hint note:** no Gold Wash and no dashes. Those say something and do nothing; the names in this note are pressed.

### Calendar View
The other view under the top bar: the birthdays and the anniversaries of deaths in the year ahead, as a list. It is a sheet of the notebook laid over the canvas, the sidebar and the phone sheet: Paper ground, no shadow, one column at most 560px wide and centred, everything in it starting from the left edge. It scrolls under the top bar, which stays, so the way back to the tree is always there. The canvas stays laid out beneath it, out of reach of pointer and keys, so switching back finds it exactly as it was left. Every role gets the view in full.

- **Filter:** Living and Everyone, a quiet pair (see Buttons) at the top, above the first month. Living is chosen the first time a tree's view is opened on a device; after that the choice is kept per tree on that device and nobody else sees it.
- **Months:** each month with something in it has a heading in handwriting, 21px in Ink, like a page heading in a diary: "November", and "January 2027" once the list reaches a year that is not this one. A month with nothing in it has no heading.
- **Rows:** drawn as the phone sheet's search answers are, a white box with a 2px ink outline and a plain 9px radius and no shadow, 6px apart and at least 44px tall in both shells. From the left: the mark; the day of the month typed at 15px in Ink over the short weekday at 10px in Ink Soft; the name, handwritten at 16px, with "today", "tomorrow" or "in 3 days" typed at 11px in Ink at the far end of its line; and under the name a typed line at 11px in Ink Soft: "turns 74", "born 1940" or "died 2011 · 15 years", and "leap day" when a 29th of February was moved to the 28th. A birthday with no year of birth gives no age and no year: the list never guesses. Pressing a row goes back to the tree with that person open, the way a search answer opens someone.
- **Today:** today's rows, birthdays and anniversaries alike, are filled Highlighter Gold with a Gold Deep outline, their small print in Gold Ink. They are the one gold thing on the page.
- **The marks:** 🎂 for a birthday, whether or not the person is living, and 🕊️ for the day someone died, at the start of the row at its text size (16px), in a column of their own so the dates line up. The dove is written with the emoji presentation selector (U+FE0F), so every platform draws the picture and not a plain text glyph. The row's words already say which kind it is, so the marks are hidden from screen readers. Otherwise an anniversary row is set like a birthday row. See The Two Marks Exception.
- **No birthday recorded:** after the last month, a heading in handwriting at 17px in Ink Soft saying how many, "12 people with no birthday recorded ▾", set below the months' size as what follows them rather than another of them. It is folded each time the view opens, takes the Field Locked wash under a pointer, and when pressed opens (▴) onto rows holding a name alone. With nobody in it, it is not drawn.
- **Nothing to list:** a remark in handwriting at 17px in Ink Soft: "No birthdays of living people recorded yet." For someone who may edit people it goes on: "A birthday is recorded in a person’s entry, after “Born”."
- **For a screen reader:** each month's heading is a heading, and each row is read as one sentence ("Mai’s birthday, Saturday, November 7, today, turns 74."), not as its pieces. Today's rows are marked as the current date.
- **On a phone:** the same sheet with 16px gutters. Each of Living and Everyone, and the folded heading, takes a press at least 44px tall.

### Icons
Icons are Unicode glyphs set in the text itself: ＋ ⌫ ✕ ‹ › ⌕ ↪ ▾ ▴. ‹ and › are the sidebar's toggle and the family arrows; ▾ marks a list that opens, and ▴ one that is open. There is no icon library. The Calendar view's two marks, 🎂 and 🕊️, and the quiz's 🕊️ toggle are the only colour emoji, drawn by each platform in its own way (see The Two Marks Exception).

One icon is drawn: the bin that removes a person, because the only character for a bin is an emoji, which arrives in the platform's colours rather than in ink. It is a pen line (1.9 on a 24 grid, round ends) with a lid that does not quite sit level and a can a little narrower at the foot, stroked in `currentColor` and sized in em so it stands among the glyphs like one of them. ⌫ stays the dashboard's mark for deleting a tree.

## Do's and Don'ts

### Do:
- **Do** use Highlighter Gold for one main action per screen and for whatever is currently selected or switched on, and nowhere else.
- **Do** write what a person says or names in Gaegu and what the system records in Spline Sans Mono.
- **Do** outline every box in ink: 2px as standard, 2.5px for the card, main buttons, choices and the sidebar's edge.
- **Do** give a main container four different corner radii, a pixel or two apart.
- **Do** make shadows hard, offset down and to the right, and proportional to height: 2px on the canvas, 3px for raised controls, 5px for the card.
- **Do** show keyboard focus as a 2.5px dashed Gold Deep outline, 3px out, and field focus as a Gold Deep frame.
- **Do** keep small text at `ink-soft` or darker, and give any text under 13px its own unitless line-height.
- **Do** tint small text from the ground it sits on when that ground is gold or red.
- **Do** fade what is out of focus rather than hiding it, and keep it clickable.
- **Do** make every control reachable by Tab and operable with Enter and Space.
- **Do** change the editor's shape under 780px: details and search move into the bottom sheet.
- **Do** write a person's details as sentences with blanks in them, and keep to the three underlines: solid to change, dotted to go to someone, dashed for what is not recorded.

### Don't:
- **Don't** make it look like genealogy software: no dense record forms, data tables, or pedigree charts.
- **Don't** make it look like corporate SaaS: no clean sans-serif interface type, no blue accents, no soft grey cards under blurred shadows.
- **Don't** make it look childish or cartoonish: no bright primary colours, mascots, or bubbly shapes.
- **Don't** blur a shadow, centre it, or colour it for decoration.
- **Don't** put a shadow on something drawn on the sheet it sits in, or nest one card inside another.
- **Don't** use red for anything that does not remove data or report a failure.
- **Don't** fill a destructive button red before there is something lined up to destroy.
- **Don't** introduce a second accent colour or a third typeface.
- **Don't** add a colour emoji or a coloured icon. 🎂 and 🕊️ in the Calendar view, and the 🕊️ toggle in the quiz's date row, are the only ones, at the owner's request.
- **Don't** set text in a grey lighter than `ink-soft`.
- **Don't** use a dashed line as decoration; dashes mean provisional or pointed-at.
- **Don't** make someone who is out of view look like someone who was deleted.
