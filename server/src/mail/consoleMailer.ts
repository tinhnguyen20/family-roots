import type { Mailer } from './mailer.js'

/**
 * Prints each message to the server log instead of sending it, links included,
 * so a developer can follow them and the auth integration script can read them
 * from the instance's output. The block format is a contract with that script
 * (docs/specs/email-password-sign-in/README.md). Only the text body is printed.
 *
 * It prints tokens, so it must never run in production; selectMailer refuses to
 * pick it there.
 */
export function createConsoleMailer(write: (line: string) => void = (line) => console.log(line)): Mailer {
  return {
    async send(msg) {
      write(
        [
          '[mail] ----- message -----',
          `to: ${msg.to}`,
          `subject: ${msg.subject}`,
          '',
          msg.text,
          '[mail] ----- end -----',
        ].join('\n'),
      )
    },
  }
}
