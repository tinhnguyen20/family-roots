/**
 * The console mailer prints each message between two marker lines (the format
 * is fixed in docs/specs/email-password-sign-in/README.md):
 *
 *   [mail] ----- message -----
 *   to: <address>
 *   subject: <subject>
 *
 *   <text body>
 *   [mail] ----- end -----
 *
 * Pure, so it is unit-tested beside the other server tests.
 */

export interface MailMessage {
  to: string
  subject: string
  text: string
}

const BLOCK = /^\[mail\] ----- message -----\nto: (.*)\nsubject: (.*)\n\n([\s\S]*?)\n\[mail\] ----- end -----$/gm

/** Every complete message in a server's output, oldest first. */
export function parseConsoleMail(output: string): MailMessage[] {
  return [...output.matchAll(BLOCK)].map(([, to, subject, text]) => ({ to, subject, text }))
}

/** A server's output with every message taken out, to check that nothing secret was printed anywhere else. */
export function outsideMail(output: string): string {
  return output.replace(BLOCK, '')
}
