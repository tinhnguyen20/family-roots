---
title: Calendar — birthdays and death anniversaries, and dates with real fields
labels: [ready-for-agent]
created: 2026-11-07
---

## Problem Statement

Nothing in our tree tells me whose birthday is coming up. The dates are there, on some people,
but the only way to find a birthday is to open each person in turn and read it. A tree is
supposed to be how a family keeps track of itself. It knows who everyone is and it still lets
my cousin's birthday go by.

Some days matter for the people we have lost, too. Many families keep the day someone died and
mark it every year, and some still mark the birthdays of grandparents who are gone. The tree
has no way to bring those days round either, and most of the time it has not recorded them.

It cannot do better with the dates it holds today. A date of birth or of death is whatever
someone typed: "1952", "3:4:1980", "circa 1952". The app cannot tell which month a day falls
in. In "3:4:1980" it cannot tell whether that is the 3rd of April or the 4th of March, and
neither can the next relative who reads it. Two people entering the same kind of date write it
two ways, and nothing stops a date that never happened.

On a phone, the sheet has a button for the one list the app does have: "All members", every
name in the tree with their years beside it. It tells me who is in the tree and nothing about
them. A list I would actually open is one that tells me what is coming up.

## Solution

- **A date of birth and a date of death each have three fields:** a month picked from a list,
  a day picked from a list that only offers the days that month has, and a four-digit year
  typed in. Any of them may be left empty. A family can record a year alone (often all anyone
  knows about an ancestor's death), a day and month without the year, or the whole date.
- **The server refuses anything else**, so every date in a tree means one thing.
- **A new Calendar view** beside the tree. It is a list, grouped by month, from today through
  the year ahead. Each row is marked 🎂 for a birthday or 🕊️ for the day someone died.
  Pressing a name goes back to the tree with that person open.
- **Living or Everyone**, chosen at the top of the view. Living shows the birthdays of the
  people still alive, with how old they are turning. Everyone adds the birthdays of those who
  have died, and the anniversaries of their deaths where the whole date of death (month, day
  and year) is recorded.
- At the end of the list, the people with **no birthday recorded**, so the family can see whose
  to fill in.
- A date written before this change is **never thrown away**. It is shown as it was written
  until someone enters it again in the new fields.
- **The members list button goes** from the phone's sheet ("All members", and "Members" in the
  sheet's footer when someone is open). The Calendar view is the list now. Search still lists
  its answers in the sheet, and picking a relative still lists who can be picked.

## User Stories

### Recording a date of birth

1. As an editor, I want to pick the month of birth from a list of month names, so that a
   birthday is never ambiguous about which month it is in.
2. As an editor, I want to pick the day of birth from a list, so that I cannot type a day that
   is not a number.
3. As an editor, I want the day list to offer only the days the chosen month has, so that I
   cannot record the 31st of April.
4. As an editor, I want the 29th of February offered when no year is recorded, or when the
   year recorded is a leap year, so that someone born on a leap day can be recorded.
5. As an editor, I want to type the year of birth as four digits, so that I do not scroll
   through a list of a thousand years.
6. As a relative on a phone, I want the month and day lists to open as my phone's own picker,
   so that choosing them feels like every other date I set on my phone.
7. As a relative on a phone, I want a number pad when I type a year, so that I do not hunt for
   digits on a full keyboard.
8. As an editor, I want to record only the year someone was born, so that a grandparent whose
   birthday nobody remembers still has a year.
9. As an editor, I want to record a birthday without the year, so that I can note when to
   celebrate someone whose age I do not know.
10. As an editor, I want to record a month and a year without a day, so that "born in March
    1952" can be recorded as exactly that.
11. As an editor, I want to record a month alone, so that picking the month first saves
    something straight away and I am not left with an unsaved half-date.
12. As an editor, I want the day list closed to me until a month is chosen, so that I cannot
    record a day that belongs to no month.
13. As an editor, I want each choice saved as soon as I make it, so that a date behaves like
    every other blank in a person's entry.
14. As an editor, I want a year saved only once it is a whole, possible year, so that "19"
    half-typed is never recorded.
15. As an editor, I want to be told when the year I typed has not happened yet, so that I see
    why it was not saved.
16. As an editor, I want to be told when a whole date I entered is later than today, so that a
    slip of the day or month is caught.
17. As an editor, I want a year I left half-typed or impossible to go back to what was saved
    when I leave the field, so that the entry never shows a year that is not recorded.
18. As an editor, I want to clear the month, the day or the year on its own, so that I can take
    back one part of a date without retyping the rest.
19. As an editor, I want clearing the month to clear the day as well, so that a day is never
    left without its month.
20. As an editor, I want a day the new month does not have to be cleared when I change the
    month, and to be told so, so that changing March 31 to April never quietly becomes another
    date.
21. As an editor, I want the 29th of February cleared when I type a year that was not a leap
    year, and to be told so, so that the date recorded is one that existed.
22. As an editor, I want the fields to stand in the sentence of the entry ("Born March 14,
    1952"), so that the entry still reads as a few sentences about a person and not a form.

### Recording a date of death

23. As an editor, I want to record a date of death with the same month, day and year fields as
    a date of birth, so that the two dates work the same way.
24. As an editor, I want to record only the year someone died, so that the many ancestors for
    whom that is all we know still have it.
25. As an editor, I want to record the whole date someone died, month, day and year, so that
    the family can mark the anniversary.
26. As a relative on a phone, I want the same picker and number pad for the date of death, so
    that it is as quick as the date of birth.
27. As an editor, I want to be told when the date of death I entered comes before the date of
    birth, compared as far as both are recorded, so that a typo in either is caught.
28. As an editor, I want that check made whichever of the two dates I enter second, so that the
    order I fill them in does not matter.
29. As an editor, I want to be told when a date of death has not happened yet, so that a living
    person is not recorded as dead by a slip.
30. As an editor, I want to clear a date of death part by part, or all of it, so that a mistake
    recording someone as having died can be taken back.
31. As an editor looking at someone alive, I want to leave the date of death empty, so that
    recording a death is never asked of me.

### Reading dates

32. As a viewer, I want to read a person's date of birth as words ("Born March 14, 1952"), so
    that I do not have to decode digits.
33. As a viewer, I want only what is recorded said ("Born March 14.", "Born 1952.", "Born March
    1952."), so that the entry never says "unknown".
34. As a viewer, I want the date of death said the same way after the date of birth ("died
    March 3, 2011", "died 2011"), and on its own when no birth is recorded ("Died 2011."), so
    that the sentence reads naturally either way.
35. As a viewer, I want no line about dates for someone with neither, so that the entry says
    nothing about what nobody recorded.
36. As someone reading the canvas, I want each box to show the years, "1952–2011" or "1952", so
    that a box stays as short as it is today however much of a date is recorded.
37. As someone searching, I want search answers, on the canvas and in the phone's sheet, to show
    the years the same way they do today, so that a full date does not crowd a row.

### Dates written before this change

38. As the owner, I want a date written before this change never rewritten or erased by itself,
    so that nothing my family wrote is lost because the rules changed.
39. As a viewer, I want an old date of birth or death shown as it was written, so that I can
    still read "3:4:1980" or "circa 1952".
40. As an editor, I want an old date shown beside the empty new fields, so that I can read what
    was written while I enter it again properly.
41. As an editor, I want the first thing I save in the new fields to replace the old text, so
    that a person never holds two dates of birth or two of death.
42. As someone reading the canvas, I want a box with an old date to show it as written, so that
    a box does not go blank because its date predates the new fields.
43. As the owner, I want a person whose old date of birth gives no month and day to be listed
    under no birthday recorded, so that I can find the dates that need entering again.
44. As anyone, I want a person with an old date of death counted as having died, so that the
    old text still keeps them out of Living even though it gives no anniversary.

### Getting to the Calendar view

45. As anyone in a tree, I want a Calendar view beside the tree, so that I can see what is
    coming without opening anyone.
46. As anyone in a tree, I want to switch between the tree and the Calendar view from the top
    bar, so that it is one press away on a wide screen and on a phone.
47. As anyone in a tree, I want the top bar to show which view I am in, so that I always know
    whether I am looking at the canvas or the list.
48. As anyone in a tree, I want the tree to open on the canvas as it does today, so that the
    new view changes nothing until I ask for it.
49. As someone who switches to Calendar and back, I want the canvas as I left it (where it was
    panned and zoomed, who was selected, what was lit), so that a look at the list costs me
    nothing.
50. As someone choosing an existing person as a parent or child, I want the switch unavailable
    until I have finished, so that the canvas asks me one thing at a time.
51. As a viewer, I want the Calendar view in full, so that reading it does not depend on being
    allowed to edit.

### Living or Everyone

52. As anyone, I want to choose between Living and Everyone at the top of the view, so that I
    can look at the birthdays to celebrate, or at every day the family remembers.
53. As anyone, I want Living chosen the first time I open the view, so that the list starts with
    the birthdays to celebrate.
54. As someone who keeps to Everyone, I want my choice kept for that tree on this device, so
    that I do not have to choose it every time.
55. As anyone, I want my choice to be mine alone, so that switching it changes nothing for the
    rest of the family.
56. As anyone, I want Living to show only the birthdays of people with no death recorded, so
    that it is the list of birthdays the family will celebrate.
57. As anyone, I want someone born so long ago they cannot still be alive kept out of Living,
    even if nobody recorded their death, so that a great-great-grandparent does not appear
    turning 170.
58. As anyone, I want someone with a birthday but no year of birth counted as living unless a
    death is recorded, so that the birthdays the family knows are not dropped for want of a
    year.
59. As anyone, I want Everyone to add the birthdays of the people who have died, so that a
    family that marks them can see them coming.
60. As anyone, I want Everyone to add the anniversary of each death whose whole date, month, day
    and year, is recorded, so that the family can remember the day.
61. As anyone, I want a death recorded without all three of month, day and year, or as old
    text, to put nothing on the calendar, so that the calendar only shows a death it can place
    on a day and count the years from.

### What the Calendar view shows

62. As anyone, I want the list to start with today, so that the first thing I see is whatever
    day is nearest.
63. As anyone, I want the list to run a whole year ahead, to the day before today's date next
    year, so that each birthday and each anniversary is in it exactly once.
64. As anyone, I want the list grouped under a heading for each month, so that I can scan for a
    month the way I would in a diary.
65. As anyone, I want months with nothing in them left out, so that the list is only the days
    that matter.
66. As anyone, I want a month heading in next year to name the year ("January 2027"), so that I
    can tell this November from the next one.
67. As anyone, I want each row to show its day of the month and day of the week, so that I know
    whether it falls on a weekend.
68. As anyone, I want a living person's birthday to say how old they are turning, when the year
    of birth is recorded, so that I know which birthday it is.
69. As anyone, I want no age said for a birthday with no year, so that the list never guesses.
70. As anyone, I want the birthday of someone who has died to say the year they were born
    ("born 1940") and not an age, so that the row does not count years for someone who is not
    here to turn them.
71. As anyone, I want an anniversary to say plainly that it is the day someone died, with the
    year and how many years it will be ("died 2011 · 15 years"), so that it is never mistaken
    for a birthday.
72. As anyone, I want today's rows marked so they stand out, so that I do not miss a day that is
    happening now.
73. As anyone, I want rows in the coming week to say "today", "tomorrow" or "in 3 days", so that
    I do not have to count.
74. As anyone, I want a day's birthdays before its anniversaries, each in order of name, so that
    the order never depends on chance.
75. As someone born on the 29th of February, I want my birthday listed on the 28th in a year
    with no leap day, and the row to say it is a leap-day birthday, so that I am not missing
    from the list three years in four. The same goes for a death on the 29th of February.
76. As anyone, I want "today" to be my own today, where I am, so that a day does not move
    because the server is in another time zone.
77. As someone who leaves the view open past midnight, I want the list to move on to the new day
    when I come back to it, so that yesterday's row is not still marked as today.

### Opening a person from the list

78. As anyone, I want to press a name in the list to go to that person on the tree, so that I
    can see where they sit and read their entry.
79. As someone who pressed a name, I want them selected and brought into view, the way a search
    answer opens someone, so that the move feels like the rest of the app.
80. As a relative on a phone, I want the sheet to open on that person's entry, so that I land on
    their details.

### People with no birthday recorded

81. As the owner, I want the people with no birthday recorded listed after the months, with how
    many there are, so that I can see whose dates are missing.
82. As anyone, I want that list folded away until I open it, so that it does not bury the days
    it follows.
83. As an editor, I want to press a name there to open that person, so that I can fill in their
    birthday straight away.
84. As anyone, I want someone with only a year of birth counted as having no birthday recorded,
    so that the list is of birthdays that cannot be marked yet.
85. As anyone, I want that list to follow my choice, the living only under Living and everyone
    under Everyone, so that under Everyone every person in the tree is somewhere in the view.

### Nothing to show

86. As someone whose choice shows nothing, I want to be told so in a sentence, so that an empty
    list does not look broken.
87. As an editor, I want that sentence to say where a birthday is recorded, so that I know how
    to start.

### Other people editing at the same time

88. As someone reading the Calendar view, I want a date a relative records elsewhere to appear
    while I watch, so that the list is never out of date.
89. As someone looking at Living, I want a person a relative records as having died to leave it,
    and as anyone, I want a person a relative removes to leave the list, so that the list is
    never wrong about who is in it.
90. As someone reading the Calendar view, I want my scroll position kept when the list changes
    under me, so that somebody else's edit never throws me back to the top.

### Keeping the tree safe

91. As an editor reading the Calendar view, I want Backspace and Delete to remove nobody, so
    that a key pressed on a list can never delete the person still selected on the hidden
    canvas.
92. As someone reading the Calendar view, I want the canvas's keys (search, stepping through
    families, Escape) to do nothing there, so that keys never act on a canvas I cannot see.

### On a phone

93. As a relative on a phone, I want the switch in the phone's top bar, so that the view is as
    easy to reach as on a wide screen.
94. As a relative on a phone, I want the tree's name to trail off before the switch, the people
    present or Share is pushed out, so that every control in the bar stays pressable.
95. As a relative on a phone, I want each row, each choice in the switch and each of Living and
    Everyone to take a press at least 44px tall, so that I can hit them with a thumb.
96. As a relative on a phone, I want the list to scroll under a top bar that stays, so that the
    way back to the tree is always there.

### Keyboard and screen reader

97. As someone using a keyboard, I want to reach the switch, Living and Everyone, the rows and
    the folded list with Tab and press them with Enter or Space, so that the view does not need
    a mouse.
98. As someone using a screen reader, I want the switch and the Living or Everyone choice each
    to say which is current, so that I know where I am and what I am looking at.
99. As someone using a screen reader, I want each month heading to be a heading, so that I can
    jump from month to month.
100. As someone using a screen reader, I want each row read as one sentence saying whose day it
     is, whether it is a birthday or the day they died, the date, and the age or years, so that
     I do not hear a number with no context.
101. As someone using a screen reader, I want the date fields named "Month of birth", "Day of
     birth", "Year of birth", "Month of death", "Day of death" and "Year of death", so that I
     know which blank I am in.
102. As someone using a screen reader, I want a refused year or a cleared day announced, and the
     field marked as invalid while it is, so that I am not left wondering why nothing saved.

### The notebook's look

103. As the owner, I want the month and day drawn as blanks in the sentence, like the sex sign,
     and not as boxed form controls, so that the entry still looks like the notebook.
104. As the owner, I want dates, days, ages and years typed and names handwritten in the list,
     so that the view follows the Two Hands Rule.
105. As anyone, I want each row marked 🎂 for a birthday or 🕊️ for the day someone died, so
     that I can tell them apart at a glance.
106. As the owner, I want the design system and the product description updated in the same
     change, so that the next person knows what a date is and that the view exists.

### What leaves the phone's sheet

107. As a relative on a phone, I want the sheet's "All members" button gone, so that the sheet
     does not offer a list that only repeats the names on the canvas.
108. As a relative on a phone with someone open, I want the "Members" button in the sheet's
     footer gone with it, so that the entry is all the open sheet holds.
109. As a relative on a phone, I want typing in the sheet's search box still to list its answers
     under it, so that finding someone by name works as it does today.
110. As someone on a phone choosing an existing person as a parent or child, I want the people
     who could be picked still listed in the sheet, so that picking works as it does today.
111. As a relative on a phone with someone open, I want to reach search by putting the sheet
     away, where the search box waits, so that search is still one gesture away.
112. As a relative on a phone, I want the Calendar view to be where I go for a list of the
     family, and Everyone to put every person in the tree somewhere in it, so that the list I
     open tells me something and still leaves nobody out.

## Implementation Decisions

### Vocabulary

- A **date of birth** and a **date of death** are partial dates: a year, a month or a day may
  each be missing, within the shapes below.
- A person's **birthday** is the month and day of their date of birth. A person has one only
  when both are recorded.
- A person's **anniversary** is the month and day of their date of death. A person has one only
  when that date is whole: month, day and year. This is stricter than a birthday on purpose
  (see Further Notes).
- A person **has died** when any date of death is recorded, a legacy one included.
- A person is **living** when they have not died and would not be turning more than 110 on
  their next birthday, or this year when the day of birth is not recorded. Someone with no year
  of birth passes the second test. (Amended after review: "this year" listed someone born in
  January 1916 as turning 111 in January 2027, a row that left the list at New Year.)
- A **legacy date** is a stored birth or death value written before this change that is not in
  its new shape.
- An **occasion** is a birthday or an anniversary as it falls in the year ahead: one row of the
  list.
- The **Calendar view** is the new list. The **tree view** is the canvas as it is today. The
  **view switch** chooses between them.
- The **filter** is the choice between **Living** and **Everyone** at the top of the view.

### What is stored

- The person keeps its two existing text fields, birth and death. There is no schema change,
  no change to the REST shape, the event log payloads or the shared document's map of people.
  Only what the two strings may hold changes.
- Birth and death each hold exactly one of:
  - empty;
  - `YYYY` — a year;
  - `YYYY-MM` — a year and month;
  - `YYYY-MM-DD` — a whole date;
  - `--MM` — a month alone;
  - `--MM-DD` — a day and month without the year.

  This is ISO 8601's order, with the leading double dash ISO 8601:2000 and vCard use for a
  date with no year. It sorts, it reads the same in every country, and a month can never be
  mistaken for a day.
- Months and days are always two digits. A year is four digits from 1000.
- A value must be a real calendar date: no 31st of April, and the 29th of February only in a
  leap year or with no year.
- Considered and not taken: separate number columns for year, month and day. They would change
  the database, the event log payloads, the shared document, the snapshot reader and the
  person normaliser, and buy nothing the one string cannot hold.

### Dates written before this change

- No migration. Legacy dates are not rewritten, converted or moved anywhere.
- On reading, a value not in its shape is a legacy date and is carried as the text it is. It is
  never parsed for meaning, never dropped and never fails a render.
- A reader sees a legacy date as written, in the sentence it has today ("Born 3:4:1980.").
- An editor sees the new fields empty, followed by the legacy text marked as written before the
  date had fields. The first save to any field of that date replaces the legacy text.
- The canvas box and search answers show a legacy date as written, as today.
- A legacy birth gives no birthday. A legacy death gives no anniversary, but the person has
  died.

### The dates module (new, pure)

- A new plain-TypeScript module in the editor's folder, beside the person summary. It has no
  React and no session, stores nothing, and never reads the clock: today is always passed in.
- It answers:
  - a stored birth or death read as its parts, or as a legacy date with its text;
  - parts written back as the stored string;
  - whether parts make an acceptable date given today and the person's other date, and if not,
    which rule they break;
  - the sentence forms for an entry: "March 14, 1952", "March 14", "March 1952", "March",
    "1952";
  - the years for the canvas box and the lists;
  - which days a given month offers, given the year if one is recorded;
  - what an edit leaves behind: changing or clearing the month, or typing a year, that leaves
    the day impossible clears the day, and says so;
  - whether a person is living;
  - the calendar: for a set of people, a today and the filter, the occasions from today for a
    year, in order and grouped by month, and the people with no birthday. Each occasion has
    its kind (birthday or anniversary), its date this time round, whether the person is
    living, the age turned where the year of birth is known or the years since the death, how
    far off it is within the coming week, and whether it is a 29th of February moved to the
    28th.
- The person summary's life dates and the canvas box's dates take their years from here. Both
  carry comments saying dates are kept as the family wrote them and never parsed. That was the
  rule this spec reverses, so those comments go.
- The rules it applies that need today or both dates, and so live on the client only:
  - neither date after today, compared as far as it is recorded: a year after the current
    year, a year and month after the current month, or a whole date after today;
  - the date of death not before the date of birth. They are compared as far as both are
    recorded: years first, then months when the years are equal and both have a month, then
    days on the same terms. A date with no year is compared with nothing.

### The filter

- Two choices, Living and Everyone, at the top of the view and above the first month, the
  current one marked.
- **Living:** the birthdays of living people. No anniversaries.
- **Everyone:** every birthday, and the anniversary of everyone whose date of death is whole
  (`YYYY-MM-DD`). A date of death missing any part (a year alone, a month alone, a year and
  month, a day and month without the year), or a legacy one, puts nothing on the calendar.
  Neither does an empty one.
- Living is the choice the first time a tree's view is opened on a device. After that the
  choice is kept per tree in the browser's own storage, the way the people recently looked at
  are kept, and read back when the view opens. Storage that cannot be read falls back to
  Living.
- It is never sent or saved to the server. Collaborators do not see it.

### Who is listed

- Under **Living**, the occasions are the birthdays of living people. The people with no
  birthday recorded are the living people without one.
- Under **Everyone**, the occasions are every birthday and every anniversary. The people with no
  birthday recorded are everyone without one.
- So under Everyone every person in the tree is in the view at least once: by a birthday, or in
  the people with no birthday. A person can also appear twice, by a birthday and by an
  anniversary.
- No birthday means no birth, a year alone, a year and month, a month alone, or a legacy birth.

### The calendar's order and words

- It runs from today to the day before today's date next year, inclusive, so each occasion falls
  exactly once.
- It is grouped by calendar month, starting with today's month. A month with nothing in it has
  no heading. A heading names the year whenever it is not the current year.
- Within a day: birthdays first, then anniversaries, each in order of name as the rest of the
  editor sorts names, then by id.
- A 29th of February occasion is listed on the 28th in a year without one. Its row says it is a
  leap day.
- Every row starts with its mark: 🎂 for a birthday, whether or not the person is living, and
  🕊️ for an anniversary.
- Every row has the day of the month and the short weekday, and the person's name, the unnamed
  included, the way the editor names a person in a sentence. In the coming seven days it also
  says "today", "tomorrow" or "in N days". After that, by kind:
  - a living person's birthday: "turns 74" when the year of birth is known, and nothing more
    when it is not;
  - the birthday of someone not living: "born 1940" when the year of birth is known, and
    nothing more when it is not;
  - an anniversary: that it is the day they died, with the year and the years it will have
    been, for example "died 2011 · 15 years".
- The age is the occasion's year less the year of birth. The years since a death are the
  occasion's year less the year of death. Below 1 there is nothing to count: a birthday on the
  day of birth says no age, and a death less than a year ago has no anniversary in the list.
- Today is the viewer's local date, read when the view is shown and again whenever the page
  becomes visible.

### The entry

- An editor's line reads "Born [month] [day], [year], died [month] [day], [year]".
- The month and day are blanks drawn over real selects, laid over them unseen, the way the sex
  sign is. That way a phone brings up its own picker and nothing here draws a menu. Each has an
  empty choice that clears it. An empty month blank says "month" and an empty day blank says
  "day", in the hint's handwriting.
- A day blank cannot be opened while its date has no month.
- The year blanks are typed blanks taking digits only, four at most, with the number pad on a
  phone.
- A select saves on choice. A year blank holds its own draft, the way the nickname blank does,
  and saves when the draft is a whole acceptable year or empty. Leaving it with any other draft
  puts the saved year back.
- While a draft or a choice breaks a rule, the blank is marked invalid and a short line under
  the dates says which rule. The same line says when an edit cleared a day. It is announced
  politely. A choice that breaks a rule is not saved, and its select goes back to what is.
- Where the date of death would come before the date of birth, the date being edited is the one
  refused, whichever it is.
- **The date of death is optional.** For someone with none recorded, its three blanks stand
  empty with the same hints as the date of birth's, and nothing more is made of them: no
  special look, no prompt and no warning.
- A reader's line is a sentence of what is recorded and nothing else, as today, with the dates
  in words.
- The field names for assistive technology are "Month of birth", "Day of birth", "Year of
  birth", "Month of death", "Day of death" and "Year of death".
- Month names are English, like the rest of the interface. The order is month, day, year.

### The canvas box and the lists

- The box shows the year of birth, followed by "–" and the year of death when there is one, as
  today. With no year of birth it shows nothing, as today.
- Search answers, on the canvas and in the phone's sheet, show "1952–2011", "1952–" or
  "–2011", as today.
- Search does not look at dates. It does not today either.

### The members list button goes

- It is in the phone's sheet only. A wide screen has no such button, and nothing changes there.
- It is one toggle drawn in two places, and both go:
  - "⊟ All members" / "⊟ Hide members", in the open sheet when nobody is selected;
  - "⊟ Members", in the sheet's footer when someone is selected. The footer holds nothing else
    and goes with it.
- The toggle's open state goes from the editor's state, the app's hook and the harness's
  stubbed adapter. So does the step that closed the list after a person was opened from it.
- The rows themselves stay, as the sheet's list of search answers while there is a query and
  as the list of who can be picked while a relative is being picked. Their ranking, their look
  and what pressing one does are unchanged.
- What the sheet holds afterwards:
  - put away, nobody being picked: the search box, and its answers while there is a query (as
    today);
  - open, nobody selected: the search box, its answers while there is a query, and ＋ Add
    member;
  - open, someone selected: their entry, and nothing under it;
  - while a relative is being picked: the picking note, the search box and who can be picked
    (as today).
- With someone open, search is reached by putting the sheet away, where the box waits, or by
  closing the entry. Nothing is added to the entry to stand in for the footer.
- With no query and nobody being picked, the sheet lists nobody. The Calendar view is the
  list, and under Everyone it holds every person in the tree. It is reached from the top bar,
  as everywhere else, and not also from the sheet.

### The server

- The person create and update schemas accept birth and death only in their shapes, and only as
  real calendar dates. Anything else is a 400 with the existing error shape.
- The server does not check "not after today" or "death not before birth". It has no notion of
  the viewer's today, and an update carries one field.
- The server cannot import the client's module, so its check is its own. Its tests cover the
  same examples the client module's do.
- WebSocket clients cannot write to the document, so the REST routes are the only way in and
  this one check covers every write.

### The Calendar view

- It is part of the editor, not a new route. The tree's session, its live connection and the
  people present stay as they are while it is shown.
- The view switch sits in the top bar in both shells, between the tree's name and the people
  present: two choices, "Tree" and "Calendar", the current one marked. The tree's name trails
  off before anything else in the bar gives way.
- While Calendar is shown, the canvas, everything floating over it, the sidebar and the phone
  sheet are put away. The top bar and the gone-tree notice stay.
- Switching back to the tree shows the canvas exactly as it was: viewport, selection, highlight,
  family focus and place. The simplest way is to keep the tree view mounted and hidden. React
  Flow measures nodes when they mount, so check that a canvas hidden and shown again is not
  measured at zero.
- A tree always opens on the tree view. The view is not remembered across a reload, sent or
  saved. The filter is, on the device, as above.
- While a relative is being picked the switch cannot be pressed.
- The editor's document-level keys (Backspace and Delete, "/", Escape, the family arrows) do
  nothing while Calendar is shown.
- Pressing a name, on the list or in the people with no birthday, switches to the tree view and
  opens that person the way a search answer does: selected and brought into view, and on a
  phone the sheet opened on their entry.
- The people with no birthday recorded are a folded section after the last month, its heading
  saying how many ("12 people with no birthday recorded"). It is folded each time the view
  opens. It is not shown when there is nobody in it.
- With nothing to list under the filter, a sentence says so. For someone who may edit people,
  it adds that a birthday is recorded in a person's entry, after "Born".
- The list is derived from each new snapshot of the tree, so a collaborator's edit shows at
  once. A change never moves the scroll.
- Every role gets the view in full.

### Visual language

- The view is a sheet of the notebook under the top bar. Month headings are titles in
  handwriting, like a page heading in a diary. The day, the weekday, the age, the years and the
  "in N days" are typed in mono. Names are handwritten.
- **The marks.** 🎂 and 🕊️ stand at the start of each row, at the row's text size. The dove is
  written with the emoji presentation selector, so every platform draws the picture and not a
  plain text glyph. The row's words already say which kind it is, so the mark is hidden from
  screen readers and the row is not read out twice. Otherwise an anniversary row is set like
  a birthday row.
- These are the first colour emoji in the app. The design system says icons are plain Unicode
  glyphs set in the text, and that nothing on the page is coloured unless it is the
  highlighter or about to remove something. Both rules gain these two marks as an exception
  the owner asked for. Each platform draws its own emoji, so the marks will look a little
  different on an iPhone, an Android phone and Windows.
- Today's rows, birthdays and anniversaries alike, are the one gold thing on the page, as the
  thing being pointed at.
- The rows take the existing look and press of the sheet's search answers, the rows the
  members list was drawn with.
- The view switch and the filter are each a quiet pair of text actions. Share stays the top
  bar's only gold control.
- The design system document is updated in the same change: the top bar entry, the details
  panel's born-and-died line, the Blank entry (a blank can be drawn over a select), a new
  entry for the Calendar view, its filter and its two marks, the Icons entry and the colour
  rule (the exception above), and the Plain button entry, which names "All members" as its
  example and needs another.
- The product description is updated too: what an editor records about a person, a line for
  the Calendar view in what the editor does, and "birthday" and "anniversary" in the
  terminology.

### What does not change

- The database schema, the event log, the shared document's shape, the WAL drain and room
  loading.
- The session's commands, permissions and transport.
- Partnership dates (since and until), which stay free text.
- The family browser, highlight, auto-layout and the generation guides.
- Search, apart from the sheet's list of answers losing the button that also opened it.

## Testing Decisions

### What a good test is here

- It asserts what a person sees and what is stored: the words in the entry, the string a
  choice saves, the rows and headings in the list, who opens when a name is pressed.
- It finds controls by role and accessible name and people by their names. It does not assert
  class names, which component drew something or where the view's state is held.
- It fixes today. Nothing asserts against the real clock.
- It would survive the entry or the list being rebuilt another way.

Three seams, agreed with the owner on 2026-11-07.

### Seam 1: the dates module (node:test)

Pure: stored strings, parts, a filter and a today in, answers out. Covered:

- every shape read and written back unchanged, empty included, for birth and for death;
- legacy values read as legacy with their text: "circa 1952", "3:4:1980", "1952-3-4", "14 March
  1952";
- calendar validity: the 31st of April refused; the 29th of February with a leap year, with a
  common year and with no year; month 13; a three-digit year;
- not after today, at each precision: a year, a year and month, a whole date;
- death not before birth, as far as both are recorded: different years; the same year with
  months; the same month with days; the same year where one has no month (accepted); a date
  with no year (accepted);
- the days a month offers, February with and without a year;
- what an edit leaves behind: a month change that clears the day, a year that clears the 29th of
  February, clearing the month clearing the day, each saying so;
- the sentence forms and the years for the box and lists, legacy included;
- living: no death; a death of each shape, legacy included; turning 110 and turning 111; no
  year of birth;
- the calendar with a fixed today, under each filter: today first; the turn of the year, with
  the next year named; months with nothing left out; birthdays before anniversaries within a
  day, then by name; "turns", "born" and "died · N years", and "turns" and "born" without
  their numbers when the year of birth is missing; "today", "tomorrow", "in N days" and nothing
  past a week; a leap-day birth
  and a leap-day death in a common and in a leap year; an occasion on the day before today
  falling last; under Living, no anniversaries and nobody who has died or is over 110, in
  either list; under Everyone, every person in the tree in one list or the other; an
  anniversary from a whole date of death only, and none from one that is empty, a year alone,
  a month alone, a year and month, a day and month without the year, or legacy text; a year
  alone, a month alone, a year and month and a legacy birth among those with no birthday.

### Seam 2: the server's person schema (server node:test)

- Each shape and the empty string accepted for birth and for death, on create and on update.
- Refused with a 400: legacy-looking text, an impossible date, a month or day missing its
  leading zero, a day without a month.
- An update carrying only one of the two fields accepted on its own.
- The same examples as Seam 1 where they overlap.

### Seam 3: the offline editor harness (Playwright)

The real editor over a stubbed session, no server and no real tree. The clock is fixed with
Playwright's clock control, to a date whose year ahead holds a February without a leap day.

- **A new seed** holds everything the view has to say: a birthday today, one tomorrow, one later
  this month, one next month, one in January, a leap-day birthday, a birthday with no year, a
  year of birth alone, a legacy birth, someone who died with a whole date of death in the year
  ahead and a birthday, someone who died with a year of death alone, someone who died with a
  day and month of death but no year, someone born before 1900 with no death, and someone with
  nothing recorded.
- One test walks the view: switch to Calendar; Living chosen, with the headings and rows in
  order, today's marked, an age and a missing age, and nobody who has died; switch to Everyone
  and see the dead person's birthday ("born", marked 🎂) and their anniversary ("died · N
  years", marked 🕊️) appear, no anniversary for the death without a year, and the count of
  people with no birthday grow; reload, return to the view and find Everyone
  still chosen; Backspace removes nobody; pressing a name returns to the canvas with that
  person selected; the canvas is where it was left.
- One test records dates: as an editor, pick a month, a day and type a year of birth, and see
  the saved value, the sentence and the box's year; record a whole date of death and see it
  saved; enter a date of death before the date of birth and see it refused; leave a
  half-typed year and see it put back; open the legacy person and see the old text replaced by
  the first save.
- At a 390px viewport with the phone-shell flag: the switch, the presence and Share inside the
  bar; rows and the two filter choices at least 44px tall; no "All members" button in the open
  sheet with nobody selected, and no "Members" button with someone open. This belongs in the
  desktop project, because the touch project lays the harness out at 980px.
- **The entry spec changes.** Its "Backspace in a blank" test types into the date-of-birth
  blank, which becomes a year blank holding a draft.
- **The phone search spec stays as it is** and is the check that removing the button left the
  sheet's search answers working. Its opening comment mentions "⊟ Members" as history and can
  stay.
- No spec for this feature reaches the server. None may open an existing tree.

The browser suite is kept small on purpose (see the repository's working notes). Wording,
ordering and every edge case belong in Seam 1, not here.

### What is not tested, and why

- A real midnight passing while the view is open. Seam 1 covers the calendar for any today, and
  re-reading the date on becoming visible is one line.
- The live connection. Collaborators' edits reach the view through the same snapshot every
  other part of the editor reads.
- Storage that cannot be read. Falling back to Living is a guard around one read, the way the
  recently looked-at people already guard theirs.

### Prior art

- The families and highlight modules' tests, for a pure reading over a graph built from arrays.
- The person summary's tests, for life dates, and the person normaliser's tests, for values
  written before a rule existed.
- The recently looked-at people module, for a per-tree choice kept in the browser's storage.
- The server's client-input tests, for refusing malformed input.
- The entry spec, for typing into blanks with the harness's apply flag, and the read-only spec,
  for a viewer getting the same view with no fields.
- The family browser spec, for a new harness seed and for checks at a phone's width in the
  desktop project.

### Running them

- Pass the line reporter. The configured reporter serves a report and blocks when a test fails.
- Playwright reuses the developer's running dev server. A failure straight after a file was
  saved is probably a hot reload resetting the page mid-test: wait a moment and run again before
  believing it.
- Take a baseline of the offline suite before starting, and judge a suspected regression by
  reverting the change.

## Out of Scope

- Reminders of any kind: notifications, texts, emails.
- Exporting or subscribing to the list from another calendar.
- A month-grid calendar.
- The list across all of a person's trees, on the dashboard or anywhere else.
- Wedding anniversaries.
- Lunar-calendar dates.
- Approximate dates ("circa", "before 1900", "1950s"). They now belong in a person's notes.
- Filters other than Living and Everyone: anniversaries alone, one branch, one side, one
  generation.
- A filter kept on the account, or shared with the family.
- A person's age shown in their entry or on the canvas.
- Converting legacy dates, by hand or by script.
- Partnership dates.
- A link to the Calendar view, or remembering the view across a reload.
- Remembering where the list was scrolled.
- A way into the Calendar view from the phone's sheet.
- Anything added to a phone's open entry to reach search from it.

## Further Notes

- **Decided by the owner on 2026-11-07:**
  - The request: a list-style birthday calendar of the tree's people, and a date of birth
    recorded through proper fields for month, day and year.
  - The three test seams.
  - Removing the members list button, because the Calendar view is the better list. "The
    button" is read here as the one toggle in both places it is drawn ("All members" and the
    footer's "Members"). That reading was not put to the owner.
  - People who have died stay in the view, with their birthdays and the anniversaries of their
    deaths, behind a choice between the living only and everyone.
  - The date of death gets the same month, day and year fields as the date of birth, all
    optional. This replaces the owner's first request that a death be a year only, since an
    anniversary needs a day. The alternative offered and not taken was to keep the year only
    and have no anniversaries.
  - An empty date of death is simply left empty, with no special look. A death is on the
    calendar only when it has a proper date, which the owner defined as all three parts:
    month, day and year.
  - The view is called Calendar, and its rows are marked 🎂 for a birthday and 🕊️ for the day
    someone died.
- **Decided while writing this spec and not put to the owner.** Each is a judgement and can be
  overturned without disturbing the rest:
  - one string in ISO order and not three columns;
  - which partial dates are allowed (a month alone, a year and month);
  - the year typed and not picked from a list;
  - no migration, with legacy dates shown as written until entered again;
  - "living" meaning no death recorded and not turning more than 110;
  - Living as the first choice, then kept per tree on the device;
  - the birthday of someone who has died saying "born 1940", not "would have turned 86";
  - birthdays before anniversaries within a day;
  - comparing the two dates only as far as both are recorded;
  - a 29th of February listed on the 28th;
  - clearing the day, rather than refusing the edit, when a month or year change makes it
    impossible;
  - the switch in the top bar rather than the phone sheet, and not also offered in the sheet
    where "All members" stood;
  - search reached from a phone's open entry only by putting the sheet away or closing the
    entry;
  - the folded list of people with no birthday;
  - "today", "tomorrow" and "in N days" for one week;
  - today's rows in gold, anniversaries included;
  - the marks hidden from screen readers, since the row's words already say which kind it is;
  - a birthday still needing only its month and day, while an anniversary needs the whole date;
  - English month names in month, day, year order.
- **Birthdays and anniversaries are held to different standards.** The owner asked for a
  proper date, month, day and year, before a death goes on the calendar. That rule is about
  deaths. A birthday without its year still goes on: story 9 records one precisely so the
  family knows when to celebrate. So a family that knows the day someone died but not the
  year gets no anniversary, and nothing in the entry tells them why. If that turns out to
  confuse people, a line under the date of death is the place to say so.
- **Lunar anniversaries.** Many families, Vietnamese and Chinese families among them, keep the
  anniversary of a death by the lunar calendar. This spec places every anniversary on the
  recorded solar date. A lunar anniversary falls on a different solar day each year, so a family
  that keeps one will see the wrong day here. Supporting it is its own piece of work.
- **What the stricter dates cost.** The code says outright that dates are kept as the family
  wrote them because "circa 1952" is a date a family keeps on purpose. This spec reverses that.
  An approximate date can no longer be recorded as a date. It can be recorded as a year, with
  the rest in the notes.
- **The data on the owner's machine.** On 2026-11-07 the local database held 128 people across
  5 trees. 16 dates of birth and 2 dates of death are bare years, which are already in their new
  shape. 1 date of birth has the shape of digits separated by colons, like "3:4:1980". Nobody
  can tell whether its month comes first, so it stays as written until someone enters it again.
  Every other date is empty. There is no deployment elsewhere, which is why no migration is
  needed.
- **What removing the members list costs.** Under Everyone every person in the tree is in the
  view, by a birthday or in the folded list, so nobody is out of reach on a phone. Under Living,
  people who have died are reached by search, on the canvas or with the family arrows. The
  members list was also the only way to reach search from a phone's open entry without putting
  the sheet away first.
- **A browser tab open across the deploy** still sends free text and will have date edits
  refused. That is the same failure an edit refused for any other reason takes today.
- **Restoring from the event log.** A person restored by hand from the event log, as the working
  notes describe, may come back with a legacy date. It is shown as written. The session's own
  restore of a person would have such a value refused by the server, but no control in the app
  reaches that path today.
- **The iPhone app.** Its spec keeps the rules about a tree in one place, shared with the web.
  The dates module is such a rule and belongs with them if that work goes ahead.
- **There is no issue tracker.** This file is the issue, and `ready-for-agent` in its front
  matter is the triage label.
