---
title: "Mailer port, adapters and the four messages"
spec: docs/specs/email-password-sign-in.md
status: done
blocked_by: []
---

## What to build

`server/src/mail/`: everything about sending email, with no routes and no knowledge of accounts.

- **Port**: `Mailer { send(msg: { to, subject, text, html }): Promise<void> }`.
- **SMTP adapter**: `nodemailer`, configured by `SMTP_URL` and `MAIL_FROM`. Provider-agnostic.
- **Console adapter**: prints each message in exactly the README's block format, links included. Used outside production when `SMTP_URL` is unset.
- **Selection**: a pure `selectMailer({ isProduction, emailOn, smtpUrl, from })` that returns the adapter to use, or throws so the server refuses to start when production + email on + no SMTP. Ticket 06 calls it from startup. Here, just export it and test it. Read `SMTP_URL`/`MAIL_FROM` as optional settings in `env.ts` with doc comments and `.env.example` entries.
- **`sendAfterResponse(res, mailer, msg, { accountId })`**: hands the send off after the response is written (e.g. on `res` `finish`). A failure is logged as `[mail] send failed for account <id>: <reason>`, never the address. The request has already succeeded.
- **The four messages**, as pure builders returning `{ subject, text, html }` (plain, short, lowercase product voice, one link where there is one, HTML escaped):
  1. `confirmEmailMessage({ link, confirmBy | null })`. It states the confirm-by date when there is one. It's also used after a correction and after adding email to a phone account, where `confirmBy` is null and no date is mentioned.
  2. `reminderMessage({ link, confirmBy, treeCount })`.
  3. `resetPasswordMessage({ link })`. Says the link lasts about an hour and works once.
  4. `passwordChangedMessage()`. Says to reset the password if this was not you.
- **Links**: `confirmLink(origin, token)` → `${origin}/#confirm=<token>`, `resetLink(origin, token)` → `${origin}/#reset=<token>`.

## Stories covered
13, 24 and 54 (the message content), 57 (no addresses in failure logs), 68 (the rule, as a pure function), 72. Spec section "Email delivery".

## Pointers
- notes/server.md (env style, logging tags). Dates: use one plain format such as "december 8, 2026". Keep it one function so the reminder and the confirmation agree.

## Done when
- node:test unit tests in `server/tests/` cover the selection rules, that each link carries its token in the fragment and never a `?` query, that the confirmation message contains its date, and the console adapter's exact block format.
- Server `npm test` and `npm run build` pass.
