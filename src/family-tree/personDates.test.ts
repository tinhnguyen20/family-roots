/**
 * A person's date of birth and date of death: the stored string, its parts,
 * the rules an edit is held to, and the words and years it is shown as.
 *
 * Pure: strings, parts and a fixed today in, answers out. No React, no clock.
 * Every today here is written out, never read.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MONTH_NAMES,
  blankDigits,
  boxLabel,
  boxYears,
  dateInWords,
  daysInMonth,
  editDate,
  listYears,
  localDay,
  readDate,
  typedChange,
  writeDate,
} from './personDates'

// ── Reading and writing the stored string ───────────────────────

test('every stored shape reads as its parts and writes back unchanged', () => {
  const shapes: [string, { year: number | null; month: number | null; day: number | null }][] = [
    ['', { year: null, month: null, day: null }],
    ['1952', { year: 1952, month: null, day: null }],
    ['1952-03', { year: 1952, month: 3, day: null }],
    ['1952-03-14', { year: 1952, month: 3, day: 14 }],
    ['--03', { year: null, month: 3, day: null }],
    ['--03-14', { year: null, month: 3, day: 14 }],
  ]
  for (const [stored, parts] of shapes) {
    const read = readDate(stored)
    assert.deepEqual(read, { kind: 'parts', parts }, stored)
    assert.equal(writeDate(parts), stored)
  }
})

test('a date written before dates had fields is read as the text it is', () => {
  for (const text of ['circa 1952', '3:4:1980', '1952-3-4', '14 March 1952']) {
    assert.deepEqual(readDate(text), { kind: 'legacy', text })
  }
})

test('a value in a shape but not a real calendar date is not read as one', () => {
  for (const text of ['1980-04-31', '--04-31', '1951-02-29', '1952-13', '--13', '0999', '952', '1952-00', '--03-00']) {
    assert.equal(readDate(text).kind, 'legacy', text)
  }
})

test('the 29th of February is a date in a leap year and with no year at all', () => {
  assert.deepEqual(readDate('1952-02-29'), { kind: 'parts', parts: { year: 1952, month: 2, day: 29 } })
  assert.deepEqual(readDate('2000-02-29'), { kind: 'parts', parts: { year: 2000, month: 2, day: 29 } })
  assert.deepEqual(readDate('--02-29'), { kind: 'parts', parts: { year: null, month: 2, day: 29 } })
  assert.equal(readDate('1900-02-29').kind, 'legacy')
})

// ── The days a month offers ─────────────────────────────────────

test('a month offers the days it has', () => {
  assert.equal(daysInMonth(1, 1952), 31)
  assert.equal(daysInMonth(4, 1952), 30)
  assert.equal(daysInMonth(4, null), 30)
  assert.equal(daysInMonth(12, null), 31)
})

test('February offers the 29th in a leap year and when no year is recorded', () => {
  assert.equal(daysInMonth(2, 1952), 29)
  assert.equal(daysInMonth(2, 1951), 28)
  assert.equal(daysInMonth(2, 1900), 28)
  assert.equal(daysInMonth(2, null), 29)
})

// ── Today ───────────────────────────────────────────────────────

test("today is the viewer's own local date, up to the last minute before midnight", () => {
  assert.deepEqual(localDay(new Date(2026, 10, 7, 23, 59)), { year: 2026, month: 11, day: 7 })
  assert.deepEqual(localDay(new Date(2026, 10, 8, 0, 0)), { year: 2026, month: 11, day: 8 })
})

// ── An edit in the entry ────────────────────────────────────────

/** Today throughout, unless a test says otherwise: Saturday 7 November 2026. */
const TODAY = { year: 2026, month: 11, day: 7 }

const nobody = { birth: '', death: '' }

test('each choice is saved as soon as it is made, a month alone included', () => {
  const month = editDate(nobody, 'birth', { field: 'month', value: 3 }, TODAY)
  assert.deepEqual(month, { kind: 'accepted', stored: '--03', note: null })

  const day = editDate({ birth: '--03', death: '' }, 'birth', { field: 'day', value: 14 }, TODAY)
  assert.deepEqual(day, { kind: 'accepted', stored: '--03-14', note: null })

  const year = editDate({ birth: '--03-14', death: '' }, 'birth', { field: 'year', value: 1952 }, TODAY)
  assert.deepEqual(year, { kind: 'accepted', stored: '1952-03-14', note: null })
})

test('a date of death is edited the same way, leaving the date of birth alone', () => {
  const person = { birth: '1940-06-01', death: '2011-03' }
  assert.deepEqual(editDate(person, 'death', { field: 'day', value: 3 }, TODAY), {
    kind: 'accepted',
    stored: '2011-03-03',
    note: null,
  })
})

test('one part is cleared on its own, leaving the rest', () => {
  const person = { birth: '1952-03-14', death: '' }
  assert.deepEqual(editDate(person, 'birth', { field: 'year', value: null }, TODAY), {
    kind: 'accepted',
    stored: '--03-14',
    note: null,
  })
  assert.deepEqual(editDate(person, 'birth', { field: 'day', value: null }, TODAY), {
    kind: 'accepted',
    stored: '1952-03',
    note: null,
  })
})

test('the 31st of April is refused', () => {
  assert.deepEqual(editDate({ birth: '1952-04', death: '' }, 'birth', { field: 'day', value: 31 }, TODAY), {
    kind: 'refused',
    rule: 'no-such-date',
    words: 'There is no April 31.',
  })
})

test('the 29th of February is accepted in a leap year and with no year, and refused in a common year', () => {
  const leap = editDate({ birth: '1952-02', death: '' }, 'birth', { field: 'day', value: 29 }, TODAY)
  assert.deepEqual(leap, { kind: 'accepted', stored: '1952-02-29', note: null })

  const noYear = editDate({ birth: '--02', death: '' }, 'birth', { field: 'day', value: 29 }, TODAY)
  assert.deepEqual(noYear, { kind: 'accepted', stored: '--02-29', note: null })

  const common = editDate({ birth: '1951-02', death: '' }, 'birth', { field: 'day', value: 29 }, TODAY)
  assert.deepEqual(common, { kind: 'refused', rule: 'no-such-date', words: 'There is no February 29 in 1951.' })
})

test('a thirteenth month is refused', () => {
  const outcome = editDate(nobody, 'birth', { field: 'month', value: 13 }, TODAY)
  assert.equal(outcome.kind === 'refused' && outcome.rule, 'no-such-date')
})

test('a year before 1000 is refused, saying a year has four digits', () => {
  assert.deepEqual(editDate(nobody, 'death', { field: 'year', value: 999 }, TODAY), {
    kind: 'refused',
    rule: 'no-such-date',
    words: 'A year has four digits, from 1000.',
  })
})

test('a year after this one is refused, this year is not', () => {
  assert.deepEqual(editDate(nobody, 'birth', { field: 'year', value: 2027 }, TODAY), {
    kind: 'refused',
    rule: 'after-today',
    words: 'That date of birth has not happened yet.',
  })
  assert.equal(editDate(nobody, 'birth', { field: 'year', value: 2026 }, TODAY).kind, 'accepted')
})

test('a month after this one is refused, this month is not', () => {
  const december = editDate({ birth: '--12', death: '' }, 'birth', { field: 'year', value: 2026 }, TODAY)
  assert.equal(december.kind === 'refused' && december.rule, 'after-today')
  const november = editDate({ birth: '--11', death: '' }, 'birth', { field: 'year', value: 2026 }, TODAY)
  assert.equal(november.kind, 'accepted')
})

test('a whole date after today is refused, today is not', () => {
  const person = { birth: '1940', death: '2026-11' }
  assert.deepEqual(editDate(person, 'death', { field: 'day', value: 8 }, TODAY), {
    kind: 'refused',
    rule: 'after-today',
    words: 'That date of death has not happened yet.',
  })
  assert.equal(editDate(person, 'death', { field: 'day', value: 7 }, TODAY).kind, 'accepted')
})

test('a date with no year is never after today', () => {
  const outcome = editDate({ birth: '--12', death: '' }, 'birth', { field: 'day', value: 25 }, TODAY)
  assert.deepEqual(outcome, { kind: 'accepted', stored: '--12-25', note: null })
})

test('a date of death in an earlier year than the birth is refused', () => {
  assert.deepEqual(editDate({ birth: '1952', death: '' }, 'death', { field: 'year', value: 1950 }, TODAY), {
    kind: 'refused',
    rule: 'death-before-birth',
    words: 'That is before the date of birth.',
  })
})

test('in the same year, the months decide when both are recorded', () => {
  const person = { birth: '1952-05', death: '1952' }
  const march = editDate(person, 'death', { field: 'month', value: 3 }, TODAY)
  assert.equal(march.kind === 'refused' && march.rule, 'death-before-birth')
  assert.equal(editDate(person, 'death', { field: 'month', value: 5 }, TODAY).kind, 'accepted')
})

test('in the same month, the days decide when both are recorded', () => {
  const person = { birth: '1952-05-10', death: '1952-05' }
  const ninth = editDate(person, 'death', { field: 'day', value: 9 }, TODAY)
  assert.equal(ninth.kind === 'refused' && ninth.rule, 'death-before-birth')
  assert.equal(editDate(person, 'death', { field: 'day', value: 10 }, TODAY).kind, 'accepted')
})

test('the same year where one date has no month is accepted', () => {
  const outcome = editDate({ birth: '1952-05-10', death: '' }, 'death', { field: 'year', value: 1952 }, TODAY)
  assert.deepEqual(outcome, { kind: 'accepted', stored: '1952', note: null })
})

test('a date with no year is compared with nothing', () => {
  const outcome = editDate({ birth: '--05-10', death: '' }, 'death', { field: 'year', value: 1900 }, TODAY)
  assert.equal(outcome.kind, 'accepted')
})

test('a date written before dates had fields is compared with nothing', () => {
  const outcome = editDate({ birth: 'circa 1952', death: '' }, 'death', { field: 'year', value: 1900 }, TODAY)
  assert.equal(outcome.kind, 'accepted')
})

test('the date being edited is the one refused, so a birth after the death is refused too', () => {
  assert.deepEqual(editDate({ birth: '', death: '1950' }, 'birth', { field: 'year', value: 1952 }, TODAY), {
    kind: 'refused',
    rule: 'death-before-birth',
    words: 'That is after the date of death.',
  })
})

test('changing to a month without the day clears the day, and says so', () => {
  assert.deepEqual(editDate({ birth: '1952-03-31', death: '' }, 'birth', { field: 'month', value: 4 }, TODAY), {
    kind: 'accepted',
    stored: '1952-04',
    note: 'There is no April 31, so the day was cleared.',
  })
})

test('changing to a month that has the day keeps it, and says nothing', () => {
  assert.deepEqual(editDate({ birth: '1952-03-30', death: '' }, 'birth', { field: 'month', value: 4 }, TODAY), {
    kind: 'accepted',
    stored: '1952-04-30',
    note: null,
  })
})

test('a common year clears the 29th of February, and says so', () => {
  assert.deepEqual(editDate({ birth: '--02-29', death: '' }, 'birth', { field: 'year', value: 1951 }, TODAY), {
    kind: 'accepted',
    stored: '1951-02',
    note: 'There is no February 29 in 1951, so the day was cleared.',
  })
})

test('clearing the month clears the day, and says so', () => {
  assert.deepEqual(editDate({ birth: '1952-03-14', death: '' }, 'birth', { field: 'month', value: null }, TODAY), {
    kind: 'accepted',
    stored: '1952',
    note: 'The day was cleared with the month.',
  })
  assert.deepEqual(editDate({ birth: '1952-03', death: '' }, 'birth', { field: 'month', value: null }, TODAY), {
    kind: 'accepted',
    stored: '1952',
    note: null,
  })
})

test('the first choice saved in a legacy date replaces its text', () => {
  assert.deepEqual(editDate({ birth: '3:4:1980', death: '' }, 'birth', { field: 'month', value: 4 }, TODAY), {
    kind: 'accepted',
    stored: '--04',
    note: null,
  })
})

test('a choice that enters nothing leaves a legacy date as it was written', () => {
  // The fields of a legacy date stand empty, so clearing one of them enters
  // nothing, and must not be what erases the family's text.
  assert.deepEqual(editDate({ birth: '', death: 'circa 2011' }, 'death', { field: 'year', value: null }, TODAY), {
    kind: 'accepted',
    stored: 'circa 2011',
    note: null,
  })
})

test('a day with no month is refused', () => {
  const outcome = editDate({ birth: '1952', death: '' }, 'birth', { field: 'day', value: 14 }, TODAY)
  assert.equal(outcome.kind === 'refused' && outcome.rule, 'no-such-date')
})

// ── Words and years ─────────────────────────────────────────────

test('a date is said in words, only as far as it is recorded', () => {
  assert.equal(dateInWords('1952-03-14'), 'March 14, 1952')
  assert.equal(dateInWords('--03-14'), 'March 14')
  assert.equal(dateInWords('1952-03'), 'March 1952')
  assert.equal(dateInWords('--03'), 'March')
  assert.equal(dateInWords('1952'), '1952')
  assert.equal(dateInWords(''), '')
})

test('a legacy date is said as it was written', () => {
  assert.equal(dateInWords('3:4:1980'), '3:4:1980')
  assert.equal(dateInWords('circa 1952'), 'circa 1952')
})

test('the box shows the years however much of each date is recorded', () => {
  assert.equal(boxYears({ birth: '1952-03-14', death: '2011-03-03' }), '1952–2011')
  assert.equal(boxYears({ birth: '1952-03', death: '' }), '1952')
  assert.equal(boxYears({ birth: '1952', death: '--03-03' }), '1952')
})

test('the box shows nothing without a year of birth', () => {
  assert.equal(boxYears({ birth: '--03-14', death: '2011' }), '')
  assert.equal(boxYears({ birth: '', death: '2011-03-03' }), '')
  assert.equal(boxYears({ birth: '', death: '' }), '')
})

test('the box shows a legacy date as it was written', () => {
  assert.equal(boxYears({ birth: '3:4:1980', death: '' }), '3:4:1980')
  assert.equal(boxYears({ birth: '1930', death: 'circa 2001' }), '1930–circa 2001')
})

test('a list shows the years with the dash on whichever side is open', () => {
  assert.equal(listYears({ birth: '1952-03-14', death: '2011-03-03' }), '1952–2011')
  assert.equal(listYears({ birth: '1952-03-14', death: '' }), '1952–')
  assert.equal(listYears({ birth: '', death: '2011-03-03' }), '–2011')
  assert.equal(listYears({ birth: '--03-14', death: '2011' }), '–2011')
})

test('a list shows nothing when neither date has a year', () => {
  assert.equal(listYears({ birth: '--03-14', death: '' }), '')
  assert.equal(listYears({ birth: '', death: '' }), '')
})

test('a list shows a legacy date as it was written', () => {
  assert.equal(listYears({ birth: 'circa 1952', death: 'spring 2011' }), 'circa 1952–spring 2011')
})

test('months are named in English, January first', () => {
  assert.equal(MONTH_NAMES.length, 12)
  assert.equal(MONTH_NAMES[0], 'January')
  assert.equal(MONTH_NAMES[10], 'November')
})

test('a box is named the way it reads, its years said as born and died', () => {
  assert.equal(boxLabel({ name: 'Gus Nguyen', birth: '1952-03-14', death: '2011-03-03' }), 'Gus Nguyen, born 1952, died 2011')
  assert.equal(boxLabel({ name: 'Gus Nguyen', birth: '1952-03', death: '' }), 'Gus Nguyen, born 1952')
  assert.equal(boxLabel({ name: 'Gus Nguyen', birth: '', death: '' }), 'Gus Nguyen')
})

test("a box's name says a year of death the box itself has no room for", () => {
  assert.equal(boxLabel({ name: 'Greta', birth: '--03-14', death: '2011' }), 'Greta, died 2011')
})

test('a box says a legacy date as it was written', () => {
  assert.equal(boxLabel({ name: 'Greta', birth: 'circa 1930', death: '' }), 'Greta, born circa 1930')
})

test('a box for someone with no name is still named', () => {
  assert.equal(boxLabel({ name: '  ', birth: '1952', death: '' }), 'Someone unnamed, born 1952')
})

// ── What a typed blank holds, and when it is a choice ───────────

test('a blank keeps the digits typed and nothing else', () => {
  assert.equal(blankDigits('year', '19a8-8'), '1988')
  assert.equal(blankDigits('month', ' 0 3'), '03')
  assert.equal(blankDigits('day', '–'), '')
})

test('a month or a day holds two digits and a year four, so a slip of the thumb goes no further', () => {
  assert.equal(blankDigits('month', '123'), '12')
  assert.equal(blankDigits('day', '0715'), '07')
  assert.equal(blankDigits('year', '19985'), '1998')
})

test('a year is a choice at four digits, a month or a day at two, and an emptied blank clears its part', () => {
  assert.deepEqual(typedChange('year', '1988'), { field: 'year', value: 1988 })
  assert.deepEqual(typedChange('month', '03'), { field: 'month', value: 3 })
  assert.deepEqual(typedChange('day', '31'), { field: 'day', value: 31 })
  assert.deepEqual(typedChange('day', ''), { field: 'day', value: null })
  assert.deepEqual(typedChange('year', ''), { field: 'year', value: null })
})

test('anything shorter is half-typed and not a choice yet: "3" may be the start of "31"', () => {
  assert.equal(typedChange('year', '198'), null)
  assert.equal(typedChange('month', '1'), null)
  assert.equal(typedChange('day', '3'), null)
  assert.equal(typedChange('day', '0'), null)
})

test('a month or a day left holding one digit is that number; a year is never a choice short of four', () => {
  assert.deepEqual(typedChange('month', '1', true), { field: 'month', value: 1 })
  assert.deepEqual(typedChange('day', '3', true), { field: 'day', value: 3 })
  // A lone 0 left alone is a month 0, which the rules then refuse.
  assert.deepEqual(typedChange('month', '0', true), { field: 'month', value: 0 })
  assert.equal(typedChange('year', '198', true), null)
})
