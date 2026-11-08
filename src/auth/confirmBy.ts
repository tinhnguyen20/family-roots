/**
 * The words for an account's confirm-by date, for the dashboard note that asks
 * an unconfirmed account to confirm its email.
 *
 * `confirmBy` arrives on the wire user as an ISO date-time. The note says the
 * day it falls on where the viewer is, in the same words the person entry uses
 * for a date ("December 8, 2026", always with the year: thirty days can cross
 * one), and how soon that is once it is close.
 *
 * Pure: no clock, `now` is passed in. The note builds its sentence from these
 * parts; this module says nothing about deletion or sharing.
 */

import { dateInWords, localDay, writeDate } from '../family-tree/personDates'
import type { CalendarDay } from '../family-tree/personDates'

export interface ConfirmByWords {
  /** The day in words, "December 8, 2026". */
  date: string
  /**
   * Whole days from the viewer's today to that day. Negative once the day has
   * gone, which happens while the purge is off, in dry-run, or has not run yet.
   */
  daysAway: number
  /** "today", "tomorrow" or "in 3 days" within the coming week; null otherwise, gone days included. */
  soon: string | null
}

export function confirmByInWords(confirmBy: string, now: Date): ConfirmByWords {
  const day = localDay(new Date(confirmBy))
  const daysAway = daysBetween(localDay(now), day)
  return { date: dateInWords(writeDate(day)), daysAway, soon: soonWords(daysAway) }
}

// ── Inside ──────────────────────────────────────────────────────

/**
 * "today", "tomorrow", "in 3 days": the coming seven days, and nothing after or
 * before. The Calendar view's words for the same window (soonWords in
 * ../family-tree/calendar), so the app has one way of saying a day is close.
 */
function soonWords(daysAway: number): string | null {
  if (daysAway < 0) return null
  if (daysAway === 0) return 'today'
  if (daysAway === 1) return 'tomorrow'
  if (daysAway < 7) return `in ${daysAway} days`
  return null
}

const DAY_MS = 24 * 60 * 60 * 1000

function daysBetween(from: CalendarDay, to: CalendarDay): number {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS)
}

function utcMs({ year, month, day }: CalendarDay): number {
  return Date.UTC(year, month - 1, day)
}
