/**
 * A person's date of birth and date of death.
 *
 * Each is one string on the Person, holding exactly one of six shapes:
 *
 *     ''            nothing recorded
 *     '1952'        a year
 *     '1952-03'     a year and month
 *     '1952-03-14'  a whole date
 *     '--03'        a month alone
 *     '--03-14'     a day and month without the year
 *
 * ISO 8601's order, with the leading double dash ISO 8601:2000 and vCard use
 * for a date with no year. It sorts, reads the same in every country, and a
 * month can never be mistaken for a day. Months and days are two digits, a year
 * is four digits from 1000, and the value must be a date that could have
 * happened: no April 31, and February 29 only in a leap year or with no year.
 *
 * Anything else is a *legacy date*: free text written before dates had fields.
 * It is carried as the text it is and shown as written, never parsed for
 * meaning, dropped or rewritten, until someone enters that date again.
 *
 * What this module answers, all of it pure (no React, no session, no clock:
 * today is always passed in):
 *
 *  - `readDate` / `writeDate`: the stored string as its parts or legacy text,
 *    and parts back to the string. Read once here; nothing else parses a date.
 *  - `MONTH_NAMES`, `daysInMonth`: what the entry's month and day lists offer.
 *  - `editDate`: one choice in the entry, checked against every rule, giving the
 *    string to save or the rule it broke, and saying when it cleared the day.
 *  - `dateInWords`: the entry's sentence forms, "March 14, 1952" and shorter.
 *  - `boxYears` / `listYears`: the years on the canvas box and in lists.
 *  - `localDay`: today, as the calendar date where the viewer is.
 *
 * Whether a person is living, and the Calendar view's list of birthdays and
 * anniversaries, are in ./calendar, read through `readDate` like everything
 * else.
 *
 * The server holds birth and death to the same shapes with its own check (it
 * cannot import this). The rules needing today or both dates, "not after today"
 * and "death not before birth", live only here: the server has no notion of the
 * viewer's today, and an update carries one field.
 */

// ── The parts of a date ─────────────────────────────────────────

/**
 * A date as its three parts. Any of them may be missing, within the shapes
 * above: a day is only ever recorded with its month. Months and days count from
 * 1, so March is 3.
 */
export interface DateParts {
  year: number | null
  month: number | null
  day: number | null
}

/**
 * A stored birth or death, as read: its parts, or a legacy date with its text.
 * Nobody can tell whether "3:4:1980" is the 3rd of April or the 4th of March,
 * so a legacy date has no parts at all, not a guess at them.
 */
export type ReadDate = { kind: 'parts'; parts: DateParts } | { kind: 'legacy'; text: string }

/** A local calendar date, the viewer's today. Month and day count from 1. */
export interface CalendarDay {
  year: number
  month: number
  day: number
}

// ── Reading and writing the stored string ───────────────────────

const SHAPE = /^(?:(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?|--(\d{2})(?:-(\d{2}))?)$/

const NOTHING: DateParts = { year: null, month: null, day: null }

/**
 * A stored birth or death read as its parts, or as a legacy date. Never throws:
 * anything not in one of the shapes is legacy. Empty reads as parts that are
 * all missing.
 */
export function readDate(stored: string): ReadDate {
  if (stored === '') return { kind: 'parts', parts: { ...NOTHING } }
  const m = SHAPE.exec(stored)
  if (!m) return { kind: 'legacy', text: stored }
  const num = (s: string | undefined) => (s === undefined ? null : Number(s))
  const parts = { year: num(m[1]), month: num(m[2] ?? m[4]), day: num(m[3] ?? m[5]) }
  // The right shape is not enough: "1980-04-31" never happened, so it cannot be
  // read as a date either. Read as legacy, it is at least shown as written.
  if (whyNoSuchDate(parts) !== null) return { kind: 'legacy', text: stored }
  return { kind: 'parts', parts }
}

/**
 * Parts written back as the stored string. The parts must be a date that could
 * have happened; `editDate` only ever writes ones that are.
 */
export function writeDate(parts: DateParts): string {
  const { year, month, day } = parts
  const yyyy = year === null ? '' : String(year)
  const mm = month === null ? '' : `${year === null ? '--' : '-'}${pad(month)}`
  const dd = day === null ? '' : `-${pad(day)}`
  return yyyy + mm + dd
}

// ── The entry ───────────────────────────────────────────────────

/**
 * The months as the interface names them: English, like the rest of it.
 * `MONTH_NAMES[month - 1]`, since months count from 1.
 */
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

/**
 * How many days a month offers: the length of a day list in the entry.
 *
 * `year` is the year recorded with it, if any. With no year, February offers the
 * 29th, so someone born on a leap day can still have their birthday recorded
 * without the year.
 */
export function daysInMonth(month: number, year: number | null): number {
  if (month === 2 && (year === null || isLeapYear(year))) return 29
  return MONTH_LENGTHS[month - 1]
}

/** Which of a person's two dates. */
export type WhichDate = 'birth' | 'death'

/** One choice in the entry: a part set to a value, or cleared with null. */
export interface DateChange {
  field: 'year' | 'month' | 'day'
  value: number | null
}

/** How many digits a part of a date has when it is whole: four for a year, two for a month or a day. */
const WHOLE: Record<DateChange['field'], number> = { year: 4, month: 2, day: 2 }

/**
 * What a typed blank holds: the digits typed and nothing else, two at most for
 * a month or a day and four for a year, the number of digits that part has.
 */
export function blankDigits(field: DateChange['field'], typed: string): string {
  return typed.replace(/\D/g, '').slice(0, WHOLE[field])
}

/**
 * The choice a typed blank makes, or null while it is not one yet. This is
 * the one rule for every blank a date is typed into, the entry's year and
 * the quiz's three.
 *
 * An emptied blank clears its part. Anything shorter than whole is half-typed
 * and no choice at all, since one digit may be the start of "31": it changes
 * nothing, so a value refused once whole leaves nothing behind. A month or a
 * day is also whole when `left` says the caret has left the blank holding one
 * digit. A year is never a choice short of four digits.
 */
export function typedChange(field: DateChange['field'], typed: string, left = false): DateChange | null {
  const digits = blankDigits(field, typed)
  if (digits === '') return { field, value: null }
  const whole = digits.length === WHOLE[field] || (left && field !== 'year')
  return whole ? { field, value: Number(digits) } : null
}

/** Which rule a refused choice broke. */
export type DateRule =
  /** A date that never happened: April 31, a three-digit year, a day with no month. */
  | 'no-such-date'
  /** Later than today, as far as the date is recorded. */
  | 'after-today'
  /** The date of death before the date of birth, as far as both are recorded. */
  | 'death-before-birth'

/** What the entry does with a choice. */
export type EditOutcome =
  | {
      kind: 'accepted'
      /**
       * The string to save as the date edited. It equals the value as saved when
       * the choice changes nothing, and then there is nothing to write. That
       * includes a legacy date whose empty fields a choice left empty: its text
       * stays until something is actually entered.
       */
      stored: string
      /** For the line under the dates when the choice cleared the day, else null. */
      note: string | null
    }
  | {
      kind: 'refused'
      rule: DateRule
      /** The short line under the dates saying why. */
      words: string
    }

/**
 * One choice in the entry, applied to a person's date of birth or of death.
 *
 * `person` is the person as saved, both dates, since the date of death may not
 * come before the date of birth. `which` says which of them the choice is in,
 * and that one is refused whichever was entered second. `today` is the
 * viewer's local date (`localDay(new Date())`).
 *
 * A legacy date's fields stand empty, so the choice applies to nothing
 * recorded, and the first one saved replaces the legacy text. A legacy *other*
 * date is compared with nothing.
 *
 * The rules, in the order they are checked: a date that could have happened,
 * then not after today, then death not before birth. A refused choice is not
 * to be saved; its field goes back to what is.
 *
 * A year blank holding a draft calls this only with a whole four-digit year or,
 * for an empty draft, null. A half-typed year is the blank's business, not a
 * choice.
 */
export function editDate(
  person: { birth: string; death: string },
  which: WhichDate,
  change: DateChange,
  today: CalendarDay,
): EditOutcome {
  const read = readDate(person[which])
  const before = read.kind === 'parts' ? read.parts : NOTHING
  const { parts: after, note } = applyChange(before, change)

  const noSuchDate = whyNoSuchDate(after)
  if (noSuchDate) return { kind: 'refused', rule: 'no-such-date', words: noSuchDate }

  if (compareAsFarAsRecorded(after, today) > 0) {
    return { kind: 'refused', rule: 'after-today', words: `That date of ${which} has not happened yet.` }
  }

  const other = readDate(person[which === 'birth' ? 'death' : 'birth'])
  if (other.kind === 'parts') {
    const [birth, death] = which === 'birth' ? [after, other.parts] : [other.parts, after]
    if (compareAsFarAsRecorded(death, birth) < 0) {
      const words = which === 'death' ? 'That is before the date of birth.' : 'That is after the date of death.'
      return { kind: 'refused', rule: 'death-before-birth', words }
    }
  }

  const stored = writeDate(after)
  // A legacy date's fields stand empty, so a choice that leaves them empty has
  // entered nothing, and the family's text stays.
  if (read.kind === 'legacy' && stored === '') return { kind: 'accepted', stored: read.text, note }
  return { kind: 'accepted', stored, note }
}

// ── Words and years ─────────────────────────────────────────────

/**
 * A stored birth or death in words, as the entry says it: "March 14, 1952",
 * "March 14", "March 1952", "March", "1952". Only what is recorded is said,
 * never "unknown". A legacy date is said as it was written; empty says ''.
 */
export function dateInWords(stored: string): string {
  const read = readDate(stored)
  if (read.kind === 'legacy') return read.text
  const { year, month, day } = read.parts
  if (month === null) return year === null ? '' : String(year)
  const monthDay = day === null ? MONTH_NAMES[month - 1] : `${MONTH_NAMES[month - 1]} ${day}`
  if (year === null) return monthDay
  return day === null ? `${monthDay} ${year}` : `${monthDay}, ${year}`
}

/**
 * The years on a person's box on the canvas: "1952–2011", "1952", or nothing.
 *
 * A box stays as short as it was before dates had fields, however much of a
 * date is recorded, so it shows years alone. With no year of birth it shows
 * nothing, as it always has. A legacy date stands in for its year, as written,
 * so a box does not go blank because its date predates the fields.
 */
export function boxYears(person: { birth: string; death: string }): string {
  const born = yearText(person.birth)
  if (!born) return ''
  const died = yearText(person.death)
  return died ? `${born}–${died}` : born
}

/**
 * What a person's box is called to a screen reader, and to anyone who speaks
 * to the page: the name, then the years the box shows, said as born and died
 * rather than as a dash a voice reads out as "minus". A year of death is said
 * even when the box shows none for want of a year of birth: the box is short
 * of room, the voice is not.
 */
export function boxLabel(person: { name: string; birth: string; death: string }): string {
  const parts = [person.name.trim() || 'Someone unnamed']
  const born = yearText(person.birth)
  const died = yearText(person.death)
  if (born) parts.push(`born ${born}`)
  if (died) parts.push(`died ${died}`)
  return parts.join(', ')
}

/**
 * The years beside a name in a list, such as search answers: "1952–2011",
 * "1952–", "–2011", or nothing when neither date has a year. A death recorded
 * with no birth is shown rather than dropped: a tree that knows only when
 * someone died is recording the thing it knows. Legacy dates as written.
 */
export function listYears(person: { birth: string; death: string }): string {
  const born = yearText(person.birth)
  const died = yearText(person.death)
  if (!born && !died) return ''
  return `${born}–${died}`
}

// ── Today ───────────────────────────────────────────────────────

/**
 * The calendar day a moment falls on where the viewer is: `localDay(new Date())`
 * is today. Read from the local fields and not from the ISO string, which is in
 * UTC and would move the day for anyone east or west of Greenwich.
 */
export function localDay(moment: Date): CalendarDay {
  return { year: moment.getFullYear(), month: moment.getMonth() + 1, day: moment.getDate() }
}

// ── Inside ──────────────────────────────────────────────────────

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function isRealMonth(month: number): boolean {
  return Number.isInteger(month) && month >= 1 && month <= 12
}

/**
 * Why parts are not a date that could have happened, or null when they are, as
 * far as they go: a year of four digits from 1000, a month from 1 to 12, and a
 * day only with its month and only one that month has.
 */
function whyNoSuchDate({ year, month, day }: DateParts): string | null {
  if (year !== null && !(Number.isInteger(year) && year >= 1000 && year <= 9999)) {
    return 'A year has four digits, from 1000.'
  }
  if (month !== null && !isRealMonth(month)) return 'There is no such month.'
  if (day === null) return null
  if (month === null) return 'A day needs its month.'
  if (!(Number.isInteger(day) && day >= 1 && day <= daysInMonth(month, year))) {
    return `${noSuchDay(month, day, year)}.`
  }
  return null
}

/** "There is no April 31", "There is no February 29 in 1951". */
function noSuchDay(month: number, day: number, year: number | null): string {
  // Only February's length depends on the year, so only there is the year the
  // reason and worth naming.
  const inYear = month === 2 && year !== null && day === 29 ? ` in ${year}` : ''
  return `There is no ${MONTH_NAMES[month - 1]} ${day}${inYear}`
}

/**
 * A choice applied to parts, with what it leaves behind.
 *
 * A month or year that leaves the day impossible clears the day rather than
 * refusing the choice: changing March 31 to April is plainly a change of month,
 * and refusing it would leave the editor to work out that the day was in the
 * way. Silently moving to May 1 would be worse, a different date nobody chose.
 * So the day goes, and the note says so. Clearing the month takes the day with
 * it, since a day is never kept without its month.
 */
function applyChange(before: DateParts, change: DateChange): { parts: DateParts; note: string | null } {
  const parts = { ...before, [change.field]: change.value }
  if (change.field === 'day' || parts.day === null) return { parts, note: null }
  if (parts.month === null) {
    return { parts: { ...parts, day: null }, note: 'The day was cleared with the month.' }
  }
  if (isRealMonth(parts.month) && parts.day > daysInMonth(parts.month, parts.year)) {
    const note = `${noSuchDay(parts.month, parts.day, parts.year)}, so the day was cleared.`
    return { parts: { ...parts, day: null }, note }
  }
  return { parts, note: null }
}

/**
 * Which of two dates comes first, compared only as far as both are recorded:
 * negative when `a` is earlier, positive when later, 0 when nothing recorded
 * tells them apart.
 *
 * Years first, then months when the years are equal and both have a month, then
 * days on the same terms. So 1952 and 1952-03 are not told apart, and a date
 * with no year is compared with nothing: "March 14" is in every year.
 */
function compareAsFarAsRecorded(a: DateParts, b: DateParts): number {
  if (a.year === null || b.year === null) return 0
  if (a.year !== b.year) return a.year - b.year
  if (a.month === null || b.month === null) return 0
  if (a.month !== b.month) return a.month - b.month
  if (a.day === null || b.day === null) return 0
  return a.day - b.day
}

/** A stored date's year, or a legacy date's text, or ''. */
function yearText(stored: string): string {
  const read = readDate(stored)
  if (read.kind === 'legacy') return read.text
  return read.parts.year === null ? '' : String(read.parts.year)
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
