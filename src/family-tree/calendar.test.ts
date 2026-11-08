/**
 * The Calendar view's reading of a tree: who has a birthday or an anniversary
 * in the year ahead, in what order, under which month, said in what words; and
 * who has no birthday recorded.
 *
 * Pure: people, a filter and a fixed today in, the list out. Every today here
 * is written out, never read. Weekdays were checked against `cal`.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendarOf, isLiving } from './calendar'
import type { CalendarDay } from './personDates'

/** Saturday, November 7, 2026: the day the spec was written, and the harness's fixed today. */
const TODAY: CalendarDay = { year: 2026, month: 11, day: 7 }

let nextId = 0
function person(name: string, birth = '', death = '') {
  nextId += 1
  return { id: `p${nextId}`, name, birth, death }
}

// ── Living ──────────────────────────────────────────────────────

test('someone with no date of death is living', () => {
  assert.equal(isLiving(person('Mai', '1952-03-14'), TODAY), true)
  assert.equal(isLiving(person('Mai'), TODAY), true)
})

test('any date of death recorded, of any shape, a legacy one included, means someone has died', () => {
  for (const death of ['2011', '2011-03', '2011-03-03', '--03', '--03-03', 'circa 2011', '3:4:2011']) {
    assert.equal(isLiving(person('Ông Bảy', '1940', death), TODAY), false, death)
  }
})

test('someone who would turn more than 110 this year is not living, death recorded or not', () => {
  assert.equal(isLiving(person('Turning 110', '1916-12-31'), TODAY), true)
  assert.equal(isLiving(person('Turning 111', '1915-01-01'), TODAY), false)
  assert.equal(isLiving(person('Turning 111', '1915'), TODAY), false)
})

test('the age that counts is the one turned on the next birthday, which may fall next year', () => {
  // 110 last January, so 111 on the January 5 the list shows.
  assert.equal(isLiving(person('Cụ Hai', '1916-01-05'), TODAY), false)
  assert.equal(isLiving(person('Turning 110 today', '1916-11-07'), TODAY), true)
  // With no day of birth there is no next birthday: the age turned this year.
  assert.equal(isLiving(person('Turning 110', '1916-01'), TODAY), true)
})

test('someone with no year of birth is living unless a death is recorded', () => {
  for (const birth of ['', '--03-14', '--03', '3:4:1980']) {
    assert.equal(isLiving(person('Lan', birth), TODAY), true, birth)
  }
})

// ── The list ────────────────────────────────────────────────────

test("a living person's birthday today is the first row, under this month, saying how old they turn", () => {
  const mai = person('Mai', '1952-11-07')
  const { months } = calendarOf([mai], TODAY, 'living')

  assert.equal(months.length, 1)
  assert.equal(months[0].heading, 'November')
  const [row] = months[0].occasions
  assert.equal(row.personId, mai.id)
  assert.equal(row.name, 'Mai')
  assert.equal(row.kind, 'birthday')
  assert.equal(row.mark, '🎂')
  assert.deepEqual(row.date, { year: 2026, month: 11, day: 7 })
  assert.equal(row.weekday, 'Sat')
  assert.equal(row.living, true)
  assert.equal(row.age, 74)
  assert.equal(row.daysAway, 0)
  assert.equal(row.soon, 'today')
  assert.equal(row.detail, 'turns 74')
})

/** Each month's heading and the names under it, in order: what the list reads as. */
function outline(months: ReturnType<typeof calendarOf>['months']) {
  return months.map((m) => [
    m.heading,
    m.occasions.map((o) => `${o.name} ${o.date.year}-${o.date.month}-${o.date.day}`),
  ])
}

test('the list runs from today to the day before today next year, months in order, the next year named', () => {
  const people = [
    person('Yesterday', '--11-06'),
    person('January', '--01-15'),
    person('Today', '--11-07'),
    person('December', '--12-25'),
    person('Later this month', '--11-30'),
    person('October', '--10-01'),
  ]
  const { months } = calendarOf(people, TODAY, 'living')

  assert.deepEqual(outline(months), [
    ['November', ['Today 2026-11-7', 'Later this month 2026-11-30']],
    ['December', ['December 2026-12-25']],
    ['January 2027', ['January 2027-1-15']],
    ['October 2027', ['October 2027-10-1']],
    ['November 2027', ['Yesterday 2027-11-6']],
  ])
})

test('Everyone adds the birthday of someone who has died, born in a year, and the anniversary of their death', () => {
  const ongBay = person('Ông Bảy', '1940-01-06', '2011-03-03')
  const rows = calendarOf([ongBay], TODAY, 'everyone').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.kind, r.mark, r.date, r.weekday, r.living, r.age, r.yearsSinceDeath, r.detail]),
    [
      // No age for someone not here to turn it.
      ['birthday', '🎂', { year: 2027, month: 1, day: 6 }, 'Wed', false, null, null, 'born 1940'],
      // The dove with the emoji presentation selector, so every platform draws the picture.
      [
        'anniversary',
        '\u{1F54A}\u{FE0F}',
        { year: 2027, month: 3, day: 3 },
        'Wed',
        false,
        null,
        16,
        'died 2011 · 16 years',
      ],
    ],
  )
})

test("a day's birthdays come before its anniversaries, each in order of name, then of id", () => {
  const people = [
    { id: 'z', name: 'An', birth: '', death: '2011-12-01' },
    { id: 'y', name: 'Lan', birth: '--12-01', death: '' },
    { id: 'b', name: 'Bình', birth: '--12-01', death: '' },
    { id: 'x', name: 'Ánh', birth: '--12-01', death: '' },
    { id: 'a', name: 'Bình', birth: '--12-01', death: '' },
  ]
  const rows = calendarOf(people, TODAY, 'everyone').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.kind, r.name, r.personId]),
    [
      ['birthday', 'Ánh', 'x'],
      ['birthday', 'Bình', 'a'],
      ['birthday', 'Bình', 'b'],
      ['birthday', 'Lan', 'y'],
      ['anniversary', 'An', 'z'],
    ],
  )
})

test('an anniversary comes only from a whole date of death', () => {
  const people = ['', '2011', '--03', '2011-03', '--03-03', 'circa 2011', '3:3:2011'].map((death) =>
    person(`Died ${death}`, '', death),
  )
  const whole = person('Bà Tư', '', '2011-03-03')
  const rows = calendarOf([...people, whole], TODAY, 'everyone').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.kind, r.name]),
    [['anniversary', 'Bà Tư']],
  )
})

test('the first anniversary says one year', () => {
  const rows = calendarOf([person('Chú Ba', '', '2025-12-01')], TODAY, 'everyone').months.flatMap((m) => m.occasions)
  assert.equal(rows[0].detail, 'died 2025 · 1 year')
})

test('nobody is listed turning more than 110, even having turned 110 this year', () => {
  const cuHai = person('Cụ Hai', '1916-01-05')
  const living = calendarOf([cuHai], TODAY, 'living')
  assert.deepEqual(living.months, [])
  assert.equal(living.noBirthday, null)

  const rows = calendarOf([cuHai], TODAY, 'everyone').months.flatMap((m) => m.occasions)
  assert.deepEqual(
    rows.map((r) => [r.date, r.living, r.age, r.detail]),
    [[{ year: 2027, month: 1, day: 5 }, false, null, 'born 1916']],
  )
})

test('nobody turns 0: a birthday on the day of birth, or on a day still to come, says no age', () => {
  const people = [person('Bé Na', '2026-11-07'), person('Not born yet', '2027-01-01')]
  const rows = calendarOf(people, TODAY, 'living').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.name, r.age, r.detail, r.sentence]),
    [
      ['Bé Na', null, '', 'Bé Na’s birthday, Saturday, November 7, today.'],
      ['Not born yet', null, '', 'Not born yet’s birthday, Friday, January 1.'],
    ],
  )
})

test('a death today, or on a day still to come, has no anniversary in the year ahead', () => {
  const people = [
    person('Died today', '', '2026-11-07'),
    person('Not yet', '', '2027-01-01'),
    person('A year ago today', '', '2025-11-07'),
  ]
  const rows = calendarOf(people, TODAY, 'everyone').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.name, r.soon, r.detail]),
    [['A year ago today', 'today', 'died 2025 · 1 year']],
  )
})

test('a leap-day birth and a leap-day death are listed on the 28th in a year with no 29th, and say so', () => {
  const people = [person('Lan', '1996-02-29'), person('Bà Năm', '1920-05-01', '2012-02-29')]
  const rows = calendarOf(people, TODAY, 'everyone').months.flatMap((m) => m.occasions)
  const feb = rows.filter((r) => r.date.month === 2)

  assert.deepEqual(
    feb.map((r) => [r.kind, r.name, r.date, r.weekday, r.leapDayMoved, r.leapDay, r.detail]),
    [
      ['birthday', 'Lan', { year: 2027, month: 2, day: 28 }, 'Sun', true, 'leap day', 'turns 31'],
      ['anniversary', 'Bà Năm', { year: 2027, month: 2, day: 28 }, 'Sun', true, 'leap day', 'died 2012 · 15 years'],
    ],
  )
})

test('in a leap year they are listed on the 29th itself, with nothing to explain', () => {
  const people = [person('Lan', '1996-02-29'), person('Bà Năm', '1920-05-01', '2012-02-29')]
  const nextYear = { year: 2027, month: 11, day: 7 }
  const rows = calendarOf(people, nextYear, 'everyone').months.flatMap((m) => m.occasions)
  const feb = rows.filter((r) => r.date.month === 2)

  assert.deepEqual(
    feb.map((r) => [r.kind, r.name, r.date, r.weekday, r.leapDayMoved, r.leapDay, r.detail]),
    [
      ['birthday', 'Lan', { year: 2028, month: 2, day: 29 }, 'Tue', false, null, 'turns 32'],
      ['anniversary', 'Bà Năm', { year: 2028, month: 2, day: 29 }, 'Tue', false, null, 'died 2012 · 16 years'],
    ],
  )
})

test('a leap-day birthday is today on the 28th of a common February, and each birthday falls once from a 29th', () => {
  const lan = person('Lan', '--02-29')
  const onThe28th = calendarOf([lan], { year: 2027, month: 2, day: 28 }, 'living').months
  assert.deepEqual(
    onThe28th.map((m) => [m.heading, m.occasions.map((o) => [o.date, o.soon])]),
    [['February', [[{ year: 2027, month: 2, day: 28 }, 'today']]]],
  )

  // On a 29th of February the year ahead ends on the 28th next year, so the
  // 28th falls last and the 29th first, each once.
  const theDayBefore = person('Hoa', '--02-28')
  const onThe29th = calendarOf([lan, theDayBefore], { year: 2028, month: 2, day: 29 }, 'living').months
  assert.deepEqual(
    onThe29th.map((m) => [m.heading, m.occasions.map((o) => [o.name, o.date])]),
    [
      ['February', [['Lan', { year: 2028, month: 2, day: 29 }]]],
      ['February 2029', [['Hoa', { year: 2029, month: 2, day: 28 }]]],
    ],
  )
})

test('a birthday with no year of birth says no age, living or not', () => {
  const people = [person('Hoa', '--12-01'), person('Ông Tám', '--12-02', '1990')]
  const rows = calendarOf(people, TODAY, 'everyone').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.name, r.living, r.age, r.detail]),
    [
      ['Hoa', true, null, ''],
      ['Ông Tám', false, null, ''],
    ],
  )
})

test('each row reads as one sentence: whose day, which kind, the date, and the age or years', () => {
  const people = [
    person('Mai', '1952-11-07'),
    person('Hoa', '--11-09'),
    person('Ông Bảy', '1940-01-06', '2011-03-03'),
    person('Lan', '1996-02-29'),
    person('Bà Năm', '', '2012-02-29'),
    person('Chú Ba', '', '2010-11-10'),
  ]
  const sentences = calendarOf(people, TODAY, 'everyone')
    .months.flatMap((m) => m.occasions)
    .map((o) => o.sentence)

  assert.deepEqual(sentences, [
    'Mai’s birthday, Saturday, November 7, today, turns 74.',
    'Hoa’s birthday, Monday, November 9, in 2 days.',
    'The anniversary of Chú Ba’s death, Tuesday, November 10, in 3 days, 16 years since 2010.',
    'Ông Bảy’s birthday, Wednesday, January 6, born 1940.',
    'Lan’s birthday, Sunday, February 28, turns 31, a leap-day birthday.',
    'The anniversary of Bà Năm’s death, Sunday, February 28, 15 years since 2012, a leap-day anniversary.',
    'The anniversary of Ông Bảy’s death, Wednesday, March 3, 16 years since 2011.',
  ])
})

test('someone unnamed is listed the way the editor names them in a sentence', () => {
  const { months, noBirthday } = calendarOf([person('  ', '--11-07'), person('')], TODAY, 'living')
  assert.equal(months[0].occasions[0].name, 'this person')
  assert.equal(months[0].occasions[0].sentence, 'This person’s birthday, Saturday, November 7, today.')
  assert.deepEqual(
    noBirthday?.people.map((p) => p.name),
    ['this person'],
  )
})

// ── Who is listed ───────────────────────────────────────────────

/** A tree with someone of every kind the filter tells apart. */
function mixedTree() {
  return [
    person('Mai', '1952-11-07'),
    person('Lan', '1980'),
    person('Ông Bảy', '1940-01-06', '2011-03-03'),
    person('Bà Tư', '', '2011'),
    person('Cụ Cả', '1890-05-01'),
    person('Cụ Cố', '1880'),
  ]
}

test('under Living, nobody who has died or would turn over 110 is in either list, and there are no anniversaries', () => {
  const { months, noBirthday } = calendarOf(mixedTree(), TODAY, 'living')

  assert.deepEqual(
    months.flatMap((m) => m.occasions).map((o) => [o.kind, o.name]),
    [['birthday', 'Mai']],
  )
  assert.equal(noBirthday?.heading, '1 person with no birthday recorded')
  assert.deepEqual(
    noBirthday?.people.map((p) => p.name),
    ['Lan'],
  )
})

test('under Everyone, every person in the tree is in the view, by a birthday or among those with none', () => {
  const people = mixedTree()
  const { months, noBirthday } = calendarOf(people, TODAY, 'everyone')

  assert.deepEqual(
    months.flatMap((m) => m.occasions).map((o) => [o.kind, o.name, o.detail]),
    [
      ['birthday', 'Mai', 'turns 74'],
      ['birthday', 'Ông Bảy', 'born 1940'],
      ['anniversary', 'Ông Bảy', 'died 2011 · 16 years'],
      ['birthday', 'Cụ Cả', 'born 1890'],
    ],
  )
  assert.equal(noBirthday?.heading, '3 people with no birthday recorded')
  assert.deepEqual(
    noBirthday?.people.map((p) => p.name),
    ['Bà Tư', 'Cụ Cố', 'Lan'],
  )

  const inView = new Set([
    ...months.flatMap((m) => m.occasions.map((o) => o.personId)),
    ...noBirthday!.people.map((p) => p.id),
  ])
  assert.deepEqual(
    people.filter((p) => !inView.has(p.id)),
    [],
  )
})

test('a year alone, a month alone, a year and month, or a legacy birth is no birthday recorded', () => {
  const people = [
    person('Year', '1952'),
    person('Month', '--03'),
    person('Year and month', '1952-03'),
    person('Legacy', '3:4:1980'),
    person('Nothing', ''),
    person('Birthday', '--03-14'),
  ]
  const { months, noBirthday } = calendarOf(people, TODAY, 'everyone')

  assert.deepEqual(
    months.flatMap((m) => m.occasions).map((o) => o.name),
    ['Birthday'],
  )
  assert.deepEqual(
    noBirthday?.people.map((p) => p.name),
    ['Legacy', 'Month', 'Nothing', 'Year', 'Year and month'],
  )
})

test('with everyone listed by a birthday, there is no list of people with none', () => {
  assert.equal(calendarOf([person('Mai', '--11-07')], TODAY, 'living').noBirthday, null)
})

// ── Nothing to show ─────────────────────────────────────────────

test('with nothing to list, a sentence says so, and says where a birthday is recorded', () => {
  const people = [person('Lan', '1980'), person('Ông Bảy', '--01-06', '2011')]

  const living = calendarOf(people, TODAY, 'living')
  assert.deepEqual(living.months, [])
  assert.deepEqual(living.nothingToList, {
    said: 'No birthdays of living people recorded yet.',
    howToStart: 'A birthday is recorded in a person’s entry, after “Born”.',
  })
  // Those with no birthday are still there to be filled in.
  assert.equal(living.noBirthday?.heading, '1 person with no birthday recorded')

  const nobody = calendarOf([], TODAY, 'everyone')
  assert.deepEqual(nobody.nothingToList, {
    said: 'No birthdays or anniversaries recorded yet.',
    howToStart: 'A birthday is recorded in a person’s entry, after “Born”.',
  })
  assert.equal(nobody.noBirthday, null)
})

test('with something to list, there is no such sentence', () => {
  assert.equal(calendarOf([person('Mai', '--11-07')], TODAY, 'living').nothingToList, null)
})

test('rows in the coming week say today, tomorrow or in N days, and nothing after that', () => {
  const people = [
    person('A', '--11-07'),
    person('B', '--11-08'),
    person('C', '--11-09'),
    person('D', '--11-13'),
    person('E', '--11-14'),
    person('F', '--11-06'),
  ]
  const rows = calendarOf(people, TODAY, 'living').months.flatMap((m) => m.occasions)

  assert.deepEqual(
    rows.map((r) => [r.name, r.daysAway, r.soon]),
    [
      ['A', 0, 'today'],
      ['B', 1, 'tomorrow'],
      ['C', 2, 'in 2 days'],
      ['D', 6, 'in 6 days'],
      ['E', 7, null],
      ['F', 364, null],
    ],
  )
})
