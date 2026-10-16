import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizePerson, type RawPerson } from './person'
import { SEARCH_LIMIT, foldName, searchPeople } from './personSearch'
import type { PersonNode } from './types'

/**
 * Pure: no graph, no React, no server. `node --import tsx --test`.
 *
 * The cast is a list of names rather than a family — nothing here asks how
 * anyone is related. Vietnamese names carry the interesting cases: the tone
 * marks a keyboard does not have, and đ, which no decomposition takes apart.
 */
function person(id: string, name: string, nicknames: string[] = []): PersonNode {
  return { id, name, nicknames, birth: '', death: '', notes: '', photoUrl: '', sex: '', x: 0, y: 0 }
}

const ids = (people: PersonNode[], query: string, limit?: number) =>
  searchPeople(people, query, limit).results.map((r) => r.id)

const CAST = [
  person('khai', 'Nguyễn Thị Minh Khai'),
  person('van-an', 'Nguyễn Văn An'),
  person('bao', 'Nguyen Bao'),
  person('do', 'Đỗ Thanh Hà'),
  person('huong', 'Hương Trần'),
  person('an', 'An'),
  person('ann', 'Ann'),
  person('anna', 'Anna'),
  person('annabel', 'Annabel'),
  person('unnamed', ''),
]

// ── Folding ─────────────────────────────────────────────────────

test('a name is matched without its diacritics, so "nguyen" finds "Nguyễn"', () => {
  assert.deepEqual(ids(CAST, 'nguyen'), ['bao', 'van-an', 'khai'])
})

test('a query typed with its diacritics finds the name it is spelled off', () => {
  assert.deepEqual(ids(CAST, 'Nguyễn Văn'), ['van-an'])
})

test('đ folds to d, which no Unicode decomposition does for it', () => {
  assert.deepEqual(ids(CAST, 'do'), ['do'])
  assert.equal(foldName('Đỗ'), 'do')
})

test('the horned vowels ơ and ư fold to o and u', () => {
  assert.deepEqual(ids(CAST, 'huong'), ['huong'])
  assert.equal(foldName('Hương'), 'huong')
})

test('every Vietnamese tone mark folds away', () => {
  for (const marked of ['à', 'á', 'ã', 'ả', 'ạ', 'â', 'ă', 'ậ', 'ắ']) {
    assert.equal(foldName(marked), 'a', `${marked} should fold to a`)
  }
})

test('case is ignored in both directions', () => {
  assert.deepEqual(ids(CAST, 'HƯƠNG'), ['huong'])
  assert.deepEqual(ids([person('x', 'kim')], 'Kim'), ['x'])
})

test('space around and inside the query is collapsed before anything is matched', () => {
  assert.deepEqual(ids(CAST, '  nguyễn   văn  '), ['van-an'])
})

test('space inside a name is collapsed too, so a query need not reproduce it', () => {
  assert.deepEqual(ids([person('x', '  Ana   Lucia  Reyes ')], 'ana lucia'), ['x'])
})

// ── Tiers and ranking ───────────────────────────────────────────

test('an empty query matches nobody, rather than everybody', () => {
  assert.deepEqual(searchPeople(CAST, ''), { results: [], total: 0 })
})

test('a query of only spaces matches nobody', () => {
  assert.deepEqual(searchPeople(CAST, '   '), { results: [], total: 0 })
})

test('a name equal to the query ranks above a name that merely starts with it', () => {
  assert.deepEqual(ids(CAST, 'ann'), ['ann', 'anna', 'annabel'])
})

test('a word that starts with the query ranks above a word that merely contains it', () => {
  const people = [person('mid', 'Roanne'), person('start', 'Anders')]
  assert.deepEqual(ids(people, 'an'), ['start', 'mid'])
})

test('a hit on the first word ranks above a hit on a later word', () => {
  const people = [person('late', 'Minh Thanh'), person('early', 'Thanh Minh')]
  assert.deepEqual(ids(people, 'thanh'), ['early', 'late'])
})

test('a match in the middle of a word is still a match', () => {
  assert.deepEqual(ids(CAST, 'uye'), ['bao', 'van-an', 'khai'])
})

test('between two names of the same tier the shorter one comes first', () => {
  assert.deepEqual(ids(CAST, 'an'), ['an', 'ann', 'anna', 'annabel', 'van-an', 'do', 'huong'])
})

test('two people with the same name both appear, in the order the tree records them', () => {
  const people = [person('first', 'Bob Smith'), person('second', 'Bob Smith')]
  assert.deepEqual(ids(people, 'bob'), ['first', 'second'])
})

test('the same query asked twice gives the same order', () => {
  assert.deepEqual(ids(CAST, 'an'), ids(CAST, 'an'))
})

test('a person is listed once even when the query occurs in their name twice', () => {
  assert.deepEqual(ids([person('x', 'Ana Ana')], 'ana'), ['x'])
})

test('a person nobody has named yet never matches', () => {
  assert.equal(searchPeople(CAST, 'a').results.some((r) => r.id === 'unnamed'), false)
  assert.deepEqual(ids([person('blank', '   ')], 'a'), [])
})

test('a query nobody matches gives no results and a total of zero', () => {
  assert.deepEqual(searchPeople(CAST, 'zzzzzz'), { results: [], total: 0 })
})

test('a query everybody matches is capped, and total says how many there were', () => {
  const crowd = Array.from({ length: 20 }, (_, i) => person(`p${i}`, `Ana ${i}`))
  const found = searchPeople(crowd, 'ana')
  assert.equal(found.results.length, SEARCH_LIMIT)
  assert.equal(found.total, 20)
})

test('the cap is applied after ranking, so the best match is never the one dropped', () => {
  const crowd = Array.from({ length: 20 }, (_, i) => person(`p${i}`, `Anastasia ${i}`))
  const best = person('best', 'Ana')
  const found = searchPeople([...crowd, best], 'ana', 3)
  assert.equal(found.results[0].id, 'best')
  assert.equal(found.total, 21)
})

// ── Typos ───────────────────────────────────────────────────────

test('a name one letter longer than the query is offered as a close match', () => {
  const found = searchPeople(CAST, 'anna')
  assert.deepEqual(found.results.map((r) => r.id), ['anna', 'annabel', 'ann'])
  assert.equal(found.results[2].tier, 'typo')
})

test('a one-letter slip in a four-letter query still finds the name', () => {
  const found = searchPeople([person('x', 'Nguyễn Văn An')], 'nguyn')
  assert.deepEqual(found.results.map((r) => r.id), ['x'])
  assert.equal(found.results[0].tier, 'typo')
  assert.equal(found.results[0].distance, 1)
})

test('a query of three characters or fewer never matches by edit distance', () => {
  assert.equal(searchPeople(CAST, 'anh').results.every((r) => r.tier !== 'typo'), true)
  assert.deepEqual(ids([person('x', 'Bob')], 'bib'), [])
})

test('a five-character query tolerates one edit and no more', () => {
  assert.deepEqual(ids([person('x', 'Thanh')], 'thanb'), ['x'])
  assert.deepEqual(ids([person('x', 'Thanh')], 'thabb'), [])
})

test('a seven-character query tolerates two edits and no more', () => {
  assert.deepEqual(ids([person('x', 'Annabel')], 'annabxx'), ['x'])
  assert.deepEqual(ids([person('x', 'Annabel')], 'annxxxx'), [])
})

test('a missing diacritic costs nothing, so the typo budget is spent on real typos', () => {
  const khai = [person('khai', 'Nguyễn Thị Minh Khai')]
  assert.equal(searchPeople(khai, 'nguyen').results[0].tier, 'wordPrefix')
  assert.equal(searchPeople(khai, 'nguyen').results[0].distance, 0)
  assert.equal(searchPeople(khai, 'nguyn').results[0].tier, 'typo')
})

test('every name that actually contains the query ranks above every close guess', () => {
  const people = [person('guess', 'Thanb'), person('real', 'Rothanh')]
  assert.deepEqual(ids(people, 'thanh'), ['real', 'guess'])
})

test('a closer guess ranks above a further one', () => {
  const people = [person('far', 'Annabxx'), person('near', 'Annabex')]
  assert.deepEqual(ids(people, 'annabel'), ['near', 'far'])
})

test('the tail of a name is free, so a query need only match its start', () => {
  assert.deepEqual(ids([person('x', 'Nguyễn Thị Minh Khai')], 'ngyen'), ['x'])
})

test('a close match carries no highlight range, because there is no honest one', () => {
  assert.equal(searchPeople([person('x', 'Thanh')], 'thanb').results[0].match, null)
})

// ── Offsets ─────────────────────────────────────────────────────

const sliceOf = (name: string, query: string) => {
  const found = searchPeople([person('x', name)], query).results[0]
  assert.ok(found.match, 'expected a highlight range')
  return name.slice(found.match[0], found.match[1])
}

test('the match range points into the name as it was typed, not its folded form', () => {
  assert.equal(sliceOf('Nguyễn Thị Minh Khai', 'nguyen'), 'Nguyễn')
})

test('a match after a diacritic is still pointed at the right characters', () => {
  assert.equal(sliceOf('Nguyễn Thị Minh', 'thi'), 'Thị')
})

test('an exact match is marked over the whole name', () => {
  assert.equal(sliceOf('Đỗ', 'do'), 'Đỗ')
})

test('an emoji in a name never has its halves split by a match range', () => {
  assert.equal(sliceOf('Bo🌸 Thanh', 'thanh'), 'Thanh')
})

// ── Nicknames ───────────────────────────────────────────────────

test('a person is found by a nickname they have no other name in common with', () => {
  const mai = person('mai', 'Nguyễn Thị Mai', ['Aunt Mai'])
  assert.deepEqual(ids([mai], 'aunt mai'), ['mai'])
})

test('a nickname match reports which nickname matched', () => {
  const mai = person('mai', 'Nguyễn Thị Mai', ['Aunt Mai'])
  const found = searchPeople([mai], 'aunt mai').results[0]
  assert.equal(found.matchedNickname, 'Aunt Mai')
  assert.equal(found.name, 'Nguyễn Thị Mai')
})

test('a nickname match carries no highlight range into the real name', () => {
  const mai = person('mai', 'Nguyễn Thị Mai', ['Aunt Mai'])
  assert.equal(searchPeople([mai], 'aunt mai').results[0].match, null)
})

test('a match on the real name reports no matched nickname, even when the person has some', () => {
  const mai = person('mai', 'Nguyễn Thị Mai', ['Aunt Mai'])
  const found = searchPeople([mai], 'nguyen').results[0]
  assert.equal(found.matchedNickname, null)
  assert.ok(found.match)
})

test('a tie between the real name and a nickname is won by the real name', () => {
  const alias = person('alias', 'Bao', ['Bao'])
  const found = searchPeople([alias], 'bao').results[0]
  assert.equal(found.tier, 'exact')
  assert.equal(found.matchedNickname, null)
})

test('a nickname is folded the same way a name is, diacritics and all', () => {
  const person1 = person('do', 'John Smith', ['Đỗ'])
  assert.deepEqual(ids([person1], 'do'), ['do'])
})

test('a nickname reaches word-prefix tier the same way a name does', () => {
  const person1 = person('x', 'John Smith', ['Nguyễn Văn An'])
  const found = searchPeople([person1], 'van').results[0]
  assert.equal(found.tier, 'wordPrefix')
  assert.equal(found.matchedNickname, 'Nguyễn Văn An')
})

test('a nickname is reached by edit distance the same way a name is', () => {
  const person1 = person('x', 'John Smith', ['Annabel'])
  const found = searchPeople([person1], 'annabxx').results[0]
  assert.equal(found.tier, 'typo')
  assert.equal(found.matchedNickname, 'Annabel')
})

test('the closer of two nicknames is the one reported as matched', () => {
  const person1 = person('x', 'John Smith', ['Annabex', 'Annabxx'])
  const found = searchPeople([person1], 'annabel').results[0]
  assert.equal(found.matchedNickname, 'Annabex')
})

test('a person with no nicknames still matches by name exactly as before', () => {
  assert.deepEqual(ids(CAST, 'nguyen'), ['bao', 'van-an', 'khai'])
})

test('an unnamed nickname (blank string) is never itself a match', () => {
  const person1 = person('x', 'John Smith', ['   '])
  assert.deepEqual(ids([person1], 'john'), ['x'])
  assert.equal(searchPeople([person1], '   ').results.length, 0)
})

/**
 * A person out of a persisted Y.Doc blob written before nicknames existed has no
 * `nicknames` key at all — 70 of the 71 people in a real tree's blob are this
 * shape. Searching one threw `undefined.map` mid-render, which unmounted the
 * whole editor to a white screen. Through the ingress boundary they are ordinary
 * people, which is the contract searchPeople is entitled to rely on.
 */
test('a person from a pre-nicknames blob is searchable, not a crash', () => {
  const fromBlob = {
    id: 'old',
    name: 'Nguyễn Văn An',
    birth: '',
    death: '',
    notes: '',
    photoUrl: '',
    x: 0,
    y: 0,
  } as RawPerson
  assert.deepEqual(ids([normalizePerson(fromBlob)], 'nguyen'), ['old'])
})
