---
title: Email and password sign-in
labels: [ready-for-agent]
created: 2026-11-07
---

## Problem Statement

There is one way into the app today: a phone number and a code sent by text through Twilio.
Every sign-in costs me a text. Some relatives will not give an app their phone number. Some
live abroad, where the code arrives late or never. Some sit at a laptop with the phone in
another room. Each of them is a relative who does not join, and a family tree is only as good
as the relatives in it.

I want a second way in: an email address and a password.

I will deploy this myself and it holds my family's data, so it has to be done properly.
Passwords stored the right way, guessing slowed down, a reset that cannot be turned against
someone, no leaks in logs.

An email address nobody can reach is worth nothing, so an account must confirm it. I also do
not want to keep trees forever for people who signed up and never came back to confirm. If an
account has not confirmed within 30 days, the trees it started are deleted.

Finally, I do not know yet which method I will keep. I might drop Twilio and go email-only, or
go the other way and drop email. The two have to be interchangeable. They give the same
session and the same trees. Either can be switched off without a code change. Anyone with an
account can add the other method, so switching one off locks nobody out, including me. Every
account that exists today, mine among them, signs in by phone.

## Solution

- **A second sign-in method.** Next to "text me a code", the sign-in screen offers an email
  address and a password: create an account, or sign in to one. A relative who arrives by
  invite link can use either method and still lands straight in the tree.
- **One kind of account, one kind of session.** Whichever method proved who you are, the
  result is the same account, the same session, the same trees and the same roles. Nothing
  past the sign-in screen knows or cares how you got in.
- **Confirm your email.** Creating an account sends a confirmation link. Until it is pressed,
  the account can sign in and build trees but cannot create invite links. The dashboard says
  so and gives the date the 30 days run out.
- **The 30-day rule.** An account that has not confirmed by its date is deleted, along with
  every tree it started. One reminder email goes out a week before. Adding a phone number
  confirms the account just as well, because that number has been proved by text.
- **Forgotten passwords.** "Forgot password?" emails a single-use link that sets a new one.
- **Add the other method.** From the dashboard, a phone account can add an email and password,
  and an email account can add a phone number.
- **The owner chooses the methods.** One setting on the server says which methods are on:
  phone, email, or both. The sign-in screen shows only what is on. Today's behaviour
  (phone only) is the default, so deploying this changes nothing until the setting is changed.

## User Stories

### Signing up with email

1. As a relative who does not want to give out my phone number, I want to create an account
   with my email address and a password, so that I can join my family's tree.
2. As a relative abroad, I want a way in that does not depend on a text arriving, so that a
   slow or missing SMS does not keep me out.
3. As someone signing up, I want to be signed in as soon as my account is created, so that I
   can start a tree straight away instead of going to my inbox first.
4. As someone signing up from an invite link, I want to land in the tree I was invited to
   once my account exists, so that signing up by email is no slower than by phone.
5. As someone signing up, I want to be told plainly if my email address is already in use and
   offered "sign in" or "forgot password?", so that I am not stuck at a dead end.
6. As someone signing up, I want to be told while I type if my password is too short, so that
   I do not learn it after pressing the button.
7. As someone signing up, I want a password that is common or has leaked to be refused with a
   reason, so that I do not protect my family's tree with "password123456".
8. As someone signing up, I want no rules about symbols, digits or capitals, so that I can use
   a long passphrase I can remember.
9. As someone on a phone, I want the email field to bring up the email keyboard and both
   fields large enough not to zoom the page, so that typing them is comfortable.
10. As someone who uses a password manager, I want the form marked up so my manager offers to
    generate and save the password, and to fill it next time.
11. As someone typing a password on a phone, I want a control that shows what I typed, so that
    I can catch a typo before I submit.
12. As someone who signed up, I want a display name generated for me, just as phone accounts
    get one, so that collaborators never see my email address in the tree.

### Confirming my email

13. As someone who just signed up, I want a confirmation email with one link in it, so that
    confirming is one press.
14. As someone confirming, I want the link to work on whatever device I open the email on,
    even one where I am not signed in, so that I do not have to move between devices.
15. As someone confirming, I want a page that tells me my email is confirmed and takes me to my
    trees (or to sign in, if I am not signed in on this device), so that I know it worked.
16. As someone who has not confirmed, I want a note on my dashboard saying I need to confirm
    and by what date, so that I do not discover the rule after my trees are gone.
17. As someone who has not confirmed, I want a "send it again" control on that note, so that a
    lost or expired email is not the end of it.
18. As someone who typed my address wrong, I want to correct it while I am still unconfirmed,
    so that the confirmation goes somewhere I can read it.
19. As someone who corrected my address, I want the old link to stop working, so that a
    message sent to the wrong address cannot confirm my account.
20. As someone pressing an old or used link, I want to be told it has expired and how to get a
    new one, so that I am not shown a bare error.
21. As someone who confirmed, I want the dashboard note to disappear and invite links to work
    at once, without signing out and in.

### The 30-day rule

22. As the owner, I want trees started by an account that never confirmed to be deleted 30
    days after it signed up, so that I do not store trees for unreachable people forever.
23. As the owner, I want that account itself deleted with its trees, so that the email address
    is free again for whoever really owns it.
24. As someone who has not confirmed, I want one reminder email a week before my date, with a
    fresh link, so that I get a second chance before anything is lost.
25. As someone who has not confirmed, I want my date to stay the one I was first shown, so
    that changing my address or asking for a new link neither extends nor shortens it.
26. As someone who has not confirmed, I want adding a phone number to count as confirming, so
    that I can keep my trees whichever method I prefer.
27. As an unconfirmed account, I want to be refused invite links until I confirm, so that no
    relative ever puts work into a tree that is due to be deleted.
28. As someone who confirms on my last day, I want my trees to be safe the moment I confirm,
    even if the deletion was about to run, so that a race cannot take them.
29. As a relative who joined someone else's tree, I want that tree left alone when my own
    unconfirmed account is deleted, so that the rule only takes trees the account started.
30. As the owner, I want every account that exists today, and every phone account, to be
    impossible for the deletion to select, so that my family's real trees can never be
    caught by it.
31. As the owner, I want the deletion to log what it removed (account ids, tree ids and how
    many people), so that I can see after the fact what it did.
32. As the owner, I want a dry-run setting that logs what the deletion would remove without
    removing it, so that I can watch it in production before trusting it.
33. As the owner, I want a setting that turns the deletion off entirely, so that I can stop it
    at once if something looks wrong.
34. As the owner, I want changing the 30-day setting to affect only accounts created after the
    change, so that nobody's promised date moves under them.

### Signing in

35. As someone with an email account, I want to sign in with my email and password from any
    device, so that I do not need my phone.
36. As someone who has not confirmed yet, I want to be able to sign in during my 30 days, so
    that signing out on day three does not lock me out.
37. As someone who mistyped, I want "incorrect email or password" without being told which, so
    that the sign-in form does not reveal who has an account.
38. As someone whose email address is typed with a capital or a trailing space, I want it to
    match my account anyway, so that "Me@Example.com " signs me in.
39. As the owner, I want repeated wrong passwords on one account to pause password sign-in for
    that account for a while, so that nobody can guess at it.
40. As someone whose account is paused, I want to be told to wait or reset my password, so that
    I know what to do.
41. As the owner, I want a cap on sign-in, sign-up and reset attempts from one address, so that
    one machine cannot hammer the server.
42. As someone signed in by email, I want my session to last and refresh exactly as a phone
    session does, so that I am not signed out more often.
43. As someone signed in by email, I want live editing, presence and every role to work the
    same as for a phone account, so that the method I chose costs me nothing.

### Forgotten passwords

44. As someone who forgot my password, I want to ask for a reset link by email, so that I can
    get back in.
45. As someone asking for a reset, I want the same reply whether or not the address has an
    account, so that the form cannot be used to find out who is on the app.
46. As someone resetting, I want the link to work once and for about an hour, so that an old
    email in my inbox is not a way into my account.
47. As someone resetting, I want to be signed in once the new password is set, so that I land
    on my trees.
48. As someone resetting, I want every other session on my account signed out, so that whoever
    knew my old password is shut out.
49. As someone whose email was not yet confirmed, I want a completed reset to confirm it, since
    it proves I can read that inbox.
50. As the real owner of an email address someone else signed up with, I want a password reset
    to hand me that account and sign the other person out everywhere, so that my address
    cannot be held against me.
51. As someone with a phone-only account, I want "forgot password?" to send nothing, so that
    nobody can attach a password to my account through it.

### Keeping my account secure

52. As someone signed in by email, I want to change my password by giving my current one, so
    that someone at my unlocked laptop cannot change it.
53. As someone who changed my password, I want my other sessions signed out and this one kept,
    so that I stay signed in where I am.
54. As someone whose password changed, by a change or a reset, I want an email saying so, so
    that I hear about it if it was not me.
55. As the owner, I want passwords stored only as slow, salted hashes, so that a stolen
    database does not give up anyone's password.
56. As the owner, I want confirmation and reset links stored only as hashes, so that a database
    read does not hand out working links.
57. As the owner, I want passwords and links never to appear in logs or error responses, so
    that a log file is not a credential dump.
58. As the owner, I want the access token to stop carrying the phone number, so that a token
    read in the browser does not expose it.

### Using both methods

59. As someone with a phone account, I want to add an email and password to it from the
    dashboard, so that I can still get in if texts stop.
60. As someone with an email account, I want to add a phone number to it, proved by a code
    sent by text, so that I can still get in if email sign-in is switched off.
61. As someone with both, I want either method to open the same account, so that I see the
    same trees whichever I use.
62. As someone adding an email or phone that another account already uses, I want to be told
    it is taken, so that two accounts never share one.
63. As someone with both, I want my dashboard to show my phone number and my email address and
    whether the email is confirmed, so that I know what I can sign in with.
64. As a collaborator, I want never to see another member's email address, so that adding
    email sign-in shares nothing new with the people in my tree.

### Choosing the methods (the owner)

65. As the owner, I want one server setting that says which methods are on, phone, email or
    both, so that I can change my mind without a code change.
66. As the owner, I want phone only to be the default, so that deploying this changes nothing
    until I decide.
67. As the owner, I want the server to start without Twilio credentials when phone is off, so
    that an email-only deployment needs no Twilio account.
68. As the owner, I want the server to refuse to start when email is on in production without
    mail settings, so that a deployment cannot quietly fail to send confirmations.
69. As the owner, I want the server to log at startup how many accounts can sign in only by a
    method that is off, so that I see who I am locking out before they do.
70. As someone on the sign-in screen, I want to see only the methods that are on, with no trace
    of the other, so that I am never offered something that will not work.
71. As the owner, I want a method that is off to refuse its requests outright, so that turning
    it off in the screen is not the only thing keeping it shut.

### Developing and testing

72. As a developer, I want confirmation and reset emails printed to the server console when no
    mail server is configured, so that I can follow the links locally.
73. As a developer, I want the dev-login buttons to keep working whatever methods are on, so
    that local testing is not slowed down.
74. As a developer, I want every auth flow covered by a script that starts its own server and
    makes its own accounts, so that testing never touches the family trees on this machine.
75. As the owner, I want the deletion's selection rules pinned by fast tests that need no
    database, so that a change cannot widen what it deletes without a test failing.

## Implementation Decisions

### Vocabulary

- **Sign-in method**: a way of proving who you are. There are two: **phone** (a code sent by
  text through Twilio) and **email** (an email address with a password). An email address and a
  password always come together and are one method.
- **Account**: what used to be called a user. One account, one or both methods.
- **Confirmed / unconfirmed**: an account is confirmed when it holds a proved method: a phone
  number (Twilio proved it) or a confirmed email address. An unconfirmed account is one with
  only an email address that has not been confirmed.
- **Confirm-by date**: the date an unconfirmed account and the trees it started are deleted.
  Set once, at sign-up. Cleared for good when the account becomes confirmed.
- **The purge**: the background job that deletes unconfirmed accounts past their date.
- **Confirmation link** and **reset link**: the two kinds of single-use link sent by email.
- Interface words: "confirm your email", "forgot password?", "create account", "sign in",
  "log out". The interface never says "verify", "user" or "credential".

### Sign-in methods are interchangeable

- Every route that proves an identity ends in the same session helper. That helper fills in a
  missing display name (as phone sign-in already does), creates the refresh token, sets the
  refresh cookie and answers with the same `{ accessToken, user }` shape. Phone sign-in,
  email sign-up, email sign-in, password reset and dev-login all go through it. The client has
  one code path for "now signed in".
- Nothing past the auth router branches on how a session was made. Trees, roles, invites,
  WebSocket rooms and presence see an account id and nothing else.
- The access token carries `{ sub }` only. The phone claim is dropped. Tokens already issued
  with a phone claim stay valid until they expire, because nothing reads that claim.
- The `user` on the wire gains three fields and loosens one. It carries the id, the display
  name, `phone` (now nullable), `email` (nullable), `emailConfirmed`, and `confirmBy` (an ISO
  date, or null). `confirmBy` being non-null is the one test, on the server and in the
  client, for "unconfirmed". The client does not combine the other fields to work it out.
- The tree members list keeps `phone`, now nullable, and does not gain `email`. Sending every
  member's phone to every other member is an existing leak. It is out of scope here, and must
  not be repeated for email.

### Switching methods on and off

- One server setting, a comma-separated list of methods, defaulting to `phone`. The server
  refuses to start on an empty or unknown list.
- The Twilio settings become required only when phone is on. Mail settings are required only
  when email is on, and only in production (see Email delivery).
- A method that is off answers 404 on every route that belongs to it, the same way dev-login
  answers in production. The sign-in screen hiding it is not what keeps it shut.
- `GET /api/auth/methods` (no auth) answers `{ phone: boolean, email: boolean }`. The client
  reads it before drawing the sign-in screen and the dashboard's "add a method" controls.
- At startup, for each method that is off, the server logs how many accounts can sign in only
  by that method. Before switching phone off, this is the count of people who would be locked
  out.
- Dev-login does not depend on this setting and still answers 404 in production.

### Schema

- **Account (the existing user model)**:
  - phone becomes nullable. It stays unique, and Postgres lets many rows hold null.
  - email: nullable, unique, always stored trimmed and lower-cased.
  - password hash: nullable. Set if and only if email is set.
  - email confirmed at: nullable.
  - confirm-by date: nullable, indexed for the purge.
  - reminder sent at: nullable. Records the one reminder so it is sent once.
  - failed password attempts (a count) and password paused until: support the per-account
    pause.
  - A check constraint in the migration requires at least one of phone and email. An account
    with no method cannot exist.
- **An email link record** per link sent: the account, its purpose (confirm email or reset
  password), the address it was sent to, the token hash (unique), when it expires, when it was
  used, and when it was created. Deleted with its account by cascade.
  - Recording the address means a confirmation link proves only that address. After a
    correction, a link sent to the old address confirms nothing.
  - Issuing a new link of a purpose marks every earlier unused link of that purpose for that
    account as used.
- Every account that exists today has a phone number and no confirm-by date. No backfill is
  needed, and the purge cannot select any of them.

### Passwords

- Hashed with Argon2id, at least at OWASP's current minimum (19 MiB of memory, 2 iterations,
  1 lane). The stored value is the self-describing encoded string, so the parameters can be
  raised later. A successful sign-in whose stored hash uses weaker parameters than the current
  ones is re-hashed on the spot. The native module must build in the server's Alpine image;
  the `argon2` package ships prebuilt binaries for musl.
- Rules, checked on the server at sign-up, reset, change and when adding email:
  - At least 12 characters and at most 128, counted after Unicode NFKC normalization (which
    is also what gets hashed).
  - Not on a bundled list of the 10,000 most common passwords (case-insensitive), and not
    the account's own email address.
  - No composition rules and no expiry, following NIST SP 800-63B.
- The length rules are repeated in the client so the form can say so before a round trip. As
  with the display-name rules, there is no module shared between client and server, so the
  rules are written twice on purpose: change one, change the other. The common-password list
  is server-only and is not shipped to the browser.
- Sign-in with an email that has no account still verifies the password against a fixed dummy
  hash. A miss on the address then takes as long as a wrong password.

### Email confirmation

- Sign-up creates the account unconfirmed, sets its confirm-by date to now plus the grace
  setting (default 30 days), signs it in, and sends a confirmation link. The email states the
  confirm-by date.
- The confirm-by date is a whole day. The grace setting picks the UTC day it lands on, and the
  deadline stored is the moment that day has ended everywhere (12:00 UTC the next day, its end
  in UTC−12). The emails and the dashboard all name that day, so "confirm by December 8" is
  true wherever it is read. Decided in the review on 2026-11-09: a deadline partway through a
  day let the purge act before the end of the day the account was told.
- A confirmation link lasts 7 days. Asking for a new one, correcting the address, and the
  reminder each issue a fresh link and void the earlier ones.
- Asking for a new link is limited to one per minute per account.
- Correcting the address is allowed only while the account is unconfirmed. It does not move
  the confirm-by date.
- Pressing a link opens a page in the web app, which posts the token to the server. The server
  never confirms on a GET, so a mail scanner that opens links cannot use one up.
- Confirming needs no session and creates none. A forwarded or leaked confirmation link must
  never sign anyone in. If the device is signed in, the app refreshes its `user`. If not, the
  page offers "sign in".
- Confirming sets email confirmed at and clears the confirm-by date in one write. It takes the
  same row lock as the purge, so the two cannot interleave (see The purge).
- Attaching a proved phone number to an unconfirmed account also clears its confirm-by date.
  The email itself stays unconfirmed. The account is now confirmed.
- A phone account that adds an email never gets a confirm-by date. Its email starts
  unconfirmed, it is sent a confirmation link, and the dashboard shows the address as
  unconfirmed, but nothing is at risk.

### The purge

- A background job like the WAL drain. It runs on an interval (default 1 hour) and takes the
  same kind of Redis lease so that one instance runs it at a time. It may fail open, because
  the per-account lock below makes a double run harmless.
- It selects accounts whose confirm-by date has passed, that have no phone, and whose email is
  unconfirmed. All three conditions are required. A non-null confirm-by date alone is not
  enough, so a bug that leaves one behind on a confirmed account deletes nothing.
- For each selected account, in one transaction: lock the account row, re-check all three
  conditions, delete every tree the account owns, then delete the account. Memberships,
  refresh tokens and email links go with it by cascade. After commit, close each deleted tree's
  live room the same way the tree-delete route does, across instances too.
- Only trees the account owns are deleted. Its memberships in other trees go, but those trees
  and anything it wrote into them stay.
- A tree delete cannot be recovered from the event log, which cascades with the tree. The
  purge is permanent, and only a database backup brings a purged tree back.
- In the same cycle it sends the reminder to every unconfirmed account within 7 days of its
  date that has not had one. The reminder carries a fresh confirmation link and the number of
  trees at stake. Reminder sent at is recorded only after the send is handed off.
- It logs one line per deleted account: account id, tree ids, and the number of people in
  each tree. No email addresses or names are logged.
- Settings:
  - Purge mode, `on` (default), `dry-run` or `off`. `dry-run` selects and logs exactly what it
    would delete, deletes nothing, and sends no reminders.
  - Purge interval.
  - Grace days, default 30. Read at sign-up only, which is why changing it moves no existing
    date.
- The core is written against a store port (select candidates, lock and re-check, delete trees
  and account, list reminder candidates, mark reminded) and an injected clock, mirroring the
  WAL drain and its store adapter. The Prisma adapter is the only code that touches the tables.

### Password reset

- "Forgot password?" takes an email address and always answers the same 200, whether or not
  the address has an account and whether or not that account has a password. A reset link is
  sent only to an account that has this email address.
- Sending is limited to one per minute per address. The limit is checked before the lookup,
  so it reveals nothing.
- A reset link lasts 1 hour and works once. Pressing it opens a page in the web app that asks
  for the new password and posts it with the token. As with confirmation, nothing happens on a
  GET.
- A completed reset sets the new hash, confirms the email if it was unconfirmed (and so clears
  any confirm-by date), clears the per-account pause, revokes every refresh token on the
  account, and then signs in through the session helper. It sends a "your password was
  changed" email.

### Changing a password

- Signed in, with the current password and a new one. A wrong current password counts towards
  the per-account pause.
- On success it revokes every refresh token on the account except the one this request
  presents, and sends a "your password was changed" email.
- Access tokens already issued, and WebSocket connections already open, are not cut off. They
  last until their token expires, at most 1 hour. Log out and reset work the same way today.
  Checking a revocation list on every request is out of scope.

### Adding the other method

- **Email to a phone account**: signed in, an account without an email adds an email address
  and a password together. It is refused if another account has that address. A confirmation
  link is sent. Password sign-in works for that account straight away.
- **Phone to an email account**: signed in, the code is requested through the existing "send a
  code" route and then submitted with the number to a new authenticated route. The route checks
  it with Twilio and attaches the number. It is refused if another account has that number.
  Attaching it clears any confirm-by date.
- Telling a signed-in person that an address or number is taken does reveal that an account
  holds it. Sign-up reveals this already (below). Merging two accounts is out of scope.
- No route removes a method.

### Sign-up reveals that an address is in use

- Signing up with an address that already has an account is refused with "an account with
  this email already exists", plus "sign in" and "forgot password?".
- The alternative, answering "check your email" whatever happens, would stop sign-up from
  signing in straight away, and that is what lets an unconfirmed account build a tree at all.
  Sign-in and forgot-password stay silent about which addresses exist. Rate limits stop bulk
  probing of sign-up.
- If someone signed up with an address that is not theirs, the real owner resets the password,
  which confirms the address and signs the impostor out everywhere.

### Invites

- Creating an invite link is refused with 403 "confirm your email to invite people" when the
  caller's account is unconfirmed. The rule is on the caller rather than the tree: it keeps the
  purge from ever taking another person's work, and it stops a throwaway account handing out
  links.
- Joining by invite link needs no confirmation. An unconfirmed account can join someone else's
  tree. If it is purged, it loses that membership and nothing else.
- In the web app, the new-tree screen and every share or invite control show the confirm
  prompt (with "send it again") in place of the link while `confirmBy` is set.

### Throttling

- Per-address limits, in the style of the existing OTP limiters: sign-up 10 an hour, sign-in 20
  per 15 minutes, forgot-password 5 per 15 minutes, link submissions (confirm and reset) 20 per
  15 minutes. These are kept in memory per instance, as the OTP limits are.
- The per-account pause is stored in Postgres, so it holds across instances. After 10
  consecutive wrong passwords, password sign-in for that account answers 429 for 15 minutes.
  A correct password, a reset, or the 15 minutes passing clears it. Phone sign-in is not
  affected.

### Email delivery

- A mailer port with one operation, sending a message with a recipient, a subject, a text body
  and an HTML body. Two adapters:
  - **SMTP**, through a provider-agnostic SMTP library, configured by an SMTP URL and a from
    address. Any transactional provider that speaks SMTP will do.
  - **Console**: prints each message, links included, to the server log. Used outside
    production when no SMTP URL is set, and by the integration script.
- The server refuses to start in production with email on and the console adapter selected.
- Sending happens after the response is written. How long a request takes therefore never
  depends on whether a message went out. A failed send is logged and the request still
  succeeds; the person can ask again.
- Four messages: confirm your email (also used after correcting an address and after adding
  email to a phone account), the reminder, reset your password, and your password was
  changed. Each is plain and short, in the product's voice, with one link where it has one.
- Links are built from the existing client-origin setting. The token goes in the URL fragment,
  not the query string, so it is never sent to a server, never written to an access log, and
  never sent on in a Referer. The app reads the fragment and then removes it from the address
  bar and history.

### API contract

All under `/api/auth`. Every route that creates a session answers `{ accessToken, user }` and
sets the refresh cookie. The email routes answer 404 when email is off. The phone routes,
including the new one, answer 404 when phone is off.

| Route | Auth | Does |
| --- | --- | --- |
| `GET /methods` | none | Which methods are on |
| `POST /email/signup` `{ email, password }` | none | Creates an unconfirmed account, signs in, sends a confirmation link. 409 if the address is taken |
| `POST /email/login` `{ email, password }` | none | Signs in. 401 with one generic message for any miss; 429 when paused |
| `POST /email/confirm` `{ token }` | none | Confirms. 400 with one message for invalid, expired or used. No session |
| `POST /password/forgot` `{ email }` | none | Always 200. Sends a reset link to an account with this address |
| `POST /password/reset` `{ token, password }` | none | Sets the password, confirms, revokes sessions, signs in |
| `POST /me/email` `{ email, password }` | bearer | Adds email to an account without one. 409 if taken |
| `PATCH /me/email` `{ email }` | bearer | Corrects the address while unconfirmed |
| `POST /me/email/resend` | bearer | A new confirmation link. 429 within a minute of the last |
| `POST /me/password` `{ currentPassword, newPassword }` | bearer | Changes the password, revokes other sessions |
| `POST /me/phone` `{ phone, code }` | bearer | Attaches a phone proved by a code from the existing `/otp/start`. 409 if taken |

A validation error for a password field names the rule that failed. It never echoes the value.

### The web app

- **Sign-in screen**: draws the methods `GET /methods` reports. With both on, phone comes first
  and email is one press away. With one on, only that one appears.
- **Email form**: a single form that switches between "sign in" and "create account". It has
  `autocomplete` set for email, current password and new password; the email keyboard on
  phones; at least 16px type; a show-password control; "forgot password?". After success it
  continues exactly as phone sign-in does: dashboard, new tree, or the invited tree.
- **Unconfirmed note** on the dashboard while `confirmBy` is set. It gives the date, says that
  trees cannot be shared until then and will be deleted with the account on that date, and
  offers "send it again" and "wrong address? change it".
- **Account area on the dashboard**, where the phone number is shown today: shows the phone,
  the email, and whether the email is confirmed. Offers "add email and password" or "add phone
  number" when that method is on and the account lacks it, and "change password" when the
  account has an email.
- **Three link pages**: confirm, forgot password, and reset password.
- **New-tree screen and share controls**: the confirm prompt in place of the invite link while
  `confirmBy` is set.

### What never appears in logs or responses

- Passwords, password hashes, tokens, and links containing tokens, except in the console
  mailer's output, which cannot run in production.
- Email addresses in purge or startup logs. Those logs use account ids and counts.

## Testing Decisions

### What a good test is here

- It asserts what a person or the server can observe: the status and body a request gets,
  whether a session was created, which emails went out and what link they carry, which
  accounts and trees exist afterwards, and whether a live socket was closed.
- It does not assert which hashing call was made, how a limiter counts, or what the rows look
  like inside, except where a row is the observable result (a purged account is gone).
- It survives swapping the SMTP library, the hashing library or the rate-limit store.
- It never touches an account, tree, person or edge it did not create, in line with CLAUDE.md.
  The database behind the local stack is real.

### Seam 1: the auth HTTP API (integration script, new)

A script in the style of the tree-delete integration test. It starts its own server instances
(spawned with the Node binary, never `npx`), with the console mailer and with purge mode `off`.
It reads the emailed links from those instances' own output. It creates every account it uses,
with addresses on a reserved test domain, and deletes them at the end, before its
assertions are reported.

Covered:

- Sign-up creates a session, the account comes back unconfirmed with a confirm-by date, and a
  confirmation email goes out containing that date.
- The confirmation link confirms once; a second use, an expired link, and a link from before
  a correction or a resend are all refused. Confirming creates no session.
- Sign-in succeeds with the right password, before and after confirming. A wrong password and
  an unknown address get an identical 401 body.
- Ten wrong passwords pause the account; the eleventh, right or wrong, gets 429; a reset
  clears it.
- Forgot-password answers identically for a known address, an unknown address and a
  phone-only account, and sends mail only for the first.
- A reset link works once, signs in, confirms an unconfirmed address, revokes the account's
  other refresh tokens (an old refresh cookie now gets 401), and sends the password-changed
  email.
- Changing the password keeps the presenting session and revokes the others.
- Invite creation is refused for an unconfirmed account and allowed once it confirms. Joining
  by link works unconfirmed.
- Adding email to a phone account works and is refused for a taken address. The phone account
  is one the script creates itself, with a made-up number that is not in the fixture file, and
  signs a token for, as the tree-delete script does. It does not use a dev-login test user,
  whose account persists between runs. Attaching a phone is refused for a taken number. The
  Twilio check is not exercised here.
- The access token carries no phone claim.
- An instance started with email only boots without Twilio settings and answers 404 on the
  phone routes. An instance started with phone only answers 404 on the email routes.
  `GET /methods` reports each correctly.
- Password and token values never appear in the instances' output outside the console
  mailer's message blocks.

The purge's Prisma adapter is exercised here too, safely. The script backdates the confirm-by
dates of only its own accounts to a moment far in the past (the year 2000). It then runs the
purge with its clock injected as just after that moment, so a cycle can select nothing it did
not create. It asserts that:

- the unconfirmed account and its tree are gone, and a socket connected to that tree was closed;
- an account given the same backdated date but a confirmed email is untouched;
- an account given the same date but a phone is untouched;
- a tree the purged account had joined but did not own is untouched.

It is added to the Integration job in CI with a step-level timeout, next to the tree-delete
script.

### Seam 2: the purge core (node:test, new)

The purge core against an in-memory store and a fake lease, with an injected clock. No
database. Prior art: the WAL drain tests and their in-memory WAL and fake-lease fakes. This is
where the selection rules are pinned, so it is the test that must not be thinned.

- Purged: unconfirmed, no phone, past its date, together with every tree it owns.
- Spared, each in its own case: a date not yet reached; a confirmed email; a phone; a null
  confirm-by date with every other field set as for a purge; trees it is only a member of.
- Confirming between selection and lock spares the account. The re-check under the lock wins.
- No lease, no work. A fail-open lease still purges.
- Dry-run deletes nothing, sends nothing, and reports exactly what `on` would have deleted.
- The reminder goes once, to accounts within 7 days, not to those further out, and never to
  confirmed accounts. A second cycle does not repeat it.
- Changing the grace setting moves no existing account's date.

### Client unit tests (node test runner beside the code)

- The email rules (trim, lower-case, shape) and the password length rules, beside the client
  copy of the rules, as the display-name tests do for display names.
- How the confirm-by date is worded on the dashboard note.
- Reading a token from the URL fragment and removing it from the address bar.

### Browser test (Playwright, existing auth spec, chromium project)

One test, with stubbed `/api/auth` routes and no server: sign up by email, land on the
dashboard with the unconfirmed note and its date, find no invite link on the new-tree screen,
open a confirmation link page, and see the note gone. It goes in the existing auth spec, which
already stubs these routes. There is no new spec in the `stack` project. The browser suite stays
small, as CLAUDE.md asks.

## Out of Scope

- Sign-in with Google, Apple or any other provider; magic links; passkeys; two-factor codes.
- Changing a confirmed email address, removing a sign-in method, and deleting your own
  account.
- Merging two accounts that turn out to be one person.
- Checking passwords against a breach service over the network. The bundled common-password
  list stands in for it.
- Cutting off access tokens and open sockets the moment a password changes. They last until
  they expire, at most an hour, as after log out today.
- CAPTCHA or other bot checks on sign-up, beyond the rate limits.
- An admin screen for accounts.
- Removing phone numbers from the tree members list (an existing leak, noted above).
- The iPhone app's sign-in (see Further Notes).
- Mail deliverability setup (SPF, DKIM, DMARC, the provider account). These are deployment
  tasks; see Further Notes.

## Further Notes

- **PRODUCT.md says the opposite today.** It lists "Sign-in is a phone number and a texted
  code. No passwords, no email accounts. This is not changing." as fixed. This spec reverses
  that. The line, and step 1 of the operating context, must be updated in the same change.
- **The iPhone app spec** (`docs/specs/iphone-app.md`) says sign-in is unchanged. Whichever
  lands second has to reconcile them. Because the session shape is unchanged, the app needs
  only the new screens, not a new session model.
- **Before switching phone off**, read the startup log's count of phone-only accounts, and
  give those people time to add an email. Your own account is one of them today.
- **Before switching email off**, the same applies in reverse. Unconfirmed accounts cannot
  confirm while email is off, but they can still add a phone. The purge keeps running and
  removes any that do not.
- **Deploying with email on** needs a transactional mail provider reachable over SMTP; SPF,
  DKIM and DMARC records for the sending domain, or the confirmation emails land in spam; the
  client-origin setting pointing at the public web address, because links are built from it;
  and `NODE_ENV=production`, which is what makes the refresh cookie secure-only and disables
  dev-login and the console mailer.
- **Watching the purge first**: deploy with purge mode `dry-run`, read a few days of its log,
  then switch it `on`.
- **12 characters** is the minimum chosen here. NIST SP 800-63B-4 and OWASP ASVS recommend 15
  for a password that is the only factor. Raising it is a one-line change on each side, and it
  would apply only to new passwords.
- The per-address rate limits are per instance, like the OTP ones. On several instances, a
  single address gets that many attempts per instance. The per-account pause is in Postgres,
  so it is what actually bounds guessing.
