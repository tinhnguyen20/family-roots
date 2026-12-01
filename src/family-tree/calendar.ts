import { nameInSentence } from './candidacy'
import { MONTH_NAMES, daysInMonth, readDate, type CalendarDay, type DateParts } from './personDates'

/**
 * The Calendar view's reading of a tree: the birthdays and death anniversaries
 * in the year ahead, grouped by month, and the people with no birthday
 * recorded.
 *
 * Pure, like ./personDates it is built on: people, a today and the filter in,
 * the list out. No React, no storage, no clock. The view reads today with
 * `localDay(new Date())` when it is shown and whenever the page becomes visible
 * again, and derives the list afresh from each snapshot of the tree, so a
 * relative's edit shows at once.
 *
 * It returns the words as well as the facts: the month headings, each row's
 * "turns 74" or "died 2011 · 15 years", the "today" / "tomorrow" / "in 3 days",
 * the sentence a screen reader hears, the heading over the people with no
 * birthday, and what to say when there is nothing. The view lays them out and
 * says nothing of its own, so the wording is all here, beside its tests.
 *
 *  - `calendarOf(people, today, filter)`: the whole list. See `Calendar`.
 *  - `isLiving(person, today)`: who Living shows.
 *
 * The judgements, each from the spec:
 *
 *  - *Has died* is any date of death recorded, a legacy one included: the old
 *    text still says the person is gone, even though it gives no day to mark.
 *  - *Living* is not having died and not turning more than 110 on the next
 *    birthday (this year, with no day of birth), so a great-great-grandparent
 *    nobody recorded a death for is not shown turning 170. With no year of
 *    birth, nothing says they are too old: a birthday the family knows is not
 *    dropped for want of a year.
 *  - Nobody turns 0 and no anniversary counts 0 years: the day itself is not
 *    yet an occasion.
 *  - A *birthday* needs its month and day; the year is optional, because a
 *    family records a birthday without it precisely to know when to celebrate.
 *    An *anniversary* needs the whole date of death, month, day and year: the
 *    owner's rule, so the calendar only shows a death it can place on a day and
 *    count the years from. Stricter on purpose.
 *  - The list runs from today to the day before today's date next year, both
 *    included, so every occasion falls in it exactly once.
 *  - A 29th of February is listed on the 28th in a year with no 29th, and the
 *    row says it is a leap day. Otherwise someone born on one is missing from
 *    the list three years in four.
 *  - Within a day, birthdays come first, then anniversaries, each in order of
 *    name and then of id, so the order never depends on chance.
 */

// ── What goes in ────────────────────────────────────────────────

/** A person as the calendar reads them: who, and their two stored dates. */
export interface CalendarPerson {
  id: string
  name: string
  birth: string
  death: string
}

/**
 * The choice at the top of the view.
 *
 *  - `living`: the birthdays of living people. Those with no birthday are the
 *    living without one.
 *  - `everyone`: every birthday, and the anniversary of every whole date of
 *    death. Those with no birthday are everyone without one, so every person in
 *    the tree is somewhere in the view.
 */
export type CalendarFilter = 'living' | 'everyone'

// ── What comes out ──────────────────────────────────────────────

export type OccasionKind = 'birthday' | 'anniversary'

/** One row of the list: a birthday or an anniversary as it falls in the year ahead. */
export interface Occasion {
  personId: string
  /** As the editor names a person in a sentence, the unnamed included. */
  name: string
  kind: OccasionKind
  /**
   * 🎂 for a birthday, living or not, and 🕊️ for an anniversary. The dove
   * carries the emoji presentation selector so every platform draws the picture
   * and not a plain glyph. The row's words already say which kind it is, so the
   * view hides the mark from screen readers.
   */
  mark: string
  /** The day it falls this time round: the 28th for a leap day moved. */
  date: CalendarDay
  /** The short weekday, "Sat". */
  weekday: string
  /** Whether the person is living (`isLiving`): a birthday then says "turns". */
  living: boolean
  /** The age a living person turns, when their year of birth is known and it is 1 or more. Else null. */
  age: number | null
  /** For an anniversary, the years it will have been since the death. Else null. */
  yearsSinceDeath: number | null
  /** Days from today: 0 is today, the rows the view marks in gold. */
  daysAway: number
  /** "today", "tomorrow" or "in 3 days" in the coming seven days; null after. */
  soon: string | null
  /** A 29th of February listed on the 28th, in a year with no 29th. */
  leapDayMoved: boolean
  /** "leap day" when the row was moved, for the row to say so; else null. */
  leapDay: string | null
  /**
   * What the row says after the name: "turns 74" or nothing for a living
   * person's birthday, "born 1940" or nothing for the birthday of someone not
   * living, "died 2011 · 15 years" for an anniversary. Empty when the year of
   * birth is missing, since the list never guesses.
   */
  detail: string
  /**
   * The whole row as the one sentence a screen reader hears: whose day it is,
   * which kind, the date, and the age or years. "Mai’s birthday, Saturday,
   * November 7, today, turns 74."
   */
  sentence: string
}

/** One month of the list, with something in it. */
export interface CalendarMonth {
  year: number
  /** Counting from 1, so March is 3. */
  month: number
  /** "November" in the current year, "January 2027" in the next. */
  heading: string
  /** In order: by day, then birthdays before anniversaries, then name, then id. */
  occasions: Occasion[]
}

/** A person among those with no birthday recorded. */
export interface ListedPerson {
  id: string
  /** As the editor names a person in a sentence, the unnamed included. */
  name: string
}

/** The folded section after the last month. */
export interface NoBirthday {
  /** "12 people with no birthday recorded". */
  heading: string
  /** In order of name, then of id. */
  people: ListedPerson[]
}

/** What the view says when the filter leaves no occasion to list. */
export interface NothingToList {
  /** For everyone: that there is nothing. */
  said: string
  /** Only for someone who may edit people: where a birthday is recorded. */
  howToStart: string
}

export interface Calendar {
  /** From today's month, a year ahead. A month with nothing in it is left out. */
  months: CalendarMonth[]
  /** The people with no birthday recorded under the filter, or null when there are none. */
  noBirthday: NoBirthday | null
  /** Set only when `months` is empty. Those with no birthday may still be listed. */
  nothingToList: NothingToList | null
}

// ── Living ──────────────────────────────────────────────────────

/** Nobody is shown turning more than this. */
const OLDEST_LIVING = 110

/**
 * Whether a person is living: no date of death recorded, of any shape or as
 * legacy text, and not turning more than 110 on their next birthday, or this
 * year when the day of birth is not recorded. With no year of birth (none, a
 * birthday alone, a month alone, legacy text) only the death decides.
 */
export function isLiving(person: { birth: string; death: string }, today: CalendarDay): boolean {
  // Only '' reads as nothing recorded, so anything else, legacy text included,
  // is a death.
  if (person.death !== '') return false
  const birth = readDate(person.birth)
  if (birth.kind === 'legacy' || birth.parts.year === null) return true
  const { year, month, day } = birth.parts
  // The birthday the list shows, which may be next year: someone who turned
  // 110 in January is not listed in November as turning 111.
  const turningIn = month !== null && day !== null ? yearItFalls(month, day, today) : today.year
  return turningIn - year <= OLDEST_LIVING
}

// ── The calendar ────────────────────────────────────────────────

/**
 * The Calendar view's list for these people, from `today` for a year, under
 * `filter`. `today` is the viewer's own local date (`localDay(new Date())`).
 */
export function calendarOf(people: CalendarPerson[], today: CalendarDay, filter: CalendarFilter): Calendar {
  const occasions: Occasion[] = []
  const noBirthday: ListedPerson[] = []

  for (const person of people) {
    const living = isLiving(person, today)
    if (filter === 'living' && !living) continue

    const birth = birthdayOf(person.birth)
    if (birth) occasions.push(birthdayRow(person, birth, living, today))
    else noBirthday.push({ id: person.id, name: nameInSentence(person.name) })

    const death = anniversaryOf(person.death)
    const anniversary = filter === 'everyone' && death ? anniversaryRow(person, death, living, today) : null
    if (anniversary) occasions.push(anniversary)
  }

  occasions.sort(
    (a, b) =>
      a.daysAway - b.daysAway ||
      KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
      byName(a.name, b.name) ||
      byId(a.personId, b.personId),
  )
  noBirthday.sort((a, b) => byName(a.name, b.name) || byId(a.id, b.id))

  const months = byMonth(occasions, today)
  return {
    months,
    noBirthday: noBirthday.length === 0 ? null : { heading: noBirthdayHeading(noBirthday.length), people: noBirthday },
    nothingToList: months.length > 0 ? null : { said: NOTHING_SAID[filter], howToStart: HOW_TO_START },
  }
}

// ── Inside ──────────────────────────────────────────────────────

/** A day's birthdays before its anniversaries. */
const KINDS: readonly OccasionKind[] = ['birthday', 'anniversary']

/**
 * Names in the order an English reader expects, with marks set aside: Ánh
 * beside An, not after Z, which is where comparing code points would put it.
 * Nothing else in the editor lists people by name, so this is the order.
 */
const byName = new Intl.Collator('en').compare

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const CAKE = '🎂'
/** U+1F54A with U+FE0F, the emoji presentation selector. */
export const DOVE = '\u{1F54A}\u{FE0F}'

const NOTHING_SAID: Record<CalendarFilter, string> = {
  living: 'No birthdays of living people recorded yet.',
  everyone: 'No birthdays or anniversaries recorded yet.',
}

const HOW_TO_START = 'A birthday is recorded in a person’s entry, after “Born”.'

/** A date of birth with its month and day, which is what a birthday is; else null. */
function birthdayOf(stored: string): (DateParts & { month: number; day: number }) | null {
  const read = readDate(stored)
  if (read.kind === 'legacy') return null
  const { year, month, day } = read.parts
  return month === null || day === null ? null : { year, month, day }
}

/** A date of death recorded whole, which is what an anniversary needs; else null. */
function anniversaryOf(stored: string): { year: number; month: number; day: number } | null {
  const read = readDate(stored)
  if (read.kind === 'legacy') return null
  const { year, month, day } = read.parts
  return year === null || month === null || day === null ? null : { year, month, day }
}

function birthdayRow(
  person: CalendarPerson,
  birth: DateParts & { month: number; day: number },
  living: boolean,
  today: CalendarDay,
): Occasion {
  const placed = place(birth.month, birth.day, today)
  const turns = birth.year === null ? null : placed.row.date.year - birth.year
  // Nobody turns 0: on the day they are born, or on a day still to come that
  // another client wrote without checking, the row gives no age at all.
  const age = living && turns !== null && turns > 0 ? turns : null
  // Someone not living is not here to turn an age, so their row gives the year
  // they were born and not "would have turned 86".
  const detail = age !== null ? `turns ${age}` : !living && birth.year !== null ? `born ${birth.year}` : ''
  const name = nameInSentence(person.name)
  return {
    personId: person.id,
    name,
    kind: 'birthday',
    mark: CAKE,
    living,
    age,
    yearsSinceDeath: null,
    detail,
    ...placed.row,
    sentence: sentence(`${name}’s birthday`, placed, detail, 'a leap-day birthday'),
  }
}

function anniversaryRow(
  person: CalendarPerson,
  death: { year: number; month: number; day: number },
  living: boolean,
  today: CalendarDay,
): Occasion | null {
  const placed = place(death.month, death.day, today)
  const years = placed.row.date.year - death.year
  // The day someone dies is not an anniversary, and the first one is a year
  // away, past the end of the list. A date still to come, written by another
  // client without checking, has none yet either.
  if (years < 1) return null
  const count = `${years} ${years === 1 ? 'year' : 'years'}`
  const name = nameInSentence(person.name)
  return {
    personId: person.id,
    name,
    kind: 'anniversary',
    mark: DOVE,
    living,
    age: null,
    yearsSinceDeath: years,
    detail: `died ${death.year} · ${count}`,
    ...placed.row,
    sentence: sentence(
      `The anniversary of ${name}’s death`,
      placed,
      `${count} since ${death.year}`,
      'a leap-day anniversary',
    ),
  }
}

/** Where a month and day falls in the year ahead, and what the row says of it. */
interface Placed {
  /** "Saturday", for the sentence; the row has "Sat". */
  weekdayName: string
  row: Pick<Occasion, 'date' | 'weekday' | 'daysAway' | 'soon' | 'leapDayMoved' | 'leapDay'>
}

/**
 * The next time a month and day comes round, today included.
 *
 * Its year is this year unless the day has already gone by, then next year;
 * that alone keeps every occasion inside the year ahead exactly once. Only after
 * the year is chosen is a 29th of February moved to the 28th, so on a leap day
 * itself the 29th is today and the 28th is the last day of the list, not both
 * today.
 */
function place(month: number, day: number, today: CalendarDay): Placed {
  const year = yearItFalls(month, day, today)
  const leapDayMoved = day > daysInMonth(month, year)
  const date = { year, month, day: leapDayMoved ? day - 1 : day }
  const daysAway = daysBetween(today, date)
  const weekdayName = WEEKDAY_NAMES[new Date(utcMs(date)).getUTCDay()]
  return {
    weekdayName,
    row: {
      date,
      weekday: weekdayName.slice(0, 3),
      daysAway,
      soon: soonWords(daysAway),
      leapDayMoved,
      leapDay: leapDayMoved ? 'leap day' : null,
    },
  }
}

/** The year a month and day next comes round, today included. */
function yearItFalls(month: number, day: number, today: CalendarDay): number {
  const gone = month < today.month || (month === today.month && day < today.day)
  return gone ? today.year + 1 : today.year
}

/** "today", "tomorrow", "in 3 days": the coming seven days, and nothing after. */
function soonWords(daysAway: number): string | null {
  if (daysAway === 0) return 'today'
  if (daysAway === 1) return 'tomorrow'
  if (daysAway < 7) return `in ${daysAway} days`
  return null
}

/** One sentence for a screen reader: whose day and which kind, the date, then the rest. */
function sentence(whose: string, placed: Placed, said: string, leapDay: string): string {
  const { weekdayName, row } = placed
  const words = [
    whose,
    weekdayName,
    `${MONTH_NAMES[row.date.month - 1]} ${row.date.day}`,
    row.soon,
    said,
    row.leapDayMoved ? leapDay : null,
  ]
    .filter(Boolean)
    .join(', ')
  // The unnamed open the sentence as "this person".
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`
}

/**
 * Occasions, already in order, under a heading for each month they fall in.
 * A heading names the year whenever it is not the current one, so this
 * November and next November's first days can be told apart.
 */
function byMonth(occasions: Occasion[], today: CalendarDay): CalendarMonth[] {
  const months: CalendarMonth[] = []
  for (const occasion of occasions) {
    const { year, month } = occasion.date
    const last = months.at(-1)
    if (last && last.year === year && last.month === month) {
      last.occasions.push(occasion)
      continue
    }
    const name = MONTH_NAMES[month - 1]
    months.push({ year, month, heading: year === today.year ? name : `${name} ${year}`, occasions: [occasion] })
  }
  return months
}

function noBirthdayHeading(count: number): string {
  return `${count} ${count === 1 ? 'person' : 'people'} with no birthday recorded`
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Whole days from one date to another. Counted in UTC, where no day is 23 or
 * 25 hours long, so a change of clocks in between moves nothing. The dates are
 * the viewer's local ones; only the counting is done in UTC.
 */
function daysBetween(from: CalendarDay, to: CalendarDay): number {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS)
}

function utcMs({ year, month, day }: CalendarDay): number {
  return Date.UTC(year, month - 1, day)
}
