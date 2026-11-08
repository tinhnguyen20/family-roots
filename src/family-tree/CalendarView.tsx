import { useEffect, useId, useMemo, useState } from 'react'
import { calendarOf, type CalendarFilter, type CalendarPerson, type Occasion } from './calendar'
import { localCalendarFilterStore } from './calendarFilter'
import { localDay, type CalendarDay } from './personDates'
import { pressable } from './pressable'

/** One store for the session; it holds nothing itself (see ./calendarFilter). */
const filters = localCalendarFilterStore()

const FILTERS: ReadonlyArray<[filter: CalendarFilter, label: string]> = [
  ['living', 'Living'],
  ['everyone', 'Everyone'],
]

export interface CalendarViewProps {
  treeId: string
  /** The tree's people, as of this snapshot: a relative's edit shows at once. */
  people: CalendarPerson[]
  /** Only someone who may edit people is told where a birthday is recorded. */
  canEditPeople: boolean
  /** The phone's shell, where every row and choice takes a whole thumb. */
  phone: boolean
  /** A name was pressed: back to the tree with that person open. */
  onOpen: (personId: string) => void
}

/**
 * The Calendar view: the birthdays and death anniversaries in the year ahead,
 * a month at a time, and after them the people with no birthday recorded.
 *
 * It lays out what ./calendar reads and says nothing of its own: the headings,
 * the order, the "turns 74" and the sentence a screen reader hears all come
 * from there, beside their tests.
 *
 * Mounted only while it is shown, which is what makes three things true each
 * time it opens: today is read afresh, the filter is read back from this
 * device, and the people with no birthday are folded away again. While it is
 * open the list is derived from every snapshot, so an edit made elsewhere
 * appears in place. Rows are keyed by person and kind, so an edit rebuilds only
 * the rows it touches, and the list never moves its scroll.
 *
 * Every role gets it in full. It reads the tree and changes nothing.
 */
export function CalendarView({ treeId, people, canEditPeople, phone, onOpen }: CalendarViewProps) {
  const [filter, setFilter] = useState(() => filters.read(treeId))
  const [today, setToday] = useState(() => localDay(new Date()))
  const [noBirthdayOpen, setNoBirthdayOpen] = useState(false)
  const ids = useId()

  // A list left open past midnight moves on to the new day when the page is
  // looked at again, so yesterday's row is not still the one marked as today.
  // Kept as it was when the day has not changed: a new object would derive the
  // whole list again for nothing.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const now = localDay(new Date())
      setToday((was) => (sameDay(was, now) ? was : now))
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const calendar = useMemo(() => calendarOf(people, today, filter), [people, today, filter])

  const choose = (next: CalendarFilter) => {
    setFilter(next)
    filters.write(treeId, next)
  }

  return (
    <section className={phone ? 'ft-calendar ft-calendar--phone' : 'ft-calendar'} aria-label="Calendar">
      <div className="ft-calendar-sheet">
        <div className="ft-pair ft-calendar-filter" role="group" aria-label="Show">
          {FILTERS.map(([value, label]) => (
            <div key={value} className="ft-pair-choice" aria-pressed={filter === value} {...pressable(() => choose(value))}>
              {label}
            </div>
          ))}
        </div>

        {calendar.months.map((month) => {
          const headingId = `${ids}-${month.year}-${month.month}`
          return (
            <div key={`${month.year}-${month.month}`} className="ft-calendar-month">
              <h2 id={headingId} className="ft-calendar-heading">
                {month.heading}
              </h2>
              <ul className="ft-calendar-rows" aria-labelledby={headingId}>
                {month.occasions.map((occasion) => (
                  <li key={`${occasion.kind}-${occasion.personId}`}>
                    <OccasionRow occasion={occasion} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}

        {calendar.nothingToList && (
          <p className="ft-calendar-empty">
            {calendar.nothingToList.said}
            {canEditPeople && ` ${calendar.nothingToList.howToStart}`}
          </p>
        )}

        {calendar.noBirthday && (
          <div className="ft-calendar-month ft-calendar-none">
            <h2 className="ft-calendar-heading">
              {/* A span: a heading holds phrasing content only. */}
              <span
                className="ft-calendar-fold"
                aria-expanded={noBirthdayOpen}
                {...pressable(() => setNoBirthdayOpen((open) => !open))}
              >
                {calendar.noBirthday.heading}
                <span className="ft-calendar-fold-glyph" aria-hidden="true">
                  {noBirthdayOpen ? '▴' : '▾'}
                </span>
              </span>
            </h2>
            {noBirthdayOpen && (
              <ul className="ft-calendar-rows" aria-label={calendar.noBirthday.heading}>
                {calendar.noBirthday.people.map((person) => (
                  <li key={person.id}>
                    <div className="ft-member-row ft-calendar-row" {...pressable(() => onOpen(person.id))}>
                      <span className="ft-calendar-name">{person.name}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/**
 * One birthday or anniversary: the mark, the day and weekday, the name, and
 * what the day is ("today", "turns 74", "died 2011 · 15 years").
 *
 * The press and the look are the sheet's search answers'. A screen reader is
 * read the row as the one sentence ./calendar writes for it, and not the
 * pieces: a bare "74" says nothing. Today's rows are the date being pointed
 * at, and the one gold thing on the page.
 */
function OccasionRow({ occasion, onOpen }: { occasion: Occasion; onOpen: (personId: string) => void }) {
  const said = [occasion.detail, occasion.leapDay].filter(Boolean).join(' · ')
  return (
    <div
      className="ft-member-row ft-calendar-row"
      aria-label={occasion.sentence}
      aria-current={occasion.daysAway === 0 ? 'date' : undefined}
      {...pressable(() => onOpen(occasion.personId))}
    >
      <span className="ft-calendar-mark" aria-hidden="true">
        {occasion.mark}
      </span>
      {/* The space between them is for anything reading the row as text; the
          two are stacked, so it is never drawn. */}
      <span className="ft-calendar-date">
        <span className="ft-calendar-day">{occasion.date.day}</span>{' '}
        <span className="ft-calendar-weekday">{occasion.weekday}</span>
      </span>
      <span className="ft-calendar-lines">
        <span className="ft-calendar-top">
          <span className="ft-calendar-name">{occasion.name}</span>
          {occasion.soon && <span className="ft-calendar-soon">{occasion.soon}</span>}
        </span>
        {said && <span className="ft-calendar-said">{said}</span>}
      </span>
    </div>
  )
}

function sameDay(a: CalendarDay, b: CalendarDay): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day
}
