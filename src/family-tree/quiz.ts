import { nameInSentence } from './candidacy'
import { asTheyStand, familyOfChild, inWords } from './families'
import type { FamilyGraph } from './familyGraph'
import { can, type Role } from './permissions'
import { editDate, listYears, readDate, type CalendarDay, type DateChange } from './personDates'
import type { PickablePerson } from './personChoices'
import { sexOf, type Sex } from './sex'
import type { Marks } from './types'

/** What the quiz is asked against: the newest of each, every time. */
export interface QuizSetting {
  graph: FamilyGraph
  marks: Marks
  role: Role
  today: CalendarDay
}

/** A person as the quiz shows them: their portrait slot and their name as the tree writes it. */
export interface QuizPerson {
  id: string
  name: string
  photoUrl: string
}

/**
 * One date as its blanks, in the order they are shown: MM / DD / YYYY, each
 * '' when that part is not recorded. A legacy date, written before dates had
 * fields, is its text as written, over empty blanks.
 */
export interface DateBlanks {
  /** The date as it would be saved. */
  stored: string
  month: string
  day: string
  year: string
  legacy: string | null
}

/** One person on page 2 or 3: their birthday blanks and the 🕊️. */
export interface DateRow {
  person: QuizPerson
  /** What the tree held when the page was drawn. A save writes only what differs from it. */
  drawn: { birth: string; death: string }
  birth: DateBlanks
  /** The 🕊️ is pressed: the date-of-death line is shown. */
  died: boolean
  /** The date of death's blanks, shown while the 🕊️ is pressed. */
  death: DateBlanks
  /** The line under the row, about one blank, or null. */
  said: Said | null
}

/** What the line under a date row says, and which blank it is about. */
export interface Said {
  which: 'birth' | 'death'
  field: DateChange['field']
  /** The date module's own sentence: why a change was refused, or that the day was cleared. */
  words: string
  /** A refusal marks its blank, and the blank goes back to what the row holds. A note does not. */
  refused: boolean
}

/** People shown under whose they are: "Lan's parents", "Hoa's children". */
export interface RowGroup {
  heading: string
  rows: DateRow[]
}

/** Cousins shown under the aunt or uncle they come through: "Hoa's children". */
export interface CousinGroup {
  heading: string
  cousins: QuizPerson[]
}

export type Step =
  | { kind: 'name'; page: 1; pages: number; question: string; yours: QuizPerson | null }
  | { kind: 'parents'; page: 2; pages: number; question: string; parents: QuizPerson[] }
  | { kind: 'grandparents'; page: 2; pages: number; question: string; groups: RowGroup[] }
  | { kind: 'children'; page: 3; pages: number; question: string; rows: DateRow[] }
  | { kind: 'cousins'; page: 3; pages: number; question: string; groups: CousinGroup[]; chosen: string[] }
  | { kind: 'cousin'; page: 3; pages: number; question: string; row: DateRow; place: number; of: number }
  | { kind: 'end'; personId: string | null; openEntry: boolean }

export type Answer =
  | { kind: 'me'; personId: string }
  | { kind: 'taken'; personId: string }
  | { kind: 'notMe' }
  | { kind: 'notInTree' }
  | { kind: 'yes' }
  | { kind: 'notQuite' }
  | { kind: 'skip' }
  | { kind: 'noneOfThem' }
  | { kind: 'skipToTree' }
  | { kind: 'back' }

export interface Quiz {
  readonly step: Step
  readonly person: string | null
  /** People found marked by another account during the quiz, by a 409 on "That's me". */
  readonly taken: readonly string[]
  /** The cousins chosen on page 3b, as they were shown, for their birthdays one at a time. */
  readonly cousins: readonly string[]
  /** The steps answered on the way here, oldest first, for Back to draw again. */
  readonly trail: readonly Stage[]
}

/** A step as Back remembers it: which one, not what it showed, since Back draws it again. */
type Stage =
  | { kind: 'name' }
  | { kind: 'parents' }
  | { kind: 'grandparents' }
  | { kind: 'page3'; chosen: readonly string[] }
  | { kind: 'cousin'; index: number }

/** One person update a confirmed page makes: only the dates changed on it. */
export interface QuizWrite {
  personId: string
  patch: { birth?: string; death?: string }
}

export interface Move {
  quiz: Quiz
  /** What to send, in this order: nothing but for "Yes, that's right" on a page of dates. */
  writes: QuizWrite[]
}

/** What is in one blank of a date row, as typed. */
export interface Blank {
  personId: string
  which: 'birth' | 'death'
  field: DateChange['field']
  typed: string
}

/** Who page 1 may offer, for the picker: its people, and the line under each. */
export interface NameChoices {
  people: PickablePerson[]
  describe: (personId: string) => string
}

export function nameChoices(quiz: Quiz, setting: QuizSetting): NameChoices {
  const taken = new Set([...setting.marks.taken, ...quiz.taken])
  const people = setting.graph
    .people()
    .filter((person) => !taken.has(person.id))
    .map(({ id, name, nicknames, photoUrl }) => ({ id, name, nicknames, photoUrl }))
  return { people, describe: (personId) => introduce(setting.graph, personId) }
}

/**
 * The line under a name on page 1: their years and whose child they are, "1988– ·
 * child of Hoa and Dung", the parents named as they stand. What is not
 * recorded is not said.
 */
function introduce(graph: FamilyGraph, personId: string): string {
  const person = graph.person(personId)
  if (!person) return ''
  const parents = familyOfChild(graph, personId)?.parents ?? []
  const names = parents.map((id) => nameInSentence(graph.person(id)?.name ?? ''))
  return [listYears(person), names.length > 0 ? `child of ${inWords(names)}` : '']
    .filter((part) => part !== '')
    .join(' · ')
}

const pagesFor = (setting: QuizSetting) => (can(setting.role, 'editPerson') ? 3 : 1)

export function startQuiz(setting: QuizSetting): Quiz {
  const mine = setting.marks.mine
  const person = mine !== null && setting.graph.person(mine) ? mine : null
  return { step: nameStep(person, setting), person, taken: [], cousins: [], trail: [] }
}

function nameStep(person: string | null, setting: QuizSetting): Step {
  const yours = person === null ? null : shown(setting.graph, person)
  const question = yours ? `You're ${nameInSentence(yours.name)}` : "What's your name?"
  return { kind: 'name', page: 1, pages: pagesFor(setting), question, yours }
}

/** One parent asked about alone, by the sex the tree records for them. */
const PARENT_WORD: Record<Sex, string> = { '': 'parent', female: 'mother', male: 'father' }

/** A person's row, as the tree has them now. */
function drawRow(graph: FamilyGraph, person: QuizPerson): DateRow {
  const { birth, death } = graph.person(person.id) ?? { birth: '', death: '' }
  return {
    person,
    drawn: { birth, death },
    birth: blanksOf(birth),
    died: death !== '',
    death: blanksOf(death),
    said: null,
  }
}

function blanksOf(stored: string): DateBlanks {
  const read = readDate(stored)
  if (read.kind === 'legacy') return { stored, month: '', day: '', year: '', legacy: read.text }
  const { year, month, day } = read.parts
  const two = (n: number | null) => (n === null ? '' : String(n).padStart(2, '0'))
  return { stored, month: two(month), day: two(day), year: year === null ? '' : String(year), legacy: null }
}

function people(graph: FamilyGraph, ids: string[]): QuizPerson[] {
  return ids.map((id) => shown(graph, id)).filter((person) => person !== null)
}

function shown(graph: FamilyGraph, personId: string): QuizPerson | null {
  const person = graph.person(personId)
  return person ? { id: person.id, name: person.name, photoUrl: person.photoUrl } : null
}

export function answer(asked: Quiz, setting: QuizSetting, given: Answer): Move {
  const quiz = settle(asked, setting)
  if (given.kind === 'back') return { quiz: back(quiz, setting), writes: [] }
  const writes = given.kind === 'yes' ? writesOf(rowsOn(quiz.step)) : []
  const moved = next(quiz, setting, given)
  const left = stageOf(quiz.step)
  const now = stageOf(moved.step)
  const onwards = left !== null && now !== null && !sameStage(left, now)
  return { quiz: onwards ? { ...moved, trail: [...quiz.trail, left] } : moved, writes }
}

function next(quiz: Quiz, setting: QuizSetting, given: Answer): Quiz {
  const { step } = quiz
  if (given.kind === 'skipToTree') return end(quiz)
  switch (step.kind) {
    case 'name':
      if (given.kind === 'me') return toPage2({ ...quiz, person: given.personId }, setting)
      if (given.kind === 'taken') return { ...quiz, taken: [...quiz.taken, given.personId] }
      if (given.kind === 'notInTree') return end({ ...quiz, person: null })
      if (given.kind === 'notMe') return { ...quiz, person: null, step: nameStep(null, setting) }
      if (given.kind === 'skip') return quiz.person === null ? end(quiz) : toPage2(quiz, setting)
      return quiz
    case 'parents':
      if (given.kind === 'yes') return firstOf(quiz, setting, [{ kind: 'grandparents' }, PAGE_3])
      return firstOf(quiz, setting, [PAGE_3])
    case 'grandparents':
      return firstOf(quiz, setting, [PAGE_3])
    case 'children':
      return end(quiz)
    case 'cousins':
      if (given.kind !== 'yes') return end(quiz)
      return firstOf({ ...quiz, cousins: step.chosen }, setting, [{ kind: 'cousin', index: 0 }])
    case 'cousin':
      return firstOf(quiz, setting, [{ kind: 'cousin', index: step.place }])
    case 'end':
      return quiz
  }
}

const PAGE_3: Stage = { kind: 'page3', chosen: [] }

/** Page 2 for someone who has said who they are, if they may change dates at all. */
function toPage2(quiz: Quiz, setting: QuizSetting): Quiz {
  if (!can(setting.role, 'editPerson')) return end(quiz)
  return firstOf(quiz, setting, [{ kind: 'parents' }, PAGE_3])
}

/** The first of these steps with anybody to show, or the end. */
function firstOf(quiz: Quiz, setting: QuizSetting, stages: Stage[]): Quiz {
  for (const stage of stages) {
    const step = draw(stage, quiz, setting)
    if (step !== null) return { ...quiz, step }
  }
  return end(quiz)
}

/** Back: the step before, drawn again as the tree now has it. Steps with nobody left are passed over. */
function back(quiz: Quiz, setting: QuizSetting): Quiz {
  if (quiz.step.kind === 'end') return quiz
  const trail = [...quiz.trail]
  for (let stage = trail.pop(); stage !== undefined; stage = trail.pop()) {
    const step = draw(stage, quiz, setting)
    if (step !== null) return { ...quiz, step, trail }
  }
  return quiz
}

function stageOf(step: Step): Stage | null {
  switch (step.kind) {
    case 'name':
    case 'parents':
    case 'grandparents':
      return { kind: step.kind }
    case 'children':
      return PAGE_3
    case 'cousins':
      return { kind: 'page3', chosen: step.chosen }
    case 'cousin':
      return { kind: 'cousin', index: step.place - 1 }
    case 'end':
      return null
  }
}

function sameStage(a: Stage, b: Stage): boolean {
  if (a.kind === 'cousin' && b.kind === 'cousin') return a.index === b.index
  return a.kind === b.kind
}

/** A step, drawn as the tree has it now, or null when it would show nobody. */
function draw(stage: Stage, quiz: Quiz, setting: QuizSetting): Step | null {
  const { graph } = setting
  const person = quiz.person
  if (stage.kind === 'name') return nameStep(person, setting)
  if (person === null) return null
  const pages = pagesFor(setting)

  switch (stage.kind) {
    case 'parents': {
      const parents = people(graph, asTheyStand(graph, graph.parentsOf(person)))
      if (parents.length === 0) return null
      return { kind: 'parents', page: 2, pages, question: parentsQuestion(graph, parents), parents }
    }
    case 'grandparents': {
      const groups = asTheyStand(graph, graph.parentsOf(person))
        .map((parent) => ({
          heading: `${possessive(graph, parent)} parents`,
          rows: people(graph, asTheyStand(graph, graph.parentsOf(parent))).map((p) => drawRow(graph, p)),
        }))
        .filter((group) => group.rows.length > 0)
      if (groups.length === 0) return null
      return { kind: 'grandparents', page: 2, pages, question: "Are these your grandparents' birthdays?", groups }
    }
    case 'page3': {
      const rows = people(graph, asTheyStand(graph, graph.childrenOf(person))).map((child) => drawRow(graph, child))
      if (rows.length > 0) return { kind: 'children', page: 3, pages, question: "Are these your children's birthdays?", rows }
      const groups = cousinGroupsOf(graph, person)
      if (groups.length === 0) return null
      const shownIds = new Set(groups.flatMap((group) => group.cousins.map((cousin) => cousin.id)))
      const chosen = stage.chosen.filter((id) => shownIds.has(id))
      return { kind: 'cousins', page: 3, pages, question: 'Which of these cousins do you know well?', groups, chosen }
    }
    case 'cousin': {
      const id = quiz.cousins[stage.index]
      const cousin = id === undefined ? null : shown(graph, id)
      if (cousin === null) return null
      const question = `Is this ${possessive(graph, cousin.id)} birthday?`
      const row = drawRow(graph, cousin)
      return { kind: 'cousin', page: 3, pages, question, row, place: stage.index + 1, of: quiz.cousins.length }
    }
  }
}

/**
 * The quiz against a newer graph. A page's people are drawn once, on entering
 * it, and are not drawn again because the tree changed; but someone no longer
 * in the tree drops out, with anything typed for them, and a page left with
 * nobody on it moves on as Skip would. If the member's own person is gone the
 * quiz ends with nobody to frame.
 *
 * Hands back the very quiz it was given when nothing it shows has gone, so a
 * caller can ask on every render and keep the answer only when it differs.
 * Every other function here settles first, so a caller that never asks is
 * still never handed someone who is gone.
 */
export function settle(quiz: Quiz, setting: QuizSetting): Quiz {
  const { graph } = setting
  const { step } = quiz
  if (step.kind === 'end') return quiz
  if (quiz.person !== null && !graph.person(quiz.person)) return end({ ...quiz, person: null })

  const here = (id: string) => graph.person(id) !== undefined
  const moveOn = (settled: Quiz) => next(settled, setting, { kind: 'skip' })

  switch (step.kind) {
    case 'name':
      return quiz
    case 'parents': {
      const parents = step.parents.filter((parent) => here(parent.id))
      if (parents.length === step.parents.length) return quiz
      if (parents.length === 0) return moveOn(quiz)
      return { ...quiz, step: { ...step, parents, question: parentsQuestion(graph, parents) } }
    }
    case 'grandparents': {
      if (rowsOn(step).every((row) => here(row.person.id))) return quiz
      const groups = step.groups
        .map((group) => ({ ...group, rows: group.rows.filter((row) => here(row.person.id)) }))
        .filter((group) => group.rows.length > 0)
      const settled = { ...quiz, step: { ...step, groups } }
      return groups.length === 0 ? moveOn(settled) : settled
    }
    case 'children': {
      const rows = step.rows.filter((row) => here(row.person.id))
      if (rows.length === step.rows.length) return quiz
      const settled = { ...quiz, step: { ...step, rows } }
      return rows.length === 0 ? moveOn(settled) : settled
    }
    case 'cousins': {
      const offered = step.groups.flatMap((group) => group.cousins)
      if (offered.every((cousin) => here(cousin.id))) return quiz
      const groups = step.groups
        .map((group) => ({ ...group, cousins: group.cousins.filter((cousin) => here(cousin.id)) }))
        .filter((group) => group.cousins.length > 0)
      const settled = { ...quiz, step: { ...step, groups, chosen: step.chosen.filter(here) } }
      return groups.length === 0 ? moveOn(settled) : settled
    }
    case 'cousin': {
      const cousins = quiz.cousins.filter(here)
      if (cousins.length === quiz.cousins.length) return quiz
      const current = step.row.person.id
      if (here(current)) {
        const place = cousins.indexOf(current) + 1
        return { ...quiz, cousins, step: { ...step, place, of: cousins.length } }
      }
      // The next still here after the one who went, in the order chosen.
      const after = quiz.cousins.slice(quiz.cousins.indexOf(current) + 1).filter(here)
      const index = after.length === 0 ? cousins.length : cousins.indexOf(after[0])
      return firstOf({ ...quiz, cousins }, setting, [{ kind: 'cousin', index }])
    }
  }
}

/** The date rows on a step, in the order shown. */
function rowsOn(step: Step): DateRow[] {
  if (step.kind === 'grandparents') return step.groups.flatMap((group) => group.rows)
  if (step.kind === 'children') return step.rows
  if (step.kind === 'cousin') return [step.row]
  return []
}

/** A step with each of its date rows passed through `change`. */
function withRows(step: Step, change: (row: DateRow) => DateRow): Step {
  if (step.kind === 'grandparents') {
    return { ...step, groups: step.groups.map((group) => ({ ...group, rows: group.rows.map(change) })) }
  }
  if (step.kind === 'children') return { ...step, rows: step.rows.map(change) }
  if (step.kind === 'cousin') return { ...step, row: change(step.row) }
  return step
}

function writesOf(rows: DateRow[]): QuizWrite[] {
  const writes: QuizWrite[] = []
  for (const row of rows) {
    const patch: QuizWrite['patch'] = {}
    if (row.birth.stored !== row.drawn.birth) patch.birth = row.birth.stored
    const death = row.died ? row.death.stored : ''
    if (death !== row.drawn.death) patch.death = death
    if (Object.keys(patch).length > 0) writes.push({ personId: row.person.id, patch })
  }
  return writes
}

/**
 * What is typed in one blank of a date row. Each change is one choice through
 * the date module's rule (`editDate`), with the row's dates as they stand on
 * the page for the person, exactly as the entry's blanks are.
 *
 * A year counts once four digits are typed, and a month or day once it is a
 * number other than a lone 0 (the start of "05"). Until then the blank is
 * half-typed, and nothing changes. An emptied blank clears that part.
 */
export function typeInBlank(given: Quiz, setting: QuizSetting, blank: Blank): Quiz {
  const quiz = settle(given, setting)
  const { which, field } = blank
  const change = changeOf(field, blank.typed)
  const step = withRows(quiz.step, (row) => {
    if (row.person.id !== blank.personId) return row
    if (change === null) {
      // Half-typed over a refusal: what was refused is no longer in the blank.
      const over = row.said?.refused === true && row.said.which === which && row.said.field === field
      return over ? { ...row, said: null } : row
    }
    const person = { birth: row.birth.stored, death: row.died ? row.death.stored : '' }
    const outcome = editDate(person, which, change, setting.today)
    if (outcome.kind === 'refused') return { ...row, said: { which, field, words: outcome.words, refused: true } }
    const said = outcome.note === null ? null : { which, field: 'day' as const, words: outcome.note, refused: false }
    // Emptied back to nothing over a legacy date: nothing was entered after
    // all, so the family's text stays.
    const drawn = row.drawn[which]
    const stored = outcome.stored === '' && readDate(drawn).kind === 'legacy' ? drawn : outcome.stored
    return { ...row, [which]: blanksOf(stored), said }
  })
  return { ...quiz, step }
}

/**
 * The 🕊️ pressed on a date row. On, it shows the date-of-death line; with
 * nothing typed in it, nothing is written, since the tree cannot say "died,
 * date unknown". Off, the row has no date of death, and a save writes an empty
 * one over a death the tree records.
 */
export function toggleDied(given: Quiz, setting: QuizSetting, personId: string): Quiz {
  const quiz = settle(given, setting)
  const step = withRows(quiz.step, (row) => {
    if (row.person.id !== personId) return row
    const said = row.said?.which === 'death' ? null : row.said
    if (row.died) return { ...row, died: false, death: blanksOf(''), said }
    // Pressed again after a mistaken press: the death the tree records comes
    // back, unless the birthday has since moved past it.
    const back = agrees(row.birth.stored, row.drawn.death, setting.today) ? row.drawn.death : ''
    return { ...row, died: true, death: blanksOf(back), said }
  })
  return { ...quiz, step }
}

/** Whether a date of death may stand beside this birthday, by the date module's own rule. */
function agrees(birth: string, death: string, today: CalendarDay): boolean {
  const read = readDate(birth)
  if (death === '' || read.kind === 'legacy' || read.parts.year === null) return true
  // The birthday's own year chosen again changes nothing, and is checked
  // against the death like any choice.
  return editDate({ birth, death }, 'birth', { field: 'year', value: read.parts.year }, today).kind === 'accepted'
}

function changeOf(field: DateChange['field'], typed: string): DateChange | null {
  const digits = typed.replace(/\D/g, '')
  if (digits === '') return { field, value: null }
  if (field === 'year') return digits.length === 4 ? { field, value: Number(digits) } : null
  if (digits === '0') return null
  return { field, value: Number(digits) }
}

function end(quiz: Quiz): Quiz {
  return { ...quiz, step: { kind: 'end', personId: quiz.person, openEntry: quiz.person !== null } }
}

/** "Are these your parents?", or for one, "Is this your mother?" by their recorded sex. */
function parentsQuestion(graph: FamilyGraph, parents: QuizPerson[]): string {
  if (parents.length > 1) return 'Are these your parents?'
  return `Is this your ${PARENT_WORD[sexOf(graph.person(parents[0].id)?.sex)]}?`
}

/** "Lan's", as a heading names whose people these are. */
function possessive(graph: FamilyGraph, personId: string): string {
  return `${nameInSentence(graph.person(personId)?.name ?? '')}'s`
}

/**
 * A cousin pressed on page 3b: chosen, or no longer chosen if they were. The
 * chosen are kept in the order they are shown, which is the order they are
 * asked about.
 */
export function toggleCousin(given: Quiz, setting: QuizSetting, personId: string): Quiz {
  const quiz = settle(given, setting)
  const { step } = quiz
  if (step.kind !== 'cousins') return quiz
  const shownIds = step.groups.flatMap((group) => group.cousins.map((cousin) => cousin.id))
  if (!shownIds.includes(personId)) return quiz
  const was = new Set(step.chosen)
  const chosen = shownIds.filter((id) => (id === personId ? !was.has(id) : was.has(id)))
  return { ...quiz, step: { ...step, chosen } }
}

/**
 * First cousins under the aunt or uncle by blood each comes through, the
 * groups as those aunts and uncles stand and the cousins as they stand. A
 * cousin whose parents are both the member's aunt or uncle (cousins who
 * married) is put under the one further left.
 */
function cousinGroupsOf(graph: FamilyGraph, personId: string): CousinGroup[] {
  const through = new Map<string, string[]>()
  for (const cousin of firstCousinsOf(graph, personId)) {
    const parent = asTheyStand(graph, graph.parentsOf(cousin)).find((id) => {
      const kinship = graph.relationshipBetween(personId, id)
      return kinship.kind === 'auntUncle' && kinship.generations === 1
    })
    if (parent === undefined) continue
    through.set(parent, [...(through.get(parent) ?? []), cousin])
  }
  return asTheyStand(graph, [...through.keys()]).map((parent) => ({
    heading: `${possessive(graph, parent)} children`,
    cousins: people(graph, asTheyStand(graph, through.get(parent) ?? [])),
  }))
}

/** Everyone who is a first cousin of this person by FamilyGraph's kinship, half-cousins included. */
function firstCousinsOf(graph: FamilyGraph, personId: string): string[] {
  return graph
    .people()
    .map((other) => other.id)
    .filter((id) => {
      const kinship = graph.relationshipBetween(personId, id)
      return kinship.kind === 'cousin' && kinship.degree === 1 && kinship.removed === 0
    })
}
