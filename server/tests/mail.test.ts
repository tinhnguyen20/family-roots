/**
 * Mail tests: the links, the four messages, the console adapter's block, the
 * rule that picks an adapter, and handing a send off after the response.
 *
 * No server, no network: SMTP is never dialled, and the mailer under
 * sendAfterResponse is a fake standing in for the provider.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createConsoleMailer } from '../src/mail/consoleMailer.js'
import { confirmLink, resetLink } from '../src/mail/links.js'
import { checkMailer, selectMailer, sendAfterResponse, type Mailer } from '../src/mail/mailer.js'
import {
  confirmEmailMessage,
  passwordChangedMessage,
  reminderMessage,
  resetPasswordMessage,
} from '../src/mail/messages.js'

describe('links', () => {
  it('carries a confirmation token in the fragment, never the query string', () => {
    const link = confirmLink('https://tree.example.test', 'tok_A-1')

    assert.equal(link, 'https://tree.example.test/#confirm=tok_A-1')
    assert.ok(!link.includes('?'))
  })

  it('carries a reset token in the fragment, never the query string', () => {
    const link = resetLink('https://tree.example.test', 'tok_B-2')

    assert.equal(link, 'https://tree.example.test/#reset=tok_B-2')
    assert.ok(!link.includes('?'))
  })
})

const LINK = 'https://tree.example.test/#confirm=tok_A-1'

describe('the confirmation message', () => {
  it('states the confirm-by date and carries the link', () => {
    const msg = confirmEmailMessage({ link: LINK, confirmBy: new Date('2026-12-09T12:00:00Z') })

    assert.equal(msg.subject, 'confirm your email')
    for (const body of [msg.text, msg.html]) {
      assert.match(body, /december 8, 2026/)
      assert.ok(body.includes(LINK))
    }
  })

  it('mentions no date when there is none, as after a correction or adding email to a phone account', () => {
    const msg = confirmEmailMessage({ link: LINK, confirmBy: null })

    assert.ok(msg.text.includes(LINK))
    assert.doesNotMatch(msg.text, /\b20\d\d\b|deleted/)
  })

  it('escapes what it carries in the HTML body', () => {
    const msg = confirmEmailMessage({ link: 'https://tree.example.test/#confirm=a&b<i>', confirmBy: null })

    assert.ok(msg.html.includes('#confirm=a&amp;b&lt;i&gt;'))
    assert.ok(!msg.html.includes('<i>'))
    assert.ok(msg.text.includes('#confirm=a&b<i>'), 'the text body is not HTML')
  })
})

describe('the reminder', () => {
  const confirmBy = new Date('2026-12-09T12:00:00Z')

  it('states the same date the confirmation did, the trees at stake, and a fresh link', () => {
    const msg = reminderMessage({ link: LINK, confirmBy, treeCount: 2 })

    assert.match(msg.subject, /december 8, 2026/)
    assert.match(msg.text, /december 8, 2026/)
    assert.match(msg.text, /\b2 trees\b/)
    assert.ok(msg.text.includes(LINK))
  })

  it('counts one tree as one tree, and none as none', () => {
    const one = reminderMessage({ link: LINK, confirmBy, treeCount: 1 }).text
    const none = reminderMessage({ link: LINK, confirmBy, treeCount: 0 }).text

    assert.match(one, /the tree you started/)
    assert.doesNotMatch(one, /\b1 trees\b/)
    assert.doesNotMatch(none, /\b0 trees?\b|trees? you started/)
  })
})

describe('the reset message', () => {
  it('carries the link and says it lasts about an hour and works once', () => {
    const link = 'https://tree.example.test/#reset=tok_B-2'
    const msg = resetPasswordMessage({ link })

    assert.equal(msg.subject, 'reset your password')
    assert.ok(msg.text.includes(link))
    assert.match(msg.text, /about an hour/)
    assert.match(msg.text, /works once/)
  })
})

describe('the console mailer', () => {
  it('prints each message in the block the integration script parses, link included', async () => {
    const printed: string[] = []
    const mailer = createConsoleMailer((line) => printed.push(line))

    await mailer.send({
      to: 'ada@example.test',
      subject: 'confirm your email',
      text: `open this link:\n\n${LINK}`,
      html: '<p>not printed</p>',
    })

    assert.equal(
      printed.join('\n'),
      [
        '[mail] ----- message -----',
        'to: ada@example.test',
        'subject: confirm your email',
        '',
        'open this link:',
        '',
        LINK,
        '[mail] ----- end -----',
      ].join('\n'),
    )
  })
})

describe('choosing a mailer', () => {
  const SMTP = 'smtp://mailer:secret@127.0.0.1:2525'
  const FROM = 'family tree <hello@example.test>'

  it('prints to the console outside production when no SMTP_URL is set', () => {
    for (const emailOn of [true, false]) {
      assert.equal(selectMailer({ isProduction: false, emailOn }).kind, 'console')
    }
  })

  it('refuses to start in production with email on and no SMTP_URL', () => {
    assert.throws(() => selectMailer({ isProduction: true, emailOn: true, from: FROM }), /SMTP_URL/)
  })

  it('sends by SMTP whenever SMTP_URL and MAIL_FROM are set, in production or not', () => {
    for (const isProduction of [true, false]) {
      for (const emailOn of [true, false]) {
        assert.equal(selectMailer({ isProduction, emailOn, smtpUrl: SMTP, from: FROM }).kind, 'smtp')
      }
    }
  })

  it('refuses SMTP_URL without MAIL_FROM, which every provider needs', () => {
    for (const isProduction of [true, false]) {
      assert.throws(() => selectMailer({ isProduction, emailOn: true, smtpUrl: SMTP }), /MAIL_FROM/)
    }
  })

  it('starts in production with email off and no SMTP_URL, but never prints a message to the log', async (t) => {
    const log = t.mock.method(console, 'log', () => {})
    const mailer = selectMailer({ isProduction: true, emailOn: false })

    assert.notEqual(mailer.kind, 'console')
    await assert.rejects(mailer.send({ to: 'ada@example.test', subject: 's', text: LINK, html: '' }))
    assert.equal(log.mock.callCount(), 0)
  })
})

/** Serves one request with `handle` on a loopback port and returns the body the client got. */
async function respondWith(handle: (res: ServerResponse) => void): Promise<string> {
  const server = createServer((_req, res) => handle(res))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const { port } = server.address() as AddressInfo
    return await (await fetch(`http://127.0.0.1:${port}/`)).text()
  } finally {
    server.close()
  }
}

describe('sending after the response', () => {
  const MSG = { to: 'ada@example.test', subject: 'confirm your email', text: LINK, html: '' }
  // A send that never comes leaves these awaiting with a socket open, and npm
  // test has no timeout of its own, so each one carries a bound.
  const LOOPBACK = { timeout: 5000 }

  it('sends only once the response has been written', LOOPBACK, async () => {
    let sentWhileHandling = false
    let responseWrittenWhenSent: boolean | undefined
    let delivered!: () => void
    const sent = new Promise<void>((resolve) => (delivered = resolve))

    const body = await respondWith((res) => {
      const mailer: Mailer = {
        async send() {
          responseWrittenWhenSent = res.writableFinished
          delivered()
        },
      }
      sendAfterResponse(res, mailer, MSG, { accountId: 'acc_1' })
      sentWhileHandling = responseWrittenWhenSent !== undefined
      res.end('ok')
    })
    await sent

    assert.equal(body, 'ok')
    assert.equal(sentWhileHandling, false)
    assert.equal(responseWrittenWhenSent, true)
  })

  it('logs a failed send by account and reason, never by address, and the request still succeeds', LOOPBACK, async (t) => {
    let logged!: (line: string) => void
    const line = new Promise<string>((resolve) => (logged = resolve))
    t.mock.method(console, 'error', (l: string) => logged(l))
    // Providers quote the recipient back in their refusals.
    const refusing: Mailer = {
      async send() {
        throw new Error("Can't send mail - all recipients were rejected: 550 5.1.1 <ada@example.test>: no such user")
      },
    }

    const body = await respondWith((res) => {
      res.end('ok')
      sendAfterResponse(res, refusing, MSG, { accountId: 'acc_1' })
    })

    assert.equal(body, 'ok')
    const shown = await line
    assert.match(shown, /^\[mail\] send failed for account acc_1: .*all recipients were rejected/)
    assert.ok(!shown.includes('ada@example.test'), shown)
  })

  it('still sends when the client hangs up before the response, since the request already happened', LOOPBACK, async () => {
    let delivered!: () => void
    const sent = new Promise<void>((resolve) => (delivered = resolve))
    let arrived!: () => void
    const handling = new Promise<void>((resolve) => (arrived = resolve))
    const mailer: Mailer = { send: async () => delivered() }
    // The handler hands the send off and then never answers, as a slow route would.
    const server = createServer((_req, res) => {
      sendAfterResponse(res, mailer, MSG, { accountId: 'acc_1' })
      arrived()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const { port } = server.address() as AddressInfo
      const hangUp = new AbortController()
      const request = fetch(`http://127.0.0.1:${port}/`, { signal: hangUp.signal }).catch(() => 'hung up')
      await handling
      hangUp.abort()
      assert.equal(await request, 'hung up')
    } finally {
      // Closed before waiting on the send, so a send that never comes fails the
      // test at once rather than holding the process open.
      server.closeAllConnections()
      server.close()
    }

    await sent
  })
})

describe('the password-changed message', () => {
  it('says to reset the password if this was not you', () => {
    const msg = passwordChangedMessage()

    assert.equal(msg.subject, 'your password was changed')
    assert.match(msg.text, /if this wasn't you, reset your password/)
    assert.doesNotMatch(msg.html, /<a /, 'it carries no link')
  })
})

describe('the startup check', () => {
  const recorder = () => {
    const out: string[] = []
    const err: string[] = []
    return { out, err, log: { log: (l: string) => out.push(l), error: (l: string) => err.push(l) } }
  }

  it('says so when the mail server takes the connection', async () => {
    const r = recorder()
    await checkMailer({ send: async () => {}, verify: async () => {} }, r.log)
    assert.deepEqual(r.out, ['[mail] SMTP connection checked'])
    assert.deepEqual(r.err, [])
  })

  it('logs a failure as an error, without any address the provider quoted, and does not throw', async () => {
    const r = recorder()
    const failing: Mailer = {
      send: async () => {},
      verify: async () => {
        throw new Error('535 authentication failed for <ops@example.com>')
      },
    }
    await checkMailer(failing, r.log)
    assert.deepEqual(r.err, ['[mail] SMTP check failed: 535 authentication failed for <<address>>'])
  })

  it('says nothing for a mailer with no server to reach', async () => {
    const r = recorder()
    await checkMailer(createConsoleMailer(), r.log)
    assert.deepEqual([...r.out, ...r.err], [])
  })

  it('is offered by the SMTP adapter, and building it connects to nothing', () => {
    const smtp = selectMailer({ isProduction: true, emailOn: true, smtpUrl: 'smtp://u:p@127.0.0.1:1', from: 'a@example.test' })
    assert.equal(typeof smtp.verify, 'function')
  })
})
