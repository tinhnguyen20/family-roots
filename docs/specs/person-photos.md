---
title: Photos for the people in a tree
labels: [ready-for-agent]
created: 2026-10-10
revised: 2026-11-18
---

## Problem Statement

A tree of names and dates is hard to read at a glance. I recognise my relatives by their
faces, and so does everyone I invite, most of whom are looking at the tree on a phone.

The app already has a place for a photo. Every person box on the canvas has a small hatched
square holding an initial, and a person's entry has a larger one. But there is no way to put a
photo there. The slot is a placeholder that never gets filled.

The photos I have are ordinary phone pictures: large, often of several people, rarely framed
on one face. I need to pick the face out of a bigger picture before it is any use at 30 pixels
across.

And because relatives I have only met through an invite link can edit my tree, I need to know
that whatever they upload is really a picture, cannot run anywhere, and is seen only by the
family.

Most relatives would rather put up their own face than wait for me to find a picture of them.
Many of them were invited to view, not to edit, and the app has no idea which person in the
tree is which account, so today there is no way for someone to say "that box is me" and give
it their photo.

## Solution

- **Someone who can edit presses the photo slot** in a person's entry and chooses a JPEG or
  PNG from their device.
- **A crop step opens.** The picture sits under a square frame. They drag it and zoom it until
  the face fills the frame, then press "use photo".
- **The photo appears** in the person's entry, on their box on the canvas, and everywhere else
  the hatched placeholder is drawn today.
- **Everyone in the tree sees it at once**, without reloading.
- **A photo can be changed or removed**, and undo takes either back.
- **Anyone in a tree can mark one person as themselves** by pressing "This is me" in that
  person's entry. Whoever starts a tree is marked as the person it starts with.
- **Everyone can set their own photo.** Someone who can only view or comment gets the photo
  control on their own person, and on nobody else. They can change that photo and nothing else
  about that person.
- **People who can only view or comment see every other photo** and are offered no way to
  change them.
- **Only members of the tree can load a photo.** A photo's address is useless to anyone else.
- **Only real JPEG and PNG pictures are accepted.** Anything else is refused with a reason,
  and what is stored is a small picture the server made itself, never the file that was sent.

## User Stories

### Adding a photo

1. As someone editing a tree, I want to press the empty photo slot in a person's entry, so
   that adding a photo starts where the photo will be.
2. As someone editing a tree, I want that press to open my device's own file picker, so that I
   choose a picture the way I do everywhere else.
3. As a relative on a phone, I want the picker to offer my photo library and my camera, so
   that I can use a picture I have or take one now.
4. As someone editing a tree, I want the picker to offer only JPEG and PNG files, so that I am
   not shown files that will be refused.
5. As someone editing a tree, I want the empty slot to say what pressing it does, naming the
   person, so that a screen reader user knows whose photo they are adding.
6. As someone using a keyboard, I want to reach the photo slot with Tab and press it with
   Enter or Space, so that adding a photo does not need a mouse.
7. As someone editing a tree, I want cancelling the file picker to change nothing, so that
   backing out costs nothing.

### Choosing the wrong file

8. As someone editing a tree, I want a file that is not a JPEG or PNG to be refused before the
   crop opens, with a sentence saying why, so that I know to pick another.
9. As someone editing a tree, I want a file that is named like a picture but is not one to be
   refused the same way, so that a renamed file does not get as far as an upload.
10. As someone editing a tree, I want a picture the browser cannot open to be refused with a
    sentence saying so, so that I am not left looking at an empty crop.
11. As someone editing a tree, I want a picture too small to make a usable portrait to be
    refused with a sentence saying so, so that I do not end up with a blur.
12. As someone editing a tree, I want a refusal to leave the person exactly as they were, so
    that a wrong file never costs me the photo they already had.

### Cropping

13. As someone editing a tree, I want the picture I chose shown under a square frame, so that
    I can see exactly what will become the photo.
14. As someone editing a tree, I want the picture to start centred and filling the frame, so
    that a picture that is already a portrait needs one press.
15. As someone editing a tree, I want to drag the picture to move it under the frame, so that
    I can bring one face out of a group picture.
16. As a relative on a phone, I want to pinch to zoom, so that cropping works the way it does
    in every other app on my phone.
17. As someone at a desk, I want the mouse wheel and a slider to zoom, so that I can zoom
    without a touch screen.
18. As someone using a keyboard, I want the arrow keys to move the picture and plus and minus
    to zoom, so that I can crop without a pointer.
19. As someone editing a tree, I want the frame always fully covered by the picture, so that a
    photo never has an empty strip down one side.
20. As someone editing a tree, I want zooming to stop before the result would be a blur, so
    that I cannot make a photo out of forty pixels.
21. As someone editing a tree, I want a picture taken sideways to appear the right way up, so
    that I do not need a rotate control.
22. As someone editing a tree, I want the frame drawn in the shape the photo will have, so
    that what I see while cropping is what I get.
23. As someone editing a tree, I want "use photo" and "cancel" both in reach, so that I can
    finish or back out at any point.
24. As someone editing a tree, I want Escape to cancel the crop, so that the keyboard has a
    way out.
25. As someone editing a tree, I want cancelling the crop to record nothing and upload
    nothing, so that looking is free.
26. As someone editing a tree, I want Delete and Backspace to remove nobody while the crop is
    open, so that a key meant for the crop can never delete a person.
27. As someone using a screen reader, I want the crop announced as a dialog about that
    person's photo, with focus kept inside it until it closes, so that I know where I am.
28. As someone editing a tree, I want focus returned to the photo slot when the crop closes,
    so that my keyboard has not lost its place.

### Saving

29. As someone editing a tree, I want "use photo" to show that it is working, so that I do not
    press it twice.
30. As a relative on a phone, I want only the small cropped picture to be sent, so that adding
    a photo from a 12 megapixel original does not spend my data.
31. As someone editing a tree, I want the crop to close and the photo to be in the entry as
    soon as it is saved, so that I can see it worked.
32. As someone editing a tree, I want a save that fails to leave the crop open with what went
    wrong, so that I can try again without choosing and cropping the picture a second time.
33. As someone editing a tree, I want a failed save to leave the person's photo as it was, so
    that the canvas never shows a photo the tree does not have.
34. As someone editing a tree, I want to be told when I have added too many photos in a short
    time and when I can try again, so that a limit does not look like a fault.

### Seeing photos

35. As anyone in a tree, I want a person's photo on their box on the canvas, so that I can
    find people by face.
36. As anyone in a tree, I want a person's photo at the top of their entry, in the sidebar and
    in the phone sheet, so that I know whose details I am reading.
37. As anyone in a tree, I want a person's photo beside their name in search results and in
    the list of everyone in the tree, so that two people with the same name can be told apart.
38. As anyone in a tree, I want a person with no photo to keep the hatched square and their
    initial, so that the canvas looks the way it does today until photos are added.
39. As anyone in a tree, I want the initial shown until a photo has loaded, and kept if it
    will not load, so that a slow connection never leaves a hole in a person's box.
40. As anyone in a tree, I want photos to load without the canvas shifting, so that people do
    not move under my finger.
41. As anyone in a tree, I want a photo I have already seen to appear at once the next time,
    so that opening the tree again does not fetch every face again.
42. As a relative on a phone, I want photos sharp on a high density screen, so that faces are
    not blocky at the size I see them.
43. As someone opening a tree of hundreds of people, I want the canvas usable while the
    photos are still arriving, so that photos never hold up the tree.

### Changing and removing a photo

44. As someone editing a tree, I want pressing an existing photo in the entry to offer
    choosing another or removing this one, so that both are one press from the photo.
45. As someone editing a tree, I want choosing another to take me through the same picker and
    crop, so that there is one way to set a photo.
46. As someone editing a tree, I want removing a photo to put the hatched square and the
    initial back, so that the person looks like anyone else without one.
47. As someone editing a tree, I want undo to bring back a photo I just removed, so that a
    wrong press costs one more.
48. As someone editing a tree, I want undo to bring back the previous photo after I replaced
    it, so that a worse photo is easy to take back.
49. As someone editing a tree, I want undo after adding a first photo to leave the person with
    none, so that undo means the same thing here as everywhere.
50. As someone editing a tree, I want a person I removed and then restored with undo to come
    back with their photo, so that restoring a person restores all of them.

### Other people editing at the same time

51. As someone in a shared tree, I want a photo a collaborator just added to appear on my
    canvas without a reload, so that the tree I see is the tree as it is.
52. As someone in a shared tree, I want a photo a collaborator removed to go from my canvas
    the same way, so that I am not looking at something that was taken down.
53. As someone cropping a photo, I want the crop to close quietly if a collaborator removes
    that person, so that I am not left cropping a photo for nobody.
54. As someone in a shared tree, I want the later of two photos saved for the same person to
    be the one everybody ends up with, so that we all see the same face.
55. As someone cropping a photo, I want collaborators' edits to carry on arriving behind the
    crop, so that cropping does not freeze the tree.

### Roles

56. As someone who can edit, I want to add, change and remove photos, so that filling in the
    tree includes its faces.
57. As an admin, I want to do the same, so that my role is never less than an editor's.
58. As a viewer, I want to see every photo and be offered no way to change one except my own,
    so that I am shown only what my role allows.
59. As a commenter, I want the same as a viewer, so that commenting does not quietly include
    editing.
60. As the person who started a tree, I want the server to refuse a photo from someone who
    may not edit, unless it is for the person they marked as themselves, whatever their
    browser offers them, so that the rule does not depend on the interface.
61. As someone whose role was lowered while the crop was open, I want the save refused and to
    be told, so that I am not left believing it worked.

### Marking yourself

62. As anyone in a tree, I want a "This is me" control in a person's entry, so that I can say
    which box is me.
63. As a viewer or a commenter, I want "This is me" offered to me too, so that I do not need
    to be able to edit to put my own face up.
64. As anyone in a tree, I want to be marked as only one person in a tree, so that the tree
    never thinks I am two people.
65. As anyone in a tree, I want marking a different person to move my mark there, so that a
    wrong press is fixed with one more.
66. As anyone in a tree, I want "This isn't me" on the person I marked, so that I can take the
    mark back.
67. As anyone in a tree, I want a person someone else has already marked not to be offered to
    me, so that two accounts can never claim one person.
68. As someone who pressed "This is me" at the same moment as another relative, I want to be
    told the person has just been taken, so that I am not left believing I marked them.
69. As anyone in a tree, I want my own entry to say that this is me, so that I can see the mark
    took.
70. As the person who starts a tree, I want to be marked as the person it starts with, so that
    I do not need to mark myself in a tree I made.
71. As someone who belongs to several trees, I want my mark in each tree to be separate, so
    that marking myself in one tree changes nothing in another.
72. As anyone in a tree, I want my mark to stay put when I sign out and back in, or open the
    tree on another device, so that I mark myself once.

### Your own photo

73. As a viewer or a commenter, I want the photo slot in my own entry to be the same control an
    editor has, so that adding my photo works the way it does for everyone.
74. As a viewer or a commenter, I want every other field of my own entry to stay as it is for
    me now, so that marking myself does not quietly let me edit my own dates or relationships.
75. As a viewer or a commenter, I want undo to take back a photo I set for myself, so that undo
    means the same thing for me as for an editor.
76. As a viewer or a commenter, I want to be told if my mark was taken away while I was
    cropping, so that I am not left believing my photo was saved.
77. As an editor, I want to keep setting anyone's photo, my own included, whether or not I
    marked myself, so that marking is never needed to edit.
78. As the person who started a tree, I want the server to refuse anything but the photo from
    a viewer or a commenter, even on the person they marked, so that marking cannot be used to
    rewrite someone.

### Marks and the people behind them

79. As an admin, I want to see which person each member marked, in the list of who has access,
    so that I can spot a relative who marked the wrong box.
80. As an admin, I want to clear a member's mark, so that a wrong or mischievous mark can be
    undone without asking them.
81. As anyone in a tree, I want who marked whom kept between me and the admins, so that the
    tree does not show my account beside my box to every relative.
82. As anyone in a tree, I want my mark cleared when the person I marked is removed, so that I
    am not marked as nobody.
83. As anyone in a tree, I want undo of that removal to bring the person back without my mark,
    so that I choose to mark them again and nothing reattaches behind my back.
84. As someone who leaves a tree or is removed from it, I want my mark to go with my access,
    so that the person is free to be marked by someone else.

### Privacy

85. As the person who started a tree, I want a photo loadable only by members of that tree,
    so that a face is never visible to someone I did not invite.
86. As a member of a tree, I want a photo's address to show nothing to someone outside the
    tree who gets hold of it, so that a pasted link does not leak a relative.
87. As someone adding a photo, I want where and when it was taken stripped out, so that I do
    not share a home address by sharing a face.
88. As a member of a tree, I want opening a person never to make my browser contact a server
    outside the app, so that nobody can use a photo to see who is looking and from where.
89. As an admin, I want deleting a tree to delete every photo in it, so that deleting a tree
    means what it says.

### Safety of uploads

90. As the person who started a tree, I want only real JPEG and PNG pictures accepted, checked
    on the server and not only in the browser, so that the check cannot be skipped.
91. As the person who started a tree, I want a file whose contents do not match what it claims
    to be refused, so that a script named like a picture is not stored.
92. As the person who started a tree, I want every stored photo to be a picture the server
    made itself from the pixels, so that nothing hidden in an uploaded file survives.
93. As the person who started a tree, I want an uploaded file never to be saved under a name
    or a path the uploader chose, so that an upload cannot land somewhere it could be run.
94. As a member of a tree, I want a photo always delivered as a picture and nothing else, so
    that my browser can never be made to treat one as a page or a script.
95. As the operator, I want an upload over the size limit cut off while it is arriving, so
    that one request cannot fill the server's memory.
96. As the operator, I want a small file that unpacks into an enormous picture refused before
    it is unpacked, so that one upload cannot exhaust the server.
97. As the operator, I want uploads limited per person and per tree, so that one account
    cannot fill the database.
98. As the operator, I want the role checked before any of the upload is read, so that
    someone who may not edit cannot make the server do the work.

### Cost and operations

99. As the operator, I want each stored photo to be a few tens of kilobytes, so that ten
    thousand photos is a fraction of a gigabyte.
100. As the operator, I want photos stored without a new service to run, so that the app
     deploys the way it does today.
101. As the operator, I want where the bytes live kept behind one small interface, so that
     moving them to object storage later is a new adapter and not a rewrite.
102. As the operator, I want photos to work with several server instances, so that photos do
     not undo the work that made the server scale out.
103. As the operator, I want photos in the same backup as the tree they belong to, so that
     restoring a database restores its faces.
104. As someone recovering a deleted person from the event log, I want their photo still
     there, so that the recovery in the project notes still gives back the whole person.
105. As the operator, I want every stored photo guaranteed under a fixed size, whatever was
     uploaded, so that the per-tree ceiling bounds the bytes and not just the count.
106. As the operator, I want the upload limit to hold however many server instances run, so
     that adding instances does not raise it.
107. As the operator, I want a browser to fetch a photo from the server once and never again,
     so that faces seen every day cost the database nothing.
108. As the operator, I want image processing unable to crowd out sign-in, so that a burst of
     uploads does not slow everyone's sign-in.

## Implementation Decisions

### Vocabulary

- **Photo**: the one picture a person carries. Not "avatar", which the design system keeps
  for the circles showing who is present in the tree.
- **Portrait slot**: where a photo is drawn, or the hatched square and initial when there is
  none.
- **Crop**: the step between choosing a file and saving, where the picture is moved and
  zoomed under a square frame.
- **Photo address**: what a person's photo field holds. It names one stored photo in one tree.
- **Photo intake**: the server module that turns uploaded bytes into a stored photo or a
  refusal.
- **Photo store**: the interface behind which the bytes live.
- **Mark**: a member's statement that one person in the tree is them. Made with "This is me",
  taken back with "This isn't me".
- **Your person**: the person a member has marked. A member has at most one per tree.
- Interface copy says "account", never "user", as the product description settles.

### Permissions

- Adding, changing and removing a photo on anyone is the existing permission to edit a
  person's own details, which editors, admins and the owner hold and viewers and commenters do
  not.
- Two new permissions, both on the lowest rung of the role ladder so every role holds them:
  - **mark yourself**: make, move and take back your own mark;
  - **edit your own photo**: add, change and remove the photo on your person, and nothing
    else on them.
  They are permissions and not hard-wired, so a future role can be denied them.
- One small pure answer in the client permissions module: may this member change this
  person's photo? Yes if they may edit people, or if they may edit their own photo and this is
  their person. The entry and the session both ask it. Nothing compares roles.
- The server keeps one pure policy beside the existing member policy, taking the caller's
  role, whether the person is the caller's person, and which fields a person write touches.
  The editor role and above may write anything. Below it, only a write that touches the photo
  field alone, on the caller's own person, is allowed.
- Reading a photo requires only membership of its tree.

### The mark

- **Stored on the membership.** A member's row in the tree gains an optional person. It is
  unique, so one person is marked by at most one member, and the member row is unique per tree
  and account, so a member marks at most one person. Removing the person clears the mark;
  removing the member removes it with them.
- The server checks the person is in the same tree as the membership. The database cannot
  express that on its own.
- **It is membership data, not tree content.** Marking writes no tree event, touches neither
  the live document nor the event log, and is not broadcast to collaborators. It is read and
  written over HTTP only, alongside the member's role.
- **Who sees it.** A member learns their own person when they open a tree, beside their role.
  Admins see every member's person in the access list. Nobody else is told who marked whom.
- **Undo does not cover it.** Marking is not a tree edit, so the editor's undo neither makes
  nor takes back a mark. Undoing the removal of a marked person restores the person without
  the mark, because the mark was the member's and was cleared, not the person's.
- **A new tree** marks its creator as the person it starts with, in the same transaction that
  creates both. Existing trees start with no marks.
- **Recovery.** A mark is not in the event log, so recovering a deleted person from it does
  not bring their mark back. The member marks again.

### What is stored

- One normalized picture per upload: a square JPEG, at most 320 pixels a side, in sRGB, with
  no metadata, at a quality around 80, encoded with the library's mozjpeg setting. In practice
  15 to 25 KB.
- **Compression is the JPEG encode, and it is enforced, not hoped for.** Every stored photo is
  one the server encoded, so its size follows from its pixel size and quality. A stored photo
  is never larger than 64 KB. Measured with sharp 0.34 on 2026-11-18, the worst case (pure
  noise, 320 a side) is about 55 KB with mozjpeg at 80 and about 64 KB without it, so the cap is
  a guarantee and does not affect real photos. If an encode still comes out over the cap, intake
  encodes once more at quality 60. If that is still over, it refuses the picture as
  unreadable. Nothing over the cap is ever written.
- Postgres compression plays no part in this. See "Bytes in Postgres" under Schema.
- 320 is chosen against the largest place a photo is drawn (44 CSS pixels, so 132 device
  pixels on a 3x phone) with room for a larger view later.
- The uploaded file is never stored and never served. Only the picture the server made is.
- A picture smaller than 320 is stored at its own size. Nothing is ever upscaled.

### Schema

- **A photo record** per stored photo: its id, the tree it belongs to, who uploaded it, its
  byte size, its width and height, and when it was created. Indexed by tree, and by uploader
  and creation time for the rate limit (see Limits). Deleted with its tree by cascade.
- **A photo bytes record**, in a table of its own, keyed by the photo id and holding only the
  bytes. Deleted with its photo by cascade. Only the Postgres store adapter reads or writes it.
- The bytes are kept apart for two reasons. An ordinary query for photo records can never
  drag megabytes along by accident, and moving the bytes to object storage later means
  retiring one table and nothing else.
- The uploader is a plain id, as the event log's actor is, not a relation.
- **Photo bytes sit apart from every table the app reads often.** The account table, the
  membership table's role checks, the person table and the live document never carry or join
  photo bytes. Only the photo read route and the Postgres store adapter touch the bytes table.
- **Bytes in Postgres.** The bytes column is a plain bytes column (`bytea`) with its storage
  set to EXTERNAL: kept out of the row, with no compression attempt. The default storage
  (EXTENDED) would make Postgres try to compress each value before moving it out of the row.
  On a JPEG that attempt always fails, because the data is already compressed, so it only
  costs CPU on every write. The size win is the JPEG encode in intake, never Postgres.
  Prisma's schema cannot express a column's storage, so the migration that creates the table
  sets it with one hand-written statement.
- **The person table does not change.** The existing photo field keeps its name and its type.
- **The membership table gains the mark**: an optional person, unique, cleared when that person
  is removed. See "The mark".
- Photo ids are generated the same way person ids are. They are not secrets: reading is
  gated by membership, not by the id being hard to guess.

### The photo store (new seam)

- Three operations: put the bytes for a photo, get the bytes for a photo, and remove
  everything belonging to a tree.
- The production adapter keeps the bytes in Postgres, in the bytes table.
- An in-memory adapter serves the tests, in the way the in-memory WAL does for the drain.
- "Remove everything for a tree" is called when a tree is deleted. For Postgres the cascade
  has already done the work and the operation has nothing to do. It is in the interface now
  so that an object storage adapter needs no change to the route that deletes a tree.

### Photo intake (new server module)

Plain bytes in, a normalized JPEG with its dimensions out, or one named refusal. No request,
no response, no database: that is what makes it testable as a table. In order:

1. **Length.** More than the byte cap is refused. (The route's body reader enforces the same
   cap while the bytes arrive; this is the second line.)
2. **Signature.** The first bytes must be a JPEG signature or a PNG signature. Anything else
   is refused, whatever it was declared as. This is decided by intake's own check, before any
   image library sees the bytes, so that the library's other decoders (SVG, GIF, TIFF, WebP,
   HEIF, PDF) are never reached.
3. **Agreement.** The declared type must be the type the signature says. A PNG declared as a
   JPEG is refused.
4. **Dimensions.** The header is read first. More pixels than the pixel cap is refused before
   the picture is decoded. A shorter side under 64 pixels is refused as too small.
5. **Decode.** The whole picture must decode, with the decoder for its own type, under a time
   limit. A truncated or corrupt file is refused.
6. **Normalize.** Apply the orientation the file asks for. Flatten any transparency onto
   white. Crop to a centred square if it is not one. Scale down to at most 320. Convert to
   sRGB. Encode as JPEG with every piece of metadata left out.
7. **Size.** The encoded picture must be within the stored cap, with the one retry described
   in "What is stored".

- The library is `sharp`. It is the only new server dependency. Its loaders are restricted to
  JPEG and PNG with its `block` and `unblock` controls, as a second barrier behind the signature
  check. sharp 0.34.5 has these controls (checked 2026-11-18). Intake also hands the library
  the pixel cap as its own input limit.
- **Intake is bounded per instance.** sharp runs on Node's shared pool of worker threads,
  which defaults to four. `argon2` password hashing runs on the same pool, so unbounded image
  work would slow sign-in. Each instance runs at most two intakes at once, with one library
  thread each. An upload that finds both slots busy waits briefly, then gets a 503 with when to
  try again. The library's in-memory cache of decoded images is turned off, so memory after an
  intake goes back to what it was before.
- The refusals have stable codes, because the client turns them into sentences: not a JPEG or
  PNG; type does not match contents; too many bytes; too many pixels; too small; unreadable.
- Nothing in intake writes to disk, runs a command, or uses a name from the request.

### Limits (capacity knobs, in the style of the existing ones)

- Upload byte cap: 2 MB. The app's own crop sends tens of kilobytes; this is headroom, not a
  target.
- Pixel cap on what is decoded: 4 megapixels. The app's own crop sends at most 640 by 640.
- Stored size: 320 pixels a side, and at most 64 KB.
- Uploads per person: 30 in any 15 minutes, counted per signed-in person and not per address,
  since a family often shares one.
  - **Counted in Postgres, not in memory.** The existing limiters use `express-rate-limit`'s
    default store, which counts in each instance's own memory. With several instances that
    would let one person upload 30 times the instance count. This limit is a count of that
    person's photo records created in the last 15 minutes, read through the uploader and
    creation-time index. That count is exact across instances and needs no new store. Redis
    was not used because the app's Redis use fails open, so the limit would disappear when
    Redis is down.
  - It counts stored photos, which is what fills the database. Refused uploads do no storing,
    and the intake slots bound the CPU they cost.
- Stored photos per tree: 5,000. At a typical 25 KB that is about 125 MB for one tree, and the
  64 KB cap bounds it at about 320 MB.
- Concurrent intakes per instance: 2.

### API contracts

- **Upload a photo to a tree.** A POST to the tree's photos, whose body is the raw bytes of
  the picture and whose content type is `image/jpeg` or `image/png`. It is not a multipart
  form. There is therefore no filename, no field name and no form parser anywhere in the path.
  - Order of work: authenticate; check the role; check the rate limit and the tree's ceiling;
    only then read the body, under the byte cap; then intake; then the store; then the record.
  - The role check passes for the editor role and above, and for a member below it who has a
    person. The upload is not tied to a person yet, so the attach step is where "only your own"
    is enforced.
  - Success is a 201 carrying the photo address.
  - Not a member: 404, as every tree route answers. Member below editor with no person: 403.
  - Declared type is neither JPEG nor PNG: 415. Body over the cap: 413.
  - Intake refused it: 400 with the refusal's code.
  - Rate limit reached: 429 with when to try again. Tree at its ceiling: 409. Both intake
    slots busy: 503 with when to try again.
- **Read a photo.** A GET of the photo address.
  - Requires membership of the tree, at any role. Not a member, or no such photo in that
    tree: 404. A photo is looked up by its id and its tree together, so one tree's member
    cannot read another tree's photo by guessing an id.
  - The response is always typed `image/jpeg`. The type comes from the server, never from
    anything stored about the upload.
  - It carries: no content sniffing; a content security policy that allows nothing and
    sandboxes the response; inline disposition; and `Cache-Control: private, max-age=31536000,
    immutable`. Immutable is true because a new upload always gets a new address. A browser
    that has a photo never asks for it again, so it never revalidates. No ETag or
    Last-Modified is sent, because there is nothing to revalidate.
  - **It must not vary by Authorization.** The access token changes whenever it is refreshed.
    Varying the cache on it would discard every cached photo at each refresh. The browser's
    cache is private to the browser profile, and the client only asks for addresses in a tree
    the member has just opened, so it does not need the token as part of the cache key.
  - A refusal (404) carries `Cache-Control: no-store`, so someone who joins a tree later is
    never served a cached refusal.
  - One database round trip on a miss: the photo is looked up by id and tree, joined to its
    bytes, and only when the caller is a member of that tree.
- **Create and update a person.** The photo field stops being free text. It is accepted only
  when it is empty or is the address of a photo that exists in that same tree. Anything else
  is a 400. Create needs the rule as much as update does, because undoing a removal re-creates
  the person with the photo they had.
- **Update a person: who may.** The route's own role check drops from editor to any member,
  and the server's person-write policy decides the rest. A member below editor gets a 403 for
  any write that is not the photo field alone on their own person. Creating and removing
  people, moving them, and every relationship route stay at editor.
- **Open a tree.** The response gains the caller's person, or none, beside their role, and the
  bare list of people other members have marked, with no accounts attached.
- **Mark yourself.** A PUT to the tree's "me", whose body names a person or none.
  - Any member. Not a member: 404.
  - A person not in this tree: 400. A person another member has marked: 409, which is also
    what the loser of two simultaneous marks gets, from the uniqueness rule.
  - Naming a different person moves the mark. Naming none clears it. Success is a 200 with
    the person now marked, or none.
- **The access list.** Each member in the admin's list of who has access carries their person,
  or none, with that person's name.
- **Clear a member's mark.** The existing admin route that changes a member also accepts
  clearing their person. It does not accept setting one: an admin cannot mark someone as a
  person on their behalf.

### The photo address

- It is a path relative to the API root: the tree, then its photos, then the photo id. It
  carries no host and no scheme.
- It lives in the person's existing photo field, so it travels through the event log, the
  live document and Postgres exactly as a name or a date does. No new event kind, no change
  to the live document's shape, no migration of persisted documents.
- **The client never trusts it.** Before using a person's photo field the client checks that
  it has the address shape and names the tree being viewed. Anything else, including a full
  URL, is treated as no photo. A string out of the shared document is never placed in an
  image's source.
- This matters because the live document is not a trust boundary: it holds whatever was
  written before this rule existed and whatever the socket accepts.

### Closing the existing hole

- Today the server accepts any string of up to 2,000 characters as a person's photo and the
  entry renders it as an image. Any editor can make every relative's browser contact a server
  of the editor's choosing, simply by their opening that person.
- Both halves above close it: the server refuses anything but a real address in the same
  tree, and the client refuses to load anything else regardless.
- Existing rows are left alone. A value that is not an address simply reads as no photo.

### How a photo reaches a person

- Two steps, in this order: upload the cropped picture and receive its address; then write
  that address to the person through the existing immediate person update.
- The second step is the path that already exists, so the event log, the broadcast to
  collaborators, the optimistic display, the failure message and undo are not rebuilt.
- An upload that succeeds and is never attached (the tab closed in between) leaves a stored
  photo that nothing points at. That is accepted. See retention.

### Retention

- A photo is deleted only when its tree is deleted.
- Replacing or removing a photo, and removing a person, leave the old photo stored. Two
  things put an old address back and need it to resolve: undo, and the recovery of a deleted
  person from the event log described in the project notes.
- The cost is bounded by the per-tree ceiling and is small: a replaced photo is about 20 KB.

### The Tree session

- The transport seam gains one operation: upload a picture, resolve with its address.
- The session gains one command: set a person's photo from a picture. It uploads through the
  transport and then applies the address as an immediate person update, recording the inverse
  so that undo restores whatever was there before, including nothing.
- Removing a photo needs no new command. It is the existing immediate person update with an
  empty photo. It must not go down the debounced path that typed fields use.
- The new command, and removing a photo, are gated by the permissions module's "may change
  this person's photo", not by the plain permission to edit a person. For a viewer or a
  commenter that means their own person only, and the immediate person update carries the
  photo field alone, which is the only write the server will take from them.
- Undo of a photo change replays an update of the photo field alone, so a viewer can undo
  their own. If the server refuses it, because the mark was cleared in between, it fails the
  way any refused save does.
- **The session knows the member's person.** It is read with the role when the tree opens.
  The session gains one command, mark yourself as a person or as nobody, which goes through
  the transport and updates the session's own record once the server agrees. A 409 is
  reported as the person having been taken. A mark is not pushed onto the undo stack.
- The session's record of the member's person is cleared when that person is removed from the
  tree, whether locally or by a collaborator, mirroring what the database does.
- A failed upload changes nothing, reports through the session's existing error channel, and
  tells its caller it failed, so the crop can stay open.
- The session checks the person still exists when the upload returns. If they have gone, the
  address is dropped and nothing is written.

### The React adapter over the session

- It gains three operations: set a person's photo from a picture, which answers whether it
  worked; remove a person's photo; and mark yourself as a person or as nobody. It exposes the
  member's person.
- The editor harness's stubbed adapter grows the same three, and writes them to its actions
  readout, with the picture's type, byte size and pixel dimensions for a photo, as it records
  every other command.

### Loading photos in the client

- One loader, used by every portrait slot. Given a photo address it fetches the bytes with
  the signed-in person's credentials and hands back something an image can show.
- This is needed because sign-in is a bearer header, which an image tag cannot send. The
  authenticated fetch helper grows a way to return bytes, sharing the existing retry after a
  refreshed token.
- The loader fetches each address once however many slots ask for it, keeps the result for
  the life of the editor, limits how many fetches run at once, and releases what it holds
  when the editor closes.
- Until a photo arrives, and if it never does, the slot shows the initial. A slot is the same
  size with and without a photo, so nothing moves.
- A new address for the same person is simply a different address: the slot shows the initial
  or the old photo until the new one is ready.
- **The bytes fetch must use the browser's cache.** It does not set a cache mode that bypasses
  the HTTP cache. That cache, filled under the immutable header, is what makes a photo seen
  yesterday cost no request today. The in-memory copy only covers the life of one editor.

### Photos and the API's origin

- In development the app reaches the API through the dev server's proxy, on the same origin.
  The container setup serves the app and the API on different origins.
- On a different origin, the bearer header makes every photo read a CORS request that needs a
  preflight. Browsers keep preflight results per address and for a short time (5 seconds by
  default, at most 2 hours in Chromium). So reopening a tree of 300 people sends 300 preflight
  requests to the API before the cached photos can be used. Preflights never reach Postgres,
  because the CORS middleware answers them, but they do cost a round trip per photo.
- **Recommended deployment: serve the API under the app's own origin**, as the dev proxy
  already does. Photo reads are then same-origin, need no preflight, and come straight from
  the browser cache.
- Where the API stays on another origin, the CORS setup sends the longest preflight lifetime
  browsers honour (two hours), and the extra round trip is accepted.

### Where photos are drawn

- **Person entry**, at 44 pixels, in the sidebar and the phone sheet. This is the only place a
  photo is added, changed or removed.
- **Person box** on the canvas, in the 30 pixel square that holds the initial today. Display
  only: a press on it is a press on the person, as now.
- **The phone sheet's header**, **search results**, and **the list of everyone in the tree**,
  wherever the hatched placeholder is drawn today.
- The person box stays presentational. It is handed the person and draws a portrait slot; it
  does not fetch, and it decides nothing.
- In the entry the photo's text alternative is the person's name, as today. Beside a name that
  is already written out (the canvas, search, the list) the photo is decorative and has none.

### The photo control in the entry

- For someone who may change this person's photo (an editor on anyone, anyone else on their
  own person), the portrait slot is a control. Empty, its accessible name says it adds a photo
  and for whom; pressed, it opens the device's file picker, restricted to JPEG and PNG.
- With a photo, pressing it offers two things in place: choose another, and remove. Choosing
  another opens the picker. Remove acts at once, with no confirmation, because undo exists.
- For anyone else the slot is not a control. It shows the photo, or the initial, and nothing
  else.

### "This is me" in the entry

- Every member is offered "This is me" in the entry of a person nobody has marked, as a quiet
  text control near the name, not a primary button. It is not on the canvas.
- On their own person the entry says this is them and offers "This isn't me" in its place.
- On a person someone else has marked, nothing is offered and nothing is said. The member is
  not told who it is, or that anyone has.
- That last rule needs the session to know which people are taken without knowing by whom.
  The tree response carries the ids of people other members have marked, as a bare list, so
  that the control is not offered on a person the server would refuse.
- Pressing "This is me" acts at once. A 409 puts a sentence in place saying someone else has
  just said this is them.
- For a viewer or a commenter, marking themselves turns the photo slot on their own entry into
  the photo control as soon as the server agrees, with nothing else in the entry changing.

### Marks in the access panel

- Admins see each member's person by name in the list of who has access, or nothing for a
  member who has not marked anyone.
- Beside a person there is a control to clear the mark. It acts at once, like changing a
  role does there today.
- The picker is asked for JPEG and PNG only. On iPhones this is also what makes the system
  hand over a JPEG in place of its own HEIC format. That is the understood behaviour and has
  not been checked on a device; check it.

### Checks before the crop opens

- The chosen file's declared type and its first bytes are checked in the browser, and the
  picture is opened to read its size. A wrong type, a signature that does not match, a picture
  that will not open and a picture under 64 pixels on its shorter side are each refused with
  their own sentence, in place, without opening the crop.
- These checks exist to say something useful quickly. They are not the safety check. The
  server makes every one of them again and trusts none of them.
- This is a small pure module: given a file's type, its first bytes and its dimensions, it
  answers "may be cropped" or one reason. The sentences live with it, alongside the sentences
  for the server's refusal codes, so there is one place that words a refusal.

### The crop

- A dialog over the editor on a wide screen; a full-height sheet on a phone. It is modal:
  focus stays inside it, the canvas behind does not take presses, and focus returns to the
  photo control when it closes.
- The picture sits under a fixed square frame drawn with the rounded corners a portrait has.
  It starts centred and scaled so the frame is just covered.
- Moving: drag with a pointer or a finger; arrow keys.
- Zooming: pinch, the mouse wheel, a slider, and plus and minus. The slider is a native range
  input so that it is reachable and announced without extra work.
- The picture can never be moved or zoomed so that the frame shows a gap.
- Zoom runs from "frame just covered" up to five times that, or until the cropped area would
  be under 64 source pixels across, whichever comes first.
- The picture is shown the right way up, using the orientation the file carries. There is no
  rotate control.
- "Use photo" is the dialog's one primary button. "Cancel" is a text link. Escape cancels.
- While saving, "use photo" takes the Locked treatment and says it is saving. On success the
  crop closes. On failure it stays open, shows the reason in place, and can be pressed again.
- The crop closes with nothing saved if the person it is for leaves the tree.
- The keyboard shortcut that removes the selected person is off for as long as the crop is
  open, wherever the focus is.
- The gestures come from `react-easy-crop`, the one new client dependency, wrapped in a
  component of this app's own. The wrapper owns the frame, the buttons, the sentences and the
  styling, so the library can be replaced without touching anything outside the wrapper.
- Visual language follows the design system: an inked outline, uneven corners on the dialog,
  dashed gold for the frame while the photo is still provisional, the Locked treatment for a
  button that cannot be pressed, a wavy underlined word for cancel.

### What the browser sends

- The cropped area is drawn to a canvas and encoded as a JPEG. A transparent PNG is drawn
  over white first.
- The output is square, at most 640 pixels a side, and never larger than the cropped area was
  in the source. A crop of 300 source pixels is sent at 300.
- 640 is twice the stored size, so the server always scales down from more than it keeps.
- Because the picture has been redrawn, the camera's metadata is already gone before the
  upload. The server strips it regardless and does not rely on this.
- The original file never leaves the device.

### Documents to bring up to date as part of this work

- The product description: photos move out of its open decisions, editing a person now
  includes their photo, and every role can mark itself and set its own photo.
- The design system: the Person Box and Person Entry entries describe a photo in the portrait
  slot and the "This is me" control, and the crop gets an entry of its own.
- The project notes on recovering deleted data: a recovered person's photo address still
  resolves, because photos outlive the people who carried them; a mark is not in the event log
  and does not come back.

## Testing Decisions

### What a good test is here

- It asserts what a person can see and what the tree was asked to do: which controls are on
  screen for which role, what a refusal says, what picture the session was handed, what a
  person's photo is afterwards.
- For intake it asserts what came out for what went in: a refusal's code, or the stored
  picture's type, size and absence of metadata. It does not assert which library call made it.
- It does not assert how the crop keeps its position, which hook holds the loader's cache, or
  a class name that carries no meaning for the user.
- It survives the crop library being swapped and the bytes moving to object storage.

### Seam 1: photo intake (node:test, new)

A table of byte fixtures in, a normalized JPEG or a named refusal out. No server, no
database, no network. This is where the safety rules are pinned, so it is the test that must
not be thinned.

- Accepted: a plain JPEG; a plain PNG; a PNG with transparency, which comes out flattened on
  white; a picture that is not square, which comes out square; a picture larger than the
  stored size, which comes out at it; a picture smaller, which comes out at its own size; a
  JPEG that asks to be rotated, which comes out upright.
- Every accepted picture comes out as a JPEG, in sRGB, with no metadata. One fixture carries
  a camera position going in and must carry none coming out.
- Every accepted picture comes out at 64 KB or less. One fixture is the worst case, a large
  picture of pure noise, and must come out under the cap. This pins "compression is enforced".
- Refused as not a JPEG or PNG: a GIF, a WebP, an SVG, an HTML page, a PDF, an empty body, and
  plain text, each sent declared as a JPEG.
- Refused as a mismatch: a PNG declared as a JPEG, and the reverse.
- A JPEG with a script appended after its end, and a PNG with markup in a text chunk, are
  accepted, and what comes out contains none of the appended bytes. This is the polyglot case,
  and it is the reason for always re-encoding.
- Refused as unreadable: a JPEG cut off halfway; a file with a valid signature followed by
  noise.
- Refused on size: one byte over the cap; a small file whose header declares more pixels than
  the cap, which must be refused without being decoded; a picture under 64 pixels.
- Fixtures are built in the test from a few bytes or generated with the image library, not
  checked in as large binary files.
- Prior art: the TreeEvent projection tests and the WAL drain tests, which run a module
  against in-memory fakes with no stack.

The photo store's in-memory adapter is exercised here too, through the smallest function that
joins intake to the store: an accepted picture can be read back byte for byte, a refused one
stores nothing, and removing a tree's photos removes them all and no other tree's.

### Seam 2: the offline editor harness (Playwright, existing)

The real editor over a stubbed session that writes every command to a readout. Everything
about the control, the checks, the crop and the display is tested here. No server is involved.

- Covered, on a wide screen:
  - an editor has the photo control and a viewer does not;
  - a text file renamed as a picture, and a GIF, are each refused with their sentence, with
    nothing recorded and no crop opened;
  - a JPEG opens the crop, with the frame covered and focus inside the dialog;
  - dragging, the slider and the keyboard each change what will be cropped;
  - the frame can never be uncovered;
  - cancel and Escape each close the crop and record nothing;
  - Delete and Backspace remove nobody while the crop is open;
  - "use photo" records exactly one set-photo command, carrying a square JPEG of the expected
    size and no larger than 640;
  - cropping a different part of a picture whose halves are different colours sends a
    different picture, which is how a spec shows the crop is honoured;
  - a save the stub is told to fail leaves the crop open with its reason;
  - a person who has a photo shows it in the entry and on their box, and one who has none
    shows the initial;
  - a photo field that is not an address, such as a full URL, shows the initial and causes no
    request to that URL;
  - pressing an existing photo offers change and remove, and remove records the removal;
  - a viewer is offered "This is me" on an unmarked person, and pressing it records one mark;
  - a viewer who is marked has the photo control on their own entry and on nobody else's, and
    no other field of their own entry becomes editable;
  - a person someone else has marked offers no "This is me".
- Covered on a phone, in the project that runs the touch specs: the control in the sheet, the
  crop as a full sheet, pinch to zoom, "use photo".
- Harness changes: record the three new adapter operations; under the existing "apply" flag
  also apply them, so a spec can watch a photo appear and go; a flag that seeds one person
  with a photo address; a flag that makes saving fail; a flag that seeds the member's person,
  and one that seeds a person as marked by someone else.
- Photo reads are answered by the spec itself, by fulfilling the request for a photo address
  with a few bytes of JPEG. Prior art for answering API calls in a spec: the sign-in, rename
  and dashboard deletion specs.
- Pictures are handed to the file input as bytes built in the spec. Nothing is read from the
  user's disk.
- Prior art: the read-only spec (what a viewer is not offered), the parents and descendants
  specs (a control pressed, the readout asserted), the phone search and phone pan specs (the
  sheet, and gestures driven by touch).

### Seam 3: the Tree session over its in-memory transport (node:test, existing)

- Covered: setting a photo uploads once and then writes the address; replacing one; removing
  one; undo after each, including undo of a first photo leaving none; a failed upload writing
  nothing, reporting through the error channel and answering that it failed; a failed write
  after a good upload leaving the person as they were; a viewer refused before anything is
  uploaded; a person removed while the upload was in flight getting no write; a person
  restored by undo keeping their photo; removal going out at once and not after the typing
  delay.
- Also covered: a marked viewer setting, replacing and undoing their own photo, each write
  carrying the photo field alone; a marked viewer refused before uploading for anyone else; a
  mark moved, cleared, and refused as taken; the member's person cleared when that person is
  removed, by them or by a collaborator.
- The in-memory transport grows the upload and mark operations and a way to make each fail.
- Prior art: the session's existing tests for an immediate person update, its undo, a failed
  save, and a viewer being refused.

### The pure client check (node:test)

The module that decides whether a chosen file may be cropped is tested as a table: each
reason, each accepted case, and a sentence for every refusal code the server can send. This
sits with the session tests as plain TypeScript run the same way, and is not a new seam.

### The two permission answers (node:test)

Both are pure and tested as tables, beside the existing tests of the module each lives in,
not as a new seam:

- the client's "may change this person's photo", for every role, own person or not, marked or
  not;
- the server's person-write policy, for every role, own person or not, and patches that touch
  the photo alone, the photo and something else, something else alone, and nothing.

### Seam 4: the photo routes against real instances (integration script, new)

A script in the style of the existing access and tree-deletion integration scripts. It starts
its own API instances on ports none of the other scripts use (4015 and 4016), makes its own
accounts and trees, and cleans up exactly those, before it asserts, so a failing run still
tidies up. It never opens an existing tree. It gets its own npm script beside the others.

It pins what only the real routes can show:

- the role is checked before the body is read: an oversized upload from a viewer with no
  person gets a 403, not a 413;
- a non-member reading a photo gets a 404, and a member of one tree reading another tree's
  photo by its id gets a 404;
- a photo is served as a JPEG with no sniffing, the locked-down content security policy, and
  exactly `private, max-age=31536000, immutable`, with no Vary on Authorization, whatever was
  uploaded; a refused read is `no-store`;
- the per-person upload limit holds across both instances: uploads split between 4015 and
  4016 are refused at the 31st, not at 31 per instance;
- the bytes column's storage is EXTERNAL, read from the database catalogue, so a regenerated
  migration cannot quietly drop it;
- a person write accepts an empty photo and an address in the same tree, and refuses a full
  URL and another tree's address;
- a marked viewer can upload and attach a photo to their own person, and is refused a photo
  on anyone else and any other field on themselves;
- marking a person someone else has marked gets a 409; marking another person moves the mark;
- removing a marked person clears the mark, and removing the member frees the person;
- deleting the tree deletes its photos and their bytes.

The owner added this seam on 2026-11-11. On 2026-10-10 the routes were left untested; the
integration-script pattern has appeared since.

### Not tested here

- The upload and read routes in a browser against the running stack. Seam 4 covers them from
  the server side; the harness covers the browser.
- If a browser spec is ever pointed at the real server for this, it must create its own tree
  and delete it, and must never open an existing one. The project notes say why.

### Running them

- Unit tests and the test type-check on both sides; Playwright per spec and per project.
- The sibling spec for the relative chips records that about a dozen Playwright specs were
  already failing on 2026-09-29, with some lint errors. Take a baseline before starting, and
  judge a suspected regression by reverting the change, not by assuming.
- Confirm the server image still builds and can decode one JPEG. The image is Alpine, and the
  image library ships a prebuilt binary per platform.

## Out of Scope

- Rotating, filtering, adjusting or retouching a picture, and finding faces automatically.
- More than one photo per person, a gallery, captions, or photos of couples and events.
- A larger view of a photo when it is pressed.
- HEIC, WebP, GIF, AVIF and SVG as uploads.
- A photo on the account itself. The circles showing who is present keep their colours and
  initials, even for a member whose person has a photo.
- An admin marking a person on someone else's behalf, for a relative who will not do it
  themselves. Admins can only clear a mark.
- Showing members who marked whom, such as an account's name on a person's box.
- Letting a marked viewer or commenter edit anything about their person but the photo.
- Object storage, a content delivery network, signed links and public links. See the notes.
- Deleting photos that nothing points at before their tree is deleted.
- Scanning pictures for what they show, and any moderation of content.
- Exporting or downloading a tree's photos.
- Using photos anywhere outside the editor, such as the dashboard.
- Checking the upload and read routes from a browser against the running stack.
- New roles. (Two new permissions are in scope; see Permissions.)

## Further Notes

### Storage strategies considered

The owner asked for the options to be set out. Stored photos are about 20 KB, so 10,000 of
them is about 0.2 GB. At that size the price per gigabyte hardly matters and the choice turns
on what has to be run and what can go wrong. Prices below are from memory and approximate;
check them before choosing a host.

| Strategy | New things to run | Several instances | Storage cost | Main risk |
| --- | --- | --- | --- | --- |
| Postgres table | None | Yes | Roughly $0.10 to $0.35 per GB a month on managed hosts | Database and its backups grow |
| S3-compatible bucket | A bucket, credentials, a client library, a local stand-in | Yes | Roughly $0.006 to $0.023 per GB a month; Cloudflare R2 charges nothing to read | Deleting a tree no longer deletes its photos by itself |
| Disk volume on the server | A mounted volume and its own backups | No | The volume | Lost on redeploy without a volume; a volume pins the app to one machine |
| Managed image service | An account with a third party | Yes | Priced per image or per transformation | Family faces held by a third party; private delivery is often a paid feature |
| Inside the tree document | None | Yes | None | Every photo travels in every sync and every load |
| On the person row (base64 text or bytes) | None | Yes | As Postgres | Every photo travels in every sync and every event-log row |
| Postgres large objects | None | Yes | As Postgres | Nothing deletes them with their tree; they need their own cleanup |

- **Postgres** was chosen by the owner on 2026-10-10 and confirmed again on 2026-11-11, when
  the options were laid out a second time. Nothing new is deployed, it behaves the
  same on a laptop and on a host, it works with several instances, deleting a tree deletes its
  photos by cascade, and photos share the tree's backup. The live document's state is already
  stored as bytes in Postgres, so the pattern is not new here. It is the most expensive per
  gigabyte and it does not matter: 100,000 photos is about 2 GB.
- **An S3-compatible bucket** is the cheapest at scale and the natural second adapter. Moving
  to it needs: the adapter; credentials and a bucket per environment; a stand-in for local
  work and tests; and the store's "remove everything for a tree" doing real work, with keys
  prefixed by tree so it can. Reads would still pass through the API's membership check, by
  streaming or by redirecting to a link that expires in seconds. Consider it once photo bytes
  are a noticeable share of the database, or past roughly 100,000 photos.
- **A disk volume** was rejected because the server was built to run as several instances,
  and a volume belongs to one.
- **A managed image service** was rejected because it would hold a family's faces outside the
  app, against the product's first principle, and because one fixed small size needs none of
  what such a service is for.
- **Inside the tree document** was rejected because 300 people with photos would add about
  6 MB to every first sync, to the stored document, and to each event that touched a photo.
- **On the person row** is the same mistake by another route. The person's fields are what the
  event log records and the live document carries, so the bytes would travel exactly as they
  would inside the document. It is why the photo field holds an address and the bytes live in
  a table of their own.
- **Postgres large objects** were rejected. They exist for values far larger than 20 KB, are
  read and written through their own interface, and are not removed by a cascade, so deleting
  a tree would leave its photos behind unless a cleanup job found them.
- A 20 KB value in an ordinary bytes column is moved out of the row by Postgres automatically
  (its "TOAST" storage), which is the right place for it. A JPEG is already compressed, so
  Postgres's own compression gains nothing on it. It is tempting to think a bytes column
  "handles compression". For photos it does not. Postgres would spend CPU on every write
  trying, and then store the value uncompressed. That is why the column is set to EXTERNAL
  (out of the row, no attempt) and why the size guarantee lives in intake.

### What the cache does and does not do

- Postgres is read for a photo at most once per browser, per photo. After that, the
  immutable header means the browser does not ask again, for a year or until its cache is
  cleared. Replacing a photo makes a new address, so nothing stale is ever served.
- A member removed from a tree keeps whatever photos their browser already cached. The app
  will not show them, because it will not open that tree for them, but the bytes stay in the
  browser profile until they age out. This is the cost of caching privately and for good, and
  it is accepted. A shared family computer has the same exposure for any page it has shown.
- On a cache miss the cost is one indexed query that returns about 20 KB. Opening a new tree
  of several hundred people costs several hundred such queries, spread out by the loader's
  limit on concurrent fetches, and only once per browser.

### Why photos are not public links

Sign-in is a bearer header, so an image tag cannot present it. The cheap way round is a link
nobody can guess that anybody may open. It was not taken, because the product says no feature
may expose the people in a tree to anyone not invited, and a link that leaks is a face that
leaks. The price is a loader in the client and no public cache in front of photos. At 20 KB a
photo, cached privately and for good by each browser, that price is small.

### Why the server re-encodes everything

A file can be a valid picture and something else at once. Checking the type, or even decoding
the picture, does not remove what else is in it. Encoding a new picture from the decoded
pixels does: nothing of the uploaded file is kept but what it looked like. This is also what
removes the camera's position and makes every stored photo the same small size. The image
decoder is then the one piece that handles hostile bytes, which is why intake narrows what
reaches it (two formats, a byte cap, a pixel cap, a time limit), and why the image library
should be kept up to date.

### Why upload is not a form

A multipart form brings a parser, a filename and a field name from the client. Each has been
the way in for an upload bug somewhere. Raw bytes with a content type have none of them.

### Why a photo's field keeps its name

The field exists in Postgres, in every stored live document and in every event already
written. Keeping it means no migration and no repair of old documents. What changes is what it
may hold.

### Things that follow from the decisions

- **Two people saving a photo for the same person at once.** Both uploads succeed, both
  addresses are written, and the later write is the one everyone ends up with. The other photo
  stays stored and unreferenced.
- **Undo across collaborators.** Undo restores the address this person replaced, even if a
  collaborator has changed the photo since. That is how undo already behaves for a name.
- **Photos outlive people.** Removing a person does not delete their photo, on purpose.
  Deleting the tree does.
- **A role lowered mid-crop.** The session refuses before uploading if it already knows; the
  server refuses otherwise. Either way the crop stays open and says so. A mark cleared by an
  admin mid-crop is the same case for a viewer.
- **A viewer's upload that is never attached.** A viewer with a person can upload a picture
  and not attach it, as an editor can. It costs a stored photo nobody points at, bounded by the
  same rate limit and per-tree ceiling. Attaching is where "only your own" is enforced.
- **A mark on the wrong person.** Any member can mark any unmarked person, so a relative can
  mark the wrong box, or one that is not them, and put a photo on it. Their write is still
  only a photo, an editor can change it back, and an admin can clear the mark. Nothing heavier
  (approval of marks, proof of identity) is proposed for a family tree.
- **The bare list of taken people** tells a member that someone has marked a person, not who.
  It is read when the tree opens and can go stale; the 409 is what keeps marks unique.
- **The iPhone app.** Its spec puts adding photos off until this ships. Nothing here needs
  changing for it: the upload is raw bytes with a content type, the photo is read through the
  same authenticated request, and the mark is two fields on responses it already reads.
- **The owner.** The owner role, added after this spec was first written, is above editor, so
  everything said of editors and admins holds for the owner.
- **Old bundles.** A browser tab loaded before this ships keeps working. It sends an empty
  photo on create, which is still accepted. It does not know what an address is, so in the
  entry of a person who has since been given a photo it shows a broken image until the tab is
  reloaded. It never showed photos on the canvas, so nothing changes there.
- **The canvas mounts every person.** A tree of several hundred people with photos asks for
  several hundred photos on first open. They are small, limited in how many run at once, and
  cached for good afterwards. If this ever shows, drawing only the people in view is the fix.

### Not checked

- That an iPhone hands over a JPEG when the picker asks for JPEG and PNG only (story 3). This
  needs a device.
- In a browser, the 409 sentence, "someone else has just said this is them". The offline harness
  cannot make a 409 on a person it still offers. Its wording is unit-tested in `photoCheck.test.ts`.
- In a browser, the crop closing when its person is removed. It closes because the entry
  unmounts, which no browser test watches.
- The prices in the table.
- The preflight lifetimes browsers other than Chromium honour, for a deployment that keeps the
  API on another origin.
- (Checked 2026-11-18: sharp 0.34.5 can restrict its loaders, with `block` and `unblock`. Its
  worst-case 320 pixel encode is about 55 KB with mozjpeg at quality 80.)

### There is no issue tracker

This file is the issue, and `ready-for-agent` in its front matter is the triage label.
