import nodemailer from 'nodemailer'
import type { Mailer } from './mailer.js'

/**
 * Sends through any provider that speaks SMTP, configured by one URL such as
 * `smtps://user:password@smtp.example.com:465`. Building it opens no
 * connection; the first send does.
 */
export function createSmtpMailer(opts: { smtpUrl: string; from: string }): Mailer {
  const transport = nodemailer.createTransport(opts.smtpUrl)
  return {
    async send(msg) {
      await transport.sendMail({ from: opts.from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html })
    },
    async verify() {
      await transport.verify()
    },
  }
}
