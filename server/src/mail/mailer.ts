import type { ServerResponse } from 'node:http'
import { createConsoleMailer } from './consoleMailer.js'
import type { MailContent } from './messages.js'
import { createSmtpMailer } from './smtpMailer.js'

export type MailMessage = MailContent & { to: string }

/**
 * The port every email goes through. It knows nothing about accounts; callers
 * build the content with ./messages.ts and pass the address.
 */
export interface Mailer {
  send(msg: MailMessage): Promise<void>
  /** Connects and signs in without sending anything. Only an adapter with a server to reach has one. */
  verify?(): Promise<void>
}

export type MailerKind = 'smtp' | 'console' | 'off'

/** The adapter selectMailer picked, and which one it is, for the startup log. */
export type SelectedMailer = Mailer & { kind: MailerKind }

/**
 * Which adapter this instance sends with, from its settings. Pure apart from
 * building the adapter, which opens no connection. Throws, so the server
 * refuses to start, on settings that cannot send what email sign-in needs.
 *
 * - SMTP_URL set: SMTP, anywhere. It needs MAIL_FROM.
 * - Otherwise, outside production: the console.
 * - Otherwise, in production with email on: refuse.
 * - Otherwise, in production with email off: nothing is sent. The console
 *   prints tokens, so it never runs in production, and a phone-only
 *   deployment (today's) must start without mail settings. Leftover sends,
 *   such as a reminder to an account from before email was switched off, fail
 *   and are logged without an address like any failed send.
 */
export function selectMailer(opts: {
  isProduction: boolean
  emailOn: boolean
  smtpUrl?: string
  from?: string
}): SelectedMailer {
  if (opts.smtpUrl) {
    if (!opts.from) throw new Error('SMTP_URL is set, so MAIL_FROM must be set too')
    return { kind: 'smtp', ...createSmtpMailer({ smtpUrl: opts.smtpUrl, from: opts.from }) }
  }
  if (!opts.isProduction) return { kind: 'console', ...createConsoleMailer() }
  if (opts.emailOn) {
    // A deployment that cannot send confirmations must not quietly come up.
    throw new Error('Email sign-in is on in production, so SMTP_URL and MAIL_FROM must be set')
  }
  return {
    kind: 'off',
    async send() {
      throw new Error('no SMTP_URL is set')
    },
  }
}

// Anything shaped like an address. Providers quote the recipient back in their
// refusals ("550 <ada@example.com>: no such user"), so the reason is scrubbed
// rather than trusted.
const ADDRESS = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g

/**
 * Logs a failed send by account id and reason, never by address. For a send
 * made outside a request (the purge's reminder) as well as for the ones below.
 */
export function logSendFailure(accountId: string, err: unknown): void {
  console.error(`[mail] send failed for account ${accountId}: ${describeMailError(err)}`)
}

/** Why a mail operation failed, with anything shaped like an address taken out. */
export function describeMailError(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).replace(ADDRESS, '<address>')
}

/**
 * Checks, once at startup, that the mailer can reach its server and sign in, so
 * bad credentials show in the log at deploy rather than as an email nobody got.
 * A failure is logged and nothing more: an SMTP blip during a deploy must not
 * take sign-in down, and the purge deletes nobody it could not remind.
 * Alert on both `[mail] SMTP check failed` and `[mail] send failed`.
 */
export async function checkMailer(
  mailer: Mailer,
  log: { log(line: string): void; error(line: string): void },
): Promise<void> {
  if (!mailer.verify) return
  try {
    await mailer.verify()
    log.log('[mail] SMTP connection checked')
  } catch (err) {
    log.error(`[mail] SMTP check failed: ${describeMailError(err)}`)
  }
}

/**
 * Hands a send off until the response has been written, so how long a request
 * takes never depends on whether an email went out. Call it before or after
 * `res.json(...)`. The request has already succeeded, so a failed send is only
 * logged; the person can ask again.
 */
export function sendAfterResponse(
  res: ServerResponse,
  mailer: Mailer,
  msg: MailMessage,
  opts: { accountId: string },
): void {
  let handedOff = false
  const send = () => {
    if (handedOff) return
    handedOff = true
    mailer.send(msg).catch((err: unknown) => logSendFailure(opts.accountId, err))
  }
  if (res.writableFinished || res.destroyed) return send()
  res.once('finish', send)
  // A client that hangs up early never sees 'finish', but its request still
  // happened (the account exists), so the email still goes.
  res.once('close', send)
}
