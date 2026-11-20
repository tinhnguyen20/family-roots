import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pickerRows, stepActive, type PickablePerson } from './personChoices'
import { SEARCH_LIMIT } from './personSearch'

/** Pure: no graph, no React. `node --import tsx --test`. */
function person(id: string, name: string, nicknames: string[] = []): PickablePerson {
  return { id, name, nicknames, photoUrl: '' }
}

const ids = (people: PickablePerson[], query: string, limit?: number) =>
  pickerRows(people, query, limit).rows.map((row) => row.id)

test('with nothing typed, the first people are offered in tree order', () => {
  const people = [person('a', 'Ann'), person('b', 'Bob'), person('c', 'Cara')]
  assert.deepEqual(ids(people, ''), ['a', 'b', 'c'])
  assert.deepEqual(ids(people, '   '), ['a', 'b', 'c'])
})

test('with nothing typed, the list is capped and says how many there are', () => {
  const people = Array.from({ length: SEARCH_LIMIT + 5 }, (_, i) => person(`p${i}`, `Person ${i}`))
  const list = pickerRows(people, '')
  assert.equal(list.rows.length, SEARCH_LIMIT)
  assert.equal(list.total, SEARCH_LIMIT + 5)
})

test('with nothing typed, the unnamed are not offered or counted', () => {
  const list = pickerRows([person('a', 'Ann'), person('blank', '  '), person('c', 'Cara')], '')
  assert.deepEqual(
    list.rows.map((row) => row.id),
    ['a', 'c'],
  )
  assert.equal(list.total, 2)
})

test('a query is answered by the canvas search: ranked, marks folded, nicknames counted', () => {
  const people = [
    person('khai', 'Nguyễn Thị Minh Khai'),
    person('mai-b', 'Bảo Mai'),
    person('mai', 'Mai Trần'),
    person('grandma', 'Lan', ['Bà Nội']),
  ]
  // A word-prefix at the start ranks above one later in the name.
  assert.deepEqual(ids(people, 'mai'), ['mai', 'mai-b'])
  assert.deepEqual(ids(people, 'nguyen'), ['khai'])

  const [byNickname] = pickerRows(people, 'ba noi').rows
  assert.equal(byNickname.id, 'grandma')
  assert.equal(byNickname.matchedNickname, 'Bà Nội')
  assert.equal(byNickname.match, null)
})

test('a matched name carries the range to mark, as written', () => {
  const [row] = pickerRows([person('do', 'Đỗ Thanh Hà')], 'thanh').rows
  assert.deepEqual(row.match, [3, 8])
  assert.equal(row.approximate, false)
})

test('a close guess is offered, and flagged as one', () => {
  const [row] = pickerRows([person('t', 'Tyler')], 'tylor').rows
  assert.equal(row.id, 't')
  assert.equal(row.approximate, true)
})

test('a query that finds nobody offers nobody', () => {
  const list = pickerRows([person('a', 'Ann')], 'zzzz')
  assert.deepEqual(list.rows, [])
  assert.equal(list.total, 0)
})

test('stepActive wraps at both ends', () => {
  assert.equal(stepActive(0, 3, 1), 1)
  assert.equal(stepActive(2, 3, 1), 0)
  assert.equal(stepActive(0, 3, -1), 2)
})

test('stepActive from nowhere lands on the first row going down and the last going up', () => {
  assert.equal(stepActive(-1, 3, 1), 0)
  assert.equal(stepActive(-1, 3, -1), 2)
  // A cursor left past a list that shrank under it counts as nowhere.
  assert.equal(stepActive(7, 3, 1), 0)
})

test('stepActive in an empty list goes nowhere', () => {
  assert.equal(stepActive(0, 0, 1), -1)
})
