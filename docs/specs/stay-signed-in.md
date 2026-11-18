---
title: Stay signed in for 72 hours
labels: [ready-for-agent]
created: 2026-11-07
---

## Problem Statement

Every time I reload the page I am back on the landing card. "Log in to a tree" asks for my
phone number and a new code. Each code is a text I pay for. People reload all the time: a phone
browser throws a tab away in the background, a laptop wakes up, a relative taps refresh because
something looked stuck. Every one of those looks like being signed out and costs a text like
one.

The session is not actually lost. A reload restores it quietly in the background. The trouble is
that the app always opens on the landing card, and nothing takes someone who is signed in past
it. So pressing "Log in to a tree" sends them through the code form again, and they really do
sign in a second time.

At the same time, a session today never really ends. Each renewal hands out a fresh 30 days, so
a device that opens the app once a month stays signed in for good. That includes a borrowed
laptop, a shared family computer, or a phone that has been lost. I want a fixed limit. 72 hours
after you sign in, this device forgets you and you sign in again.

A smaller fault feeds the first one. Two tabs can renew at the same moment, for example when a
browser reopens its tabs or the dev server reloads every window. The tab that loses the race
clears the sign-in for the whole browser, and the next reload really is signed out.

## Solution

- **A reload keeps you signed in.** Opening or reloading the app while signed in lands on "Your
  family trees". Someone who is signed in never sees the landing card or the code form. While
  the app checks, it shows a quiet empty screen, not a landing card that flashes and disappears.
- **72 hours from sign-in, then sign in again.** A session lasts 72 hours from the moment the
  code was accepted. Using the app does not extend it. When the time is up:
  - the browser drops the sign-in by itself;
  - the server refuses it;
  - an open tab goes back to the landing card with a short note saying the session ended and
    why.

  Signing in again starts a fresh 72 hours.
- **Tabs don't sign each other out.** Tabs that renew at the same moment all stay signed in.
- **Invite links work as before.** A signed-in person opening an invite link still goes straight
  into that tree.

## User Stories

### Coming back after a reload

1. As someone signed in, I want a page reload to leave me signed in, so that I do not spend a
   text code, or the minute it takes, on something as ordinary as refreshing.
2. As someone signed in, I want a reload to land on my list of trees, so that the tree I was in
   is one tap away.
3. As someone who closed the browser and opened the app again the next day, I want to land on
   my list of trees, so that closing a window is not the same as signing out.
4. As someone on a phone whose browser threw the tab away in the background, I want it to come
   back signed in, so that switching to my messages and back does not cost me a code.
5. As someone opening the app, I want a quiet screen while it checks whether I am signed in, so
   that I never tap "Log in to a tree" in the half-second a landing card would have shown.
6. As someone signed in, I want never to be shown the phone-number form, so that I am never
   left wondering whether I have been signed out.
7. As someone who is not signed in, I want the landing card exactly as today, so that nothing
   changes for a first visit.
8. As someone signed in who opens an invite link, I want to go straight into that tree rather
   than to my list, so that joining still takes one tap.
9. As someone not signed in who opens an invite link, I want signing in to carry me into that
   tree afterwards, as it does today.
10. As someone who reloads while the server is down, I want the landing card rather than a
    blank screen that never ends, so that I can see the app is there and try again.
11. As someone who reloaded during an outage, I want the first reload after the server is back
    to find me signed in, so that an outage does not cost me my session.

### Seventy-two hours

12. As the owner, I want every session to end 72 hours after it began, so that a lost, shared
    or borrowed device does not stay signed in to my family's tree for weeks.
13. As someone signing in, I want my session's end fixed at that moment, so that I can tell
    when I will next be asked for a code: signed in Monday at 9am, asked again Thursday at 9am.
14. As the owner, I want using the app not to push the end back, so that a tab left open on a
    shared computer still ends on time.
15. As the owner, I want the browser itself to forget the sign-in when the 72 hours are up, so
    that the session is gone from the device even if it never talks to the server again.
16. As the owner, I want the server to refuse a session past its end whatever the browser
    sends, so that a copied cookie or a wrong device clock cannot stretch it.
17. As someone with the app open when my 72 hours end, I want to be taken to the landing card
    at that moment, not on my next click, so that I am not left on a screen that will fail.
18. As someone whose laptop slept through the end of my session, I want the app to notice as
    soon as I look at the tab again, so that I do not start editing on a session that is over.
19. As someone whose session ended, I want a short note saying it ended 72 hours after I signed
    in and that signing in again carries on, so that it does not look like something broke.
20. As someone who signs out myself, I want no such note, so that the note only ever means the
    clock ran out.
21. As someone in a tree when my session ends, I want the live connection closed at the same
    moment, so that I stop sending and receiving changes on a session that is over.
22. As someone who was editing when my session ended, I want every change that had already
    appeared in the tree to be kept, so that only what I was still typing is lost.
23. As someone signing in again after my session ended, I want a fresh 72 hours, so that I am
    not signed out again an hour later.
24. As someone signed in on my laptop and my phone, I want each device to have its own 72
    hours, so that signing in on one neither shortens nor extends the other.
25. As someone with several tabs open in one browser, I want them to share one session and end
    together, so that one tab is never signed in while the next is not.
26. As someone who signs out, I want this browser's session ended on the server and forgotten
    by the browser at once, as today.

### Tabs

27. As someone with several tabs open, I want them all to stay signed in when they renew at the
    same moment, so that a browser reopening my tabs, or the dev server reloading them all,
    does not sign me out.
28. As someone with two tabs open, I want a tab whose renewal was overtaken by the other never
    to clear the sign-in the other just renewed, so that one confused tab cannot sign out the
    whole browser.

### When this ships

29. As the owner, I want sessions that are already open when this ships to end within 72 hours
    of it, so that the limit applies to every device, not only to ones that sign in afterwards.
30. As someone already signed in when this ships, I want my session to run on to its new end,
    so that not everyone is signed out at the moment of the deploy.

### Developer

31. As a developer, I want dev login to make the same 72-hour session a code does, so that what
    I test is what relatives get.
32. As a developer, I want the existing browser specs to pass unchanged. They sign in through
    dev login from an empty browser, so nothing about them should change.
33. As a developer, I want every response that starts or renews a session to say when the
    session ends, so that the app does not have to decode a token to know.
34. As a developer, I want one place on the server that starts a session, so that phone sign-in,
    dev login and, when it lands, email sign-in all get the same 72 hours.
35. As a developer building the iPhone app, I want its native session to follow the same
    72-hour rule, so that the web and the app never disagree about whether someone is signed
    in.
36. As a developer, I want the session's end tested against a running server without waiting 72
    hours, so that a regression shows up in CI.

## Implementation Decisions

### Today

- A session has two halves:
  - an access token, valid for one hour and held only in the app's memory;
  - a refresh token, carried in an httpOnly cookie scoped to the auth routes. The server keeps
    only its hash.
- On load, the auth provider renews the session from the cookie. That works: the dev database
  shows rotations succeeding every day.
- The UI state, though, always starts on the landing route, and the app shell only ever moves
  people *back* to it, when they become signed out. That is the whole reload bug.
- Renewal rotates the refresh token and gives the successor a fresh 30 days.
- Refusing a renewal always clears the cookie, and that includes a renewal that presents a token
  which another tab rotated a moment earlier.

### The session lifetime

- One constant, 72 hours, replaces the 30-day refresh lifetime in the server's config, next to
  the access-token lifetime.
- It is not an environment knob. The token lifetimes beside it are constants, and nothing here
  needs tuning per deploy.

### Renewal carries the end forward

- Starting a session (code check, dev login) sets the refresh token's expiry to now + 72 hours.
  That expiry *is* the session's end.
- Renewal still rotates the token: it revokes the presented token and creates a successor. The
  successor inherits the presented token's expiry instead of getting a new one, which makes the
  limit absolute. A chain of rotations shares one end, the one set at sign-in.
- Every token in a chain also shares a `sessionId`, set at sign-in. It is what lets a whole
  session be revoked at once (logout, a reused token) and pruned once it has ended.
- The presented token is claimed with a conditional update (`revokedAt IS NULL`), so of two
  renewals sent with one cookie exactly one rotates it.
- The cookie's `expires` is set from the same value at sign-in and at every renewal. This is how
  the browser forgets the sign-in by itself at the end, even if it never asks the server again.
- An access token never outlives its session. Its lifetime is the shorter of one hour and the
  time left in the session. One consequence is that the live socket closes at the session end
  with no new code: the room already closes a socket when the access token that opened it
  expires, and a reconnect has to fetch a new ticket, which re-checks the session.

### What goes over the wire

- Every response that starts or renews a session (code check, dev login, refresh) keeps its
  `{ accessToken, user }` shape and adds `expiresAt`, the session's end as an ISO timestamp.
- The change is additive. The email-sign-in spec's routes and the iPhone spec's native-session
  routes return the same field.
- Nothing about the session moves into localStorage or any other script-readable storage. The
  httpOnly cookie stays the only credential that survives a reload, and `expiresAt` is learned
  again from the renewal on every load.

### One way to start a session

- Every route that proves who someone is ends in one session helper on the server. The helper:
  - fills in a missing display name;
  - creates the refresh token with its 72-hour end;
  - sets the cookie;
  - answers `{ accessToken, user, expiresAt }`.
- Code check and dev login use it now, and refresh uses its renewal half.
- The email-password-sign-in spec describes the same helper. Whichever spec lands second reuses
  the helper the first one built.

### Refusing a renewal

- A missing, unknown or expired refresh token gets a 401 and the cookie is cleared, as today.
- A refresh token that exists but has been revoked is judged by its session and by how long ago
  it was revoked:
  - **Nothing in its session is live** (signed out, a password change elsewhere, already revoked
    for reuse): a 401, and the cookie is cleared.
  - **Revoked within the last 30 seconds, session still live:** a race. A 401, and the cookie is
    left alone. In a browser that usually means another tab rotated it moments ago and the cookie
    jar already holds the successor, so clearing the cookie would sign that tab out too.
  - **Revoked longer ago than that, session still live:** reuse. Someone is replaying an old
    token, so every token in the session is revoked, the cookie is cleared and the answer is a 401.
    The server logs the session and account ids, never a phone number or an address.
- The 30 seconds is a constant beside the session lifetime, not an environment knob.
- Logout revokes every token in the session and clears the cookie in its own response, so a
  browser that signed out is not left holding anything.

### Pruning

- The purge cycle deletes the refresh tokens of every session with nothing live in it: each of
  its tokens is expired or revoked. It runs in every `PURGE_MODE`, `off` included, since the
  mode is about deleting accounts and no request can use a pruned token.
- Revoked tokens of a session that goes on are kept until it ends, at most 72 hours, because
  they are what reuse detection looks up. With the Web Lock that is about one row per hour.
- "Live" is judged as of the cycle's clock, not the database's, so a cycle run with an old clock
  reaches only sessions that had already ended by then.

### Sessions already open

- A data-only migration caps each unrevoked refresh token's expiry at its creation time + 72
  hours. A token rotated recently runs on for most of the 72 hours. One last renewed more than
  72 hours ago is refused on its next use, and its cookie is cleared then.
- Browsers keep their old 30-day cookie dates until the next renewal resets them, but the server
  refuses those cookies once the capped end has passed.

### The app on load

- While the auth status is still loading, the app shows a quiet empty screen: the page
  background, nothing to press. It no longer shows the landing card.
- When the status settles on signed in and the app is on the landing card, it goes to the list
  of trees. A pending invite link takes precedence and keeps its current path: join, then open
  the tree. The two must not race. Only one of them acts on the status change.
- The sign-in screen never stays up for someone signed in. If the status turns to signed in
  while it is showing, the app carries on as it would after a sign-in.
- If the renewal on load cannot reach the server (a network error, not a 401), the app resolves
  to signed out for this page load and shows the landing card. The cookie is untouched, because
  the server never saw the request. Today the provider stays in loading forever in this case.
  That was invisible while the landing card showed regardless, but the empty loading screen
  would expose it.

### The session end in the app

- The auth module keeps the `expiresAt` from the last response that started or renewed the
  session.
- At that moment it signs out on its own: it clears the access token, cancels the proactive
  renewal and reports signed out. The existing signed-out path then resets the app to the
  landing card, which also closes the editor and its socket.
- Timers do not run while a laptop sleeps, so the same check runs whenever the tab becomes
  visible again.
- The timer's delay is clamped. A delay past `setTimeout`'s 32-bit ceiling fires immediately; the
  browser auth spec already carries a note about this for the renewal timer. Seventy-two hours
  is under the ceiling, but a bad value must not sign anyone out on the spot. A missing or
  unreadable `expiresAt` schedules nothing, and the server's refusals still end the session.
- The proactive renewal (five minutes before the access token expires) is never scheduled past
  the session end.
- The auth context exposes why the last session ended, which for now is only "expired". The
  landing card shows one line when it is set, along the lines of "Your session ended 72 hours
  after you signed in. Log in to carry on." The final wording is free. The note is cleared by
  the next sign-in. Signing out yourself sets nothing.

### Tabs renewing at once

- Renewal is serialized across the tabs of one browser with a single named Web Lock around the
  refresh request. A tab that waited then sends whatever cookie the browser holds by then, which
  is the successor the first tab received, so it renews cleanly.
- Where Web Locks is unavailable, the app keeps today's per-tab de-duplication. The server
  leaving the cookie alone on a revoked token means a lost race costs at most that one tab's
  sign-in, never the browser's.

## Testing Decisions

### What a good test is here

- It asserts what a person, a client or the server can observe:
  - the screen shown;
  - the status a request gets;
  - whether a cookie was set or cleared, and its expiry;
  - the `expiresAt` in a response;
  - an access token's expiry claim.
- It does not assert which timer fired, which helper was called or how rows look inside, except
  where a row is the only way to arrange a moment (a session's end moved into the past).
- It never touches an account, tree, person, edge or session it did not create, in line with
  CLAUDE.md. The database behind the local stack is real.

### Seam 1: the browser, with the API mocked

Two tests in the browser auth spec, beside the dev-login tests, in the `chromium` project. No
server is involved. Every request is mocked, so they stay out of the `stack` project.

- **A reload lands signed in.** Renewal is mocked to succeed with a token, a user and an
  `expiresAt`, and the tree list is mocked to be empty. Opening the app shows "Your family
  trees" and never the landing card. A reload shows the same.
- **The session end signs you out.** Playwright's `page.clock` is installed before the app
  loads. The renewal mock's `expiresAt`, and the token's expiry claim, are built from the time
  the clock was installed at, a minute ahead. Fast-forwarding past `expiresAt` shows the landing
  card with the session-ended note.

The existing `beforeEach` mock, which refuses renewal so that each test starts signed out, stays
as it is. Every other spec relies on it.

### Seam 2: the auth HTTP API, as an integration script

This is the same script the email-password-sign-in spec plans as its "Seam 1". Whichever spec
lands first creates it, in the style of the access and tree-delete integration scripts. It
starts its own server instances, spawned with the Node binary and never `npx`, and it joins the
Integration job in CI with its own npm script.

- For the renewal checks, it creates its own user and its own refresh-token rows. It hashes a
  raw token it generated, exactly as the server does, and presents the raw token as the cookie.
  It moves only its own rows' expiries to arrange "already ended" and "in the last hour".
- For the sign-in check, it uses dev login with a fixture key. At the end it revokes and deletes
  only the refresh-token row whose hash matches the cookie it received. It never touches that
  fixture user's other sessions, because a developer may be signed in as them in a browser right
  now.

Covered:

- Sign-in sets a cookie expiring 72 hours out, and the response's `expiresAt` matches it.
- Renewal rotates the token, and the new cookie's expiry and `expiresAt` equal the original
  ones. A renewal does not extend the session.
- A session past its end gets a 401, and the response clears the cookie.
- Renewed within its last hour, the access token's expiry claim equals the session end, not one
  hour from now.
- Two renewals sent at once with the same cookie: exactly one succeeds. The other gets a 401
  with no `Set-Cookie` that clears the refresh cookie.
- A token presented again straight after it was rotated gets a 401 that leaves the cookie, and
  its successor still renews.
- A token presented again after the grace window gets a 401 that clears the cookie, and its
  successor is refused too.
- Logout revokes the token (a renewal with it then gets a 401) and clears the cookie.
- Pruning, run with its clock in 2000 over rows this script dated before then, deletes ended
  sessions' tokens and keeps a revoked token whose session goes on.

### Existing suites

- The browser specs keep their refused-renewal default and sign in through dev login from an
  empty browser, so they still start on the landing card.
- The `stack` specs start from fresh browser contexts with no cookie. A stack spec that reloads
  after signing in will now land on the list of trees. That is correct, but it needs care:
  - The landing card's "Log in to a tree" uses the same `.ft-choice--secondary` class as the
    dashboard's tree rows. Once sessions restore, clicking that class can open whatever tree is
    first, which is the user's own.
  - Specs click the text "Log in to a tree", never the class, as CLAUDE.md already requires.
- Unit tests cover the one branching rule, the renewal verdict (`server/src/lib/refreshVerdict.ts`),
  and when the purge cycle prunes. The rest is one line of arithmetic each, and the integration
  script covers it end to end.

## Out of Scope

- Reopening the tree that was open before a reload. That needs the open tree in the URL, and a
  reload lands on the list of trees.
- A configurable session length, "remember me", or a different length per device.
- Signing other tabs out the moment one tab signs out. They follow on their next renewal, within
  an hour, as today.
- Seeing or ending sessions on other devices.
- A warning before the 72 hours run out, or extending a session without a code.
- Checking a revocation list on every request. Access tokens already issued last until their own
  expiry, which never passes the session end.
- Detecting a replayed token presented within 30 seconds of its rotation. That window is what
  keeps tabs racing each other safe; a replay inside it is refused but revokes nothing.
- Keychain specifics for the iPhone app. The 72-hour rule applies to it, but how it stores the
  token belongs to that spec.

## Further Notes

- **The cost in texts.** A daily user now needs a code about every three days, roughly ten
  texts a month per person, where today they need one only after 30 idle days. I chose this
  knowingly. The email-and-password sign-in spec offers a way in that costs no text.
- **The iPhone spec.** Story 25 ("stay signed in when I close the app and open it days later")
  now means within 72 hours of signing in. Its native session should carry `expiresAt` forward
  through rotation exactly as the cookie session does.
- **The email-sign-in spec.** Story 42 ("my session to last and refresh exactly as a phone
  session does") still holds. The rule lives in the shared session helper.
- **Device clocks.** The app schedules its own sign-out by its own clock. A device whose clock
  is wrong will end the session a little early or a little late on screen. The server still ends
  it on time.
- **The migration.** It touches only refresh-token rows, never tree data. The worst it can do is
  make everyone sign in once more.
