// The four emails, as pure builders. Each is written once as paragraphs and
// rendered to both bodies, so the text and the HTML can never say different
// things. Lowercase, plain and short, in the interface's voice, with one link
// where there is one. The product has no confirmed name yet (PRODUCT.md), so
// the copy says "your family tree account" and leaves naming to MAIL_FROM.

import { confirmByDay } from '../lib/confirmByDay.js'

export type MailContent = { subject: string; text: string; html: string }

type Paragraph = string | { link: string }

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

/**
 * The one way an email writes a confirm-by date, e.g. "december 8, 2026", so
 * the confirmation and the reminder always agree, with each other and with the
 * dashboard. It names the day (lib/confirmByDay.ts), which is the same in
 * every time zone: the server cannot know the reader's.
 */
export function formatMailDate(confirmBy: Date): string {
  const { year, month, day } = confirmByDay(confirmBy)
  return `${MONTHS[month - 1]} ${day}, ${year}`
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function render(subject: string, paragraphs: Paragraph[]): MailContent {
  const text = paragraphs.map((p) => (typeof p === 'string' ? p : p.link)).join('\n\n')
  const html = paragraphs
    .map((p) => {
      if (typeof p === 'string') return `<p>${escapeHtml(p)}</p>`
      const href = escapeHtml(p.link)
      return `<p><a href="${href}">${href}</a></p>`
    })
    .join('\n')
  return { subject, text, html }
}

/**
 * Sent at sign-up with the confirm-by date. Also sent with `confirmBy: null`
 * after an address is corrected and after a phone account adds an email; no
 * date is mentioned then.
 */
export function confirmEmailMessage(opts: { link: string; confirmBy: Date | null }): MailContent {
  const paragraphs: Paragraph[] = [
    'confirm the email address for your family tree account by opening this link:',
    { link: opts.link },
  ]
  if (opts.confirmBy) {
    paragraphs.push(
      `until you do, you can't share your trees. if it isn't confirmed by ${formatMailDate(opts.confirmBy)}, ` +
        'your account and the trees you started will be deleted.',
    )
  }
  paragraphs.push("if this wasn't you, you can ignore this email.")
  return render('confirm your email', paragraphs)
}

/**
 * The one reminder, sent within a week of the confirm-by date with a fresh
 * confirmation link. It may go out with fewer than seven days left, so it gives
 * the date rather than counting days.
 */
export function reminderMessage(opts: { link: string; confirmBy: Date; treeCount: number }): MailContent {
  const date = formatMailDate(opts.confirmBy)
  const lost =
    opts.treeCount === 0
      ? 'your account'
      : opts.treeCount === 1
        ? 'your account and the tree you started'
        : `your account and the ${opts.treeCount} trees you started`
  return render(`confirm your email by ${date}`, [
    `you haven't confirmed the email address for your family tree account yet. if it isn't confirmed by ${date}, ` +
      `${lost} will be deleted.`,
    'to confirm it, open this link:',
    { link: opts.link },
  ])
}

/** The link it carries is a reset link, which lasts 1 hour and works once. */
export function resetPasswordMessage(opts: { link: string }): MailContent {
  return render('reset your password', [
    'someone asked to reset the password for your family tree account. to choose a new one, open this link:',
    { link: opts.link },
    "it lasts about an hour and works once. if you didn't ask, you can ignore this email and your password stays the same.",
  ])
}

/** Sent after a change and after a reset. No link: a reset is what it asks for. */
export function passwordChangedMessage(): MailContent {
  return render('your password was changed', [
    'the password for your family tree account was just changed.',
    `if this wasn't you, reset your password now with "forgot password?" on the sign-in screen.`,
  ])
}
