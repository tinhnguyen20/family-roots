/**
 * An unconfirmed account's deadline, and the day it is named by.
 *
 * Everything the account is told names a day, never a moment: the
 * confirmation email, the reminder and the dashboard note all say "if it isn't
 * confirmed by december 8". For that to be true wherever the reader is, the
 * deadline is the moment the day has ended everywhere: midnight at its end in
 * UTC−12, the last zone to finish it, which is 12:00 UTC the next day. The
 * purge acts on the moment (`confirmBy <= now`), so it cannot take an account
 * before the end of the day it was told, in any zone.
 *
 * Mirrored on the client by src/auth/confirmBy.ts, which names the day the same
 * way for the note. Nothing is shared between the two, so the duplication is
 * deliberate: change one, change the other.
 *
 * Pure, so it is unit-tested without a database.
 */

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** How far 12:00 UTC on the next day is from the start of a UTC day. */
const DAY_ENDS_EVERYWHERE = DAY + 12 * HOUR

export interface CalendarDay {
  year: number
  /** 1 to 12. */
  month: number
  day: number
}

/**
 * The deadline for an account made at `now` with `graceDays` to confirm: the
 * end, everywhere, of the UTC day `graceDays` days from now. Between
 * `graceDays` and `graceDays` and a half days away.
 */
export function confirmByFrom(now: Date, graceDays: number): Date {
  const later = new Date(now.getTime() + graceDays * DAY)
  const startOfDay = Date.UTC(later.getUTCFullYear(), later.getUTCMonth(), later.getUTCDate())
  return new Date(startOfDay + DAY_ENDS_EVERYWHERE)
}

/**
 * The day a deadline is named by. For a deadline from confirmByFrom, the day
 * it was made from, which has ended everywhere by then. For any other moment
 * (a date written before deadlines were whole days), the day under way at that
 * moment in UTC−12, which is no later than the day it is anywhere else.
 */
export function confirmByDay(confirmBy: Date): CalendarDay {
  const named = new Date(confirmBy.getTime() - 12 * HOUR - 1)
  return { year: named.getUTCFullYear(), month: named.getUTCMonth() + 1, day: named.getUTCDate() }
}
