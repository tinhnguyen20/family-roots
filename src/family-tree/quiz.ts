/**
 * The quiz a quiz link asks whoever joins by it (docs/specs/quiz-link.md, "The
 * quiz module"): who they are, and a photo of themselves, then their parents'
 * and grandparents' dates, then their children's, or their cousins'.
 *
 * Everything the quiz screen shows is decided here, and the screen holds
 * nothing but the `Quiz` value this module hands it. Plain functions over a
 * FamilyGraph: no React, no session, no fetch, no clock (today is passed in).
 * Nothing here sends anything; a confirmed page hands back the writes for the
 * screen to send through the session, as an entry edit is sent.
 *
 * The exported surface:
 *
 *   QuizSetting            what the quiz is asked against, built fresh on every
 *                          render: the id of the tree, the graph, the member's
 *                          marks, their role in the tree, and today
 *                          (`localDay(new Date())`).
 *   startQuiz(setting)     the quiz, on page 1.
 *   quiz.step              what is on screen, a `Step`, one of eight kinds:
 *     name                   page 1: "What's your name?", or "You're Kim" with
 *                            `yours` when the member is already marked.
 *     photo                  page 1, once the member has said who they are:
 *                            "Want to add a photo of yourself?", the `line`
 *                            "Everyone in this tree will see it.", the `person`
 *                            as the tree has them now, and whether a photo is
 *                            `saved` yet (the button says "Skip" until then,
 *                            "Next" after). Both answer `skip` and `yes`.
 *     parents                page 2: `parents`, and the question by count and
 *                            recorded sex ("Is this your mother?").
 *     grandparents           page 2: `groups` of date rows under "Lan's parents".
 *     children               page 3a: date `rows`, as they stand.
 *     cousins                page 3b: `groups` under "Hoa's children", and the
 *                            `chosen` so far.
 *     cousin                 page 3b: one chosen cousin's date `row`, `place` of
 *                            `of` ("2 of 5").
 *     end                    the quiz is over: `personId` to frame (or null for
 *                            the tree as it opens today), `openEntry`, and
 *                            `unmark`, when the member's mark is to be taken
 *                            back before the tree opens.
 *                          Every step but the end carries `page` and `pages`
 *                          ("2 of 3") and its `question`.
 *   answer(quiz, setting, answer)   a button pressed: the next quiz, and the
 *                          `writes` to send (only "Yes, that's right" on a page
 *                          of dates has any). Back and "Skip to the tree" are
 *                          answers too. An answer the step does not offer
 *                          changes nothing.
 *   nameChoices(quiz, setting)      page 1's picker: who may be offered and the
 *                          line under each ("1988– · child of Hoa and Dung").
 *                          With the tree's id it is a PersonPicker's `choices`.
 *   typeInBlank(quiz, setting, blank)   what is in one MM, DD or YYYY blank now.
 *   toggleDied(quiz, setting, personId) the 🕊️ on a date row.
 *   toggleCousin(quiz, setting, personId) a cousin pressed on page 3b.
 *   settle(quiz, setting)  the quiz against a newer graph. Returns the same
 *                          object when nothing changed, so a screen can ask on
 *                          every render: `const s = settle(quiz, setting); if
 *                          (s !== quiz) setQuiz(s)`.
 *
 * How page 1's buttons map to answers: "That's me" marks through the session
 * first, then `{ kind: 'me' }` on success or `{ kind: 'taken' }` on a 409 (the
 * person then leaves the answers). "That's right" is `me` with `yours.id`.
 * "Not me" turns the page back into the question, and takes nothing back by
 * itself: the member may yet choose someone, which moves the mark there.
 *
 * The photo step is the screen's to carry out, as the mark is: the module only
 * decides whether to show it. The photo is chosen, cropped and sent through the
 * session as an entry's is, at once on "use photo", and what comes back is the
 * tree holding the photo, which `settle` shows as `saved`. Nothing about it is
 * an answer, a draft or a write here.
 *
 * The one way the quiz takes a mark back (the owner's decision, 2026-11-30):
 * "Not me", and then the quiz left with nobody chosen ("I'm not in the tree
 * yet", Skip, "Skip to the tree"). The member has said the mark is wrong, so
 * the end carries `unmark` and the screen calls the session's `markSelf(null)`
 * before it ends. Only while the mark is still on the person disowned: one
 * moved elsewhere meanwhile, or gone with its person, is left alone. Everywhere
 * else the quiz only ever makes a mark.
 *
 * The judgements that live here and nowhere else:
 *
 *  - *Who is asked what* is the member's role in the tree, asked of
 *    ./permissions (`editPerson`): with it, pages 1 to 3; without it, page 1
 *    and the end. Page 1's photo step is every role's, since any member who has
 *    marked a person may set that person's photo. Page 2 is skipped with no
 *    parent recorded, its grandparents
 *    step with no grandparent, and page 3 when it would offer nobody. Page 3
 *    is the children with any child recorded, else the first cousins. "Not
 *    quite" to the parents skips the grandparents and the cousins, who are
 *    found through the parents just disowned; the member's own children are
 *    still asked about.
 *  - *The photo step* follows the mark ("That's me", or "That's right" on a
 *    mark the member already had) and comes before page 2, or before the end
 *    for a viewer. It is part of page 1, so the count does not change. It is
 *    left out when the member's person already shows a photo that is this
 *    tree's (./photoAddress, by the `treeId` the setting carries: another
 *    tree's address, a full URL and the like are no photo) or when
 *    ./permissions' `mayChangePhoto` says the member may not change it. That
 *    is asked of the person the member has just said is them, not of the mark
 *    in the setting, which the session may not have handed over yet. `skip`
 *    and `yes` both go on to page 2 (the end, for a viewer); Back is the name
 *    step, and since the step is left out once there is a photo, Back from
 *    page 2 after saving one is the name step too, never a loop. "Skip" on
 *    page 1 itself, for a member already marked, is Skip for the whole page,
 *    this step with it. The step is drawn again as the tree changes under it
 *    (`settle`), because the photo arriving is what it is for.
 *  - *First cousins* are FamilyGraph's kinship of degree 1, removed 0, which
 *    takes in half-cousins, under the aunt or uncle by blood they come
 *    through. Every list is in canvas order (./families' `asTheyStand`).
 *  - *A page is drawn once*, on entering it (Back enters it again). A newer
 *    graph never re-draws it; it only drops people who are gone, with anything
 *    typed for them, and moves on from a page left empty. The member's own
 *    person gone ends the quiz with nobody to frame.
 *  - *Dates* change one blank at a time through the date module's own rule
 *    (`editDate`), with the row's dates as they stand on the page, so the
 *    quiz refuses exactly what the entry refuses, in the entry's words. A year
 *    counts once four digits are typed, a month or a day once two are or the
 *    blank is left with one, so a half-typed number never changes the row. A
 *    legacy date stays unless something is entered over it.
 *  - *Writes* are per person and only the fields that differ from what the
 *    tree held when the page was drawn, so a date someone else entered for a
 *    person the member did not touch is never written over. Skip, Back and
 *    "Skip to the tree" write nothing.
 *  - *The ending* frames the member's person with their entry open whenever
 *    the quiz knows who they are, "Not quite" included; with nobody known
 *    ("I'm not in the tree yet", Skip on page 1 unmarked, their person
 *    removed) it frames nobody.
 *
 * The cousins chosen live in the `Quiz` value and nowhere else, so they are
 * forgotten when the screen drops it at the end.
 */

import { nameInSentence } from './candidacy'
import { asTheyStand, familyOfChild, inWords } from './families'
import type { FamilyGraph } from './familyGraph'
import { can, mayChangePhoto, type Role } from './permissions'
import { photoAddressFor } from './photoAddress'
import type { PickablePerson } from './personChoices'
import {
  editDate,
  listYears,
  readDate,
  typedChange,
  type CalendarDay,
  type DateChange,
  type WhichDate,
} from './personDates'
import { sexOf, type Sex } from './sex'
import type { Marks } from './types'

// ── What goes in ────────────────────────────────────────────────

/** What the quiz is asked against: the newest of each, every time. */
export interface QuizSetting {
  /** The tree being asked in: a photo is this tree's only at an address under it. */
  treeId: string
  graph: FamilyGraph
  /** The member's own mark and the people other accounts have marked. */
  marks: Marks
  /** The member's role in this tree, not the link's. */
  role: Role
  /** The member's today, for "not after today". */
  today: CalendarDay
}

/** A button pressed on the step on screen. */
export type Answer =
  /** Page 1: the member said this is them, and the mark went through. */
  | { kind: 'me'; personId: string }
  /** Page 1: marking this person came back 409, someone else has just marked them. */
  | { kind: 'taken'; personId: string }
  /** Page 1: "Not me", to the name shown as theirs. */
  | { kind: 'notMe' }
  /** Page 1: "I'm not in the tree yet". */
  | { kind: 'notInTree' }
  /** "Yes" to the parents; "Yes, that's right" on a page of dates; going on with the cousins chosen. */
  | { kind: 'yes' }
  /** "Not quite", to the parents: no grandparents, no cousins, the children if any. */
  | { kind: 'notQuite' }
  | { kind: 'skip' }
  /** "None of them", on the cousins page. */
  | { kind: 'noneOfThem' }
  | { kind: 'skipToTree' }
  | { kind: 'back' }

/** What is in one blank of a date row now, as typed. */
export interface Blank {
  personId: string
  which: WhichDate
  field: DateChange['field']
  typed: string
  /** The caret has left the blank, holding `typed`: a month or day of one digit is whole now. */
  left?: boolean
}

// ── What comes out ──────────────────────────────────────────────

/** A person as the quiz shows them: their portrait slot and their name as the tree writes it. */
export interface QuizPerson {
  id: string
  name: string
  photoUrl: string
}

/**
 * One date as its blanks, in the order shown: MM / DD / YYYY, two digits for
 * a month or a day, each '' when that part is not recorded. A legacy date is
 * its text as written, shown above empty blanks.
 */
export interface DateBlanks {
  /** The date as a save would write it. */
  stored: string
  month: string
  day: string
  year: string
  legacy: string | null
}

/** What the line under a date row says, and which blank it is about. */
export interface Said {
  which: WhichDate
  field: DateChange['field']
  /** The date module's own sentence: why a change was refused, or that the day was cleared. */
  words: string
  /** A refused change marks its blank, and the blank goes back to what the row holds. A note does not. */
  refused: boolean
}

/** One person on page 2 or 3: their birthday blanks and the 🕊️. */
export interface DateRow {
  person: QuizPerson
  /** What the tree held when the page was drawn. A save writes only what differs from it. */
  drawn: { birth: string; death: string }
  birth: DateBlanks
  /** The 🕊️ is pressed, and the date-of-death line shown. */
  died: boolean
  /** The date of death's blanks, for while the 🕊️ is pressed. */
  death: DateBlanks
  /** The line under the row, or null when it says nothing. */
  said: Said | null
}

/** Date rows under whose they are: "Lan's parents". */
export interface RowGroup {
  heading: string
  rows: DateRow[]
}

/** Cousins under the aunt or uncle they come through: "Hoa's children". */
export interface CousinGroup {
  heading: string
  cousins: QuizPerson[]
}

/** Which page, out of how many this member is asked, and what it asks. */
interface OnPage<P extends 1 | 2 | 3> {
  page: P
  pages: number
  question: string
}

/** What is on screen. */
export type Step =
  | ({ kind: 'name'; yours: QuizPerson | null } & OnPage<1>)
  | ({ kind: 'photo'; person: QuizPerson; line: string; saved: boolean } & OnPage<1>)
  | ({ kind: 'parents'; parents: QuizPerson[] } & OnPage<2>)
  | ({ kind: 'grandparents'; groups: RowGroup[] } & OnPage<2>)
  | ({ kind: 'children'; rows: DateRow[] } & OnPage<3>)
  | ({ kind: 'cousins'; groups: CousinGroup[]; chosen: string[] } & OnPage<3>)
  | ({ kind: 'cousin'; row: DateRow; place: number; of: number } & OnPage<3>)
  | {
      kind: 'end'
      personId: string | null
      openEntry: boolean
      /** Take the member's mark back before the tree opens: "Not me", and nobody chosen after it. */
      unmark: boolean
    }

/**
 * The quiz so far: the step on screen, and what it needs to remember to go on
 * and to go back. A screen reads `step` and hands the whole value back; the
 * rest is this module's bookkeeping.
 */
export interface Quiz {
  readonly step: Step
  /** Who the member has said they are in this quiz, or null. */
  readonly person: string | null
  /** Whom the member said "Not me" to on page 1, until they say who they are instead. */
  readonly disowned: string | null
  /** People found marked by another account during the quiz, by a 409 on "That's me". */
  readonly taken: readonly string[]
  /** The cousins chosen on page 3b, as they were shown, for their birthdays one at a time. */
  readonly cousins: readonly string[]
  /** The steps answered on the way here, oldest first, for Back to draw again. */
  readonly trail: readonly Stage[]
}

/** One person update a confirmed page makes: only the dates changed on it. */
export interface QuizWrite {
  personId: string
  patch: { birth?: string; death?: string }
}

/** What an answer does: the quiz after it, and what to send. */
export interface Move {
  quiz: Quiz
  /** Empty but for "Yes, that's right" on a page of dates. */
  writes: QuizWrite[]
}

/** Who page 1 may offer, and the line under each: a PersonPicker's choices, less the tree's id. */
export interface NameChoices {
  people: PickablePerson[]
  describe: (personId: string) => string
}

// ── Asking ──────────────────────────────────────────────────────

export function startQuiz(setting: QuizSetting): Quiz {
  const mine = setting.marks.mine
  const person = mine !== null && setting.graph.person(mine) ? mine : null
  return { step: nameStep(person, setting), person, disowned: null, taken: [], cousins: [], trail: [] }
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

/**
 * Everyone page 1 may offer: the whole tree but the people marked by another
 * account, those found taken during the quiz included. The search itself is
 * the picker's (./personChoices). Each is introduced by their years and whose
 * child they are, "1988– · child of Hoa and Dung", parents as they stand; what
 * is not recorded is not said.
 */
export function nameChoices(quiz: Quiz, setting: QuizSetting): NameChoices {
  const { graph } = setting
  const taken = new Set([...setting.marks.taken, ...quiz.taken])
  const people = graph
    .people()
    .filter((person) => !taken.has(person.id))
    .map(({ id, name, nicknames, photoUrl }) => ({ id, name, nicknames, photoUrl }))
  return { people, describe: (personId) => introduce(graph, personId) }
}

/**
 * What is in one blank of a date row now. A whole value is one choice through
 * the date module's rule (`editDate`), with the row's dates as they stand on
 * the page as the person, exactly as the entry's blanks are: refused, the row
 * keeps what it had and says why; accepted, the blanks show the new date.
 *
 * When typing is a whole value is the date module's (`typedChange`): a year at
 * four digits, a month or a day at two (one digit may be the start of "31"), or
 * once the blank is left holding one (`left`). Until then the blank is
 * half-typed and nothing changes, except that a refusal about that blank is
 * taken back, so a refused "31" never leaves a "3" behind. Leaving a blank
 * holding anything that was whole as it was typed is nothing new, and changes
 * nothing.
 */
export function typeInBlank(asked: Quiz, setting: QuizSetting, blank: Blank): Quiz {
  const quiz = settle(asked, setting)
  const { which, field } = blank
  const left = blank.left === true
  // Leaving settles only what typing could not.
  if (left && typedChange(field, blank.typed) !== null) return quiz
  const change = typedChange(field, blank.typed, left)
  return withRows(quiz, blank.personId, (row) => {
    if (change === null) {
      const over = row.said?.refused === true && row.said.which === which && row.said.field === field
      return over ? { ...row, said: null } : row
    }
    const outcome = editDate(datesOf(row), which, change, setting.today)
    if (outcome.kind === 'refused') return { ...row, said: { which, field, words: outcome.words, refused: true } }
    // Emptied back to nothing over a legacy date: nothing was entered after
    // all, so the family's text stays.
    const drawn = row.drawn[which]
    const stored = outcome.stored === '' && readDate(drawn).kind === 'legacy' ? drawn : outcome.stored
    const said = outcome.note === null ? null : { which, field: 'day' as const, words: outcome.note, refused: false }
    return { ...row, [which]: blanksOf(stored), said }
  })
}

/**
 * The 🕊️ pressed on a date row. On, it shows the date-of-death line; with
 * nothing typed in it, nothing is written, since the tree cannot say "died,
 * date unknown". Off, the row has no date of death, and a save writes an empty
 * one over a death the tree records. Pressed on again after a mistaken press,
 * the death the tree records comes back, unless the birthday has since moved
 * past it.
 */
export function toggleDied(asked: Quiz, setting: QuizSetting, personId: string): Quiz {
  const quiz = settle(asked, setting)
  return withRows(quiz, personId, (row) => {
    const said = row.said?.which === 'death' ? null : row.said
    if (row.died) return { ...row, died: false, death: blanksOf(''), said }
    const death = agrees(row.birth.stored, row.drawn.death, setting.today) ? row.drawn.death : ''
    return { ...row, died: true, death: blanksOf(death), said }
  })
}

/**
 * A cousin pressed on page 3b: chosen, or no longer chosen if they were. The
 * chosen are kept in the order shown, which is the order they are asked about.
 */
export function toggleCousin(asked: Quiz, setting: QuizSetting, personId: string): Quiz {
  const quiz = settle(asked, setting)
  const { step } = quiz
  if (step.kind !== 'cousins') return quiz
  const offered = step.groups.flatMap((group) => group.cousins.map((cousin) => cousin.id))
  if (!offered.includes(personId)) return quiz
  const was = new Set(step.chosen)
  const chosen = offered.filter((id) => (id === personId ? !was.has(id) : was.has(id)))
  return { ...quiz, step: { ...step, chosen } }
}

/**
 * The quiz against a newer graph. The page on screen is not drawn again:
 * someone no longer in the tree drops out of it, with anything typed for
 * them, and a page left with nobody on it moves on as Skip would. If the
 * member's own person is gone (which also clears their mark), the quiz ends
 * with nobody to frame.
 *
 * Hands back the very quiz it was given when nothing on screen has gone. The
 * other functions here settle first, so nobody gone is ever written to.
 */
export function settle(quiz: Quiz, setting: QuizSetting): Quiz {
  const { graph } = setting
  const { step } = quiz
  if (step.kind === 'end') return quiz
  if (quiz.person !== null && !graph.person(quiz.person)) return end({ ...quiz, person: null }, setting)

  const here = (id: string) => graph.person(id) !== undefined
  const moveOn = (settled: Quiz) => next(settled, setting, { kind: 'skip' })

  switch (step.kind) {
    case 'name':
      return quiz
    case 'photo': {
      // The one step drawn again as the tree changes under it: saving the photo
      // is what it is for, so it shows the photo and says it is saved, and
      // stays where it is until the member goes on.
      const person = shown(graph, step.person.id)
      if (person === null) return quiz
      const saved = hasPhoto(person, setting.treeId)
      const same = person.name === step.person.name && person.photoUrl === step.person.photoUrl && saved === step.saved
      return same ? quiz : { ...quiz, step: { ...step, person, saved } }
    }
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
      if (step.groups.every((group) => group.cousins.every((cousin) => here(cousin.id)))) return quiz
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
        return { ...quiz, cousins, step: { ...step, place: cousins.indexOf(current) + 1, of: cousins.length } }
      }
      // The next one still here after the one who went.
      const after = quiz.cousins.slice(quiz.cousins.indexOf(current) + 1).find(here)
      const index = after === undefined ? cousins.length : cousins.indexOf(after)
      return firstOf({ ...quiz, cousins }, setting, [{ kind: 'cousin', index }])
    }
  }
}

// ── Inside: the order of the steps ──────────────────────────────

/** A step as Back remembers it: which one, not what it showed, since Back draws it again. */
type Stage =
  | { kind: 'name' }
  | { kind: 'photo' }
  | { kind: 'parents' }
  | { kind: 'grandparents' }
  /** The member's own children and nobody else: what "Not quite" goes on to. */
  | { kind: 'children' }
  /** The children, or failing them the cousins, with the cousins chosen when it was left. */
  | { kind: 'page3'; chosen: readonly string[] }
  | { kind: 'cousin'; index: number }

const PAGE_3: Stage = { kind: 'page3', chosen: [] }

/** The answers each step offers, besides "Skip to the tree" and Back, which every step does. */
const OFFERED: Record<Step['kind'], readonly Answer['kind'][]> = {
  name: ['me', 'taken', 'notMe', 'notInTree', 'skip'],
  photo: ['yes', 'skip'],
  parents: ['yes', 'notQuite', 'skip'],
  grandparents: ['yes', 'skip'],
  children: ['yes', 'skip'],
  cousins: ['yes', 'noneOfThem', 'skip'],
  cousin: ['yes', 'skip'],
  end: [],
}

function next(quiz: Quiz, setting: QuizSetting, given: Answer): Quiz {
  const { step } = quiz
  if (step.kind === 'end') return quiz
  if (given.kind === 'skipToTree') return end(quiz, setting)
  if (!OFFERED[step.kind].includes(given.kind)) return quiz

  switch (step.kind) {
    case 'name':
      if (given.kind === 'me') {
        if (!setting.graph.person(given.personId)) return quiz
        return afterName({ ...quiz, person: given.personId, disowned: null }, setting)
      }
      if (given.kind === 'taken') return { ...quiz, taken: [...quiz.taken, given.personId] }
      if (given.kind === 'notMe') {
        const disowned = quiz.person ?? quiz.disowned
        return { ...quiz, person: null, disowned, step: nameStep(null, setting) }
      }
      if (given.kind === 'notInTree') return end({ ...quiz, person: null }, setting)
      // Skip: a member already marked goes on as that person; anyone else is done.
      return quiz.person === null ? end(quiz, setting) : toPage2(quiz, setting)
    case 'photo':
      return toPage2(quiz, setting)
    case 'parents':
      if (given.kind === 'yes') return firstOf(quiz, setting, [{ kind: 'grandparents' }, PAGE_3])
      // "Not quite" changes nothing in the tree and asks nothing more about the
      // family it disowned: no grandparents, and no cousins, who are found
      // through the parents. The member's own children are still asked about.
      if (given.kind === 'notQuite') return firstOf(quiz, setting, [{ kind: 'children' }])
      return firstOf(quiz, setting, [PAGE_3])
    case 'grandparents':
      return firstOf(quiz, setting, [PAGE_3])
    case 'children':
      return end(quiz, setting)
    case 'cousins':
      if (given.kind !== 'yes') return end(quiz, setting)
      return firstOf({ ...quiz, cousins: step.chosen }, setting, [{ kind: 'cousin', index: 0 }])
    case 'cousin':
      return firstOf(quiz, setting, [{ kind: 'cousin', index: step.place }])
  }
}

/** The photo step if there is one to show, else on from it: someone who has just said who they are. */
function afterName(quiz: Quiz, setting: QuizSetting): Quiz {
  const photo = draw({ kind: 'photo' }, quiz, setting)
  return photo !== null ? { ...quiz, step: photo } : toPage2(quiz, setting)
}

/** Page 2 for someone who has said who they are, if their role lets them change dates at all. */
function toPage2(quiz: Quiz, setting: QuizSetting): Quiz {
  if (!can(setting.role, 'editPerson')) return end(quiz, setting)
  return firstOf(quiz, setting, [{ kind: 'parents' }, PAGE_3])
}

/** The first of these steps with anybody to show, or the end. */
function firstOf(quiz: Quiz, setting: QuizSetting, stages: Stage[]): Quiz {
  for (const stage of stages) {
    const step = draw(stage, quiz, setting)
    if (step !== null) return { ...quiz, step }
  }
  return end(quiz, setting)
}

/** The step before, drawn again as the tree now has it, passing over any with nobody left. */
function back(quiz: Quiz, setting: QuizSetting): Quiz {
  if (quiz.step.kind === 'end') return quiz
  const trail = [...quiz.trail]
  for (let stage = trail.pop(); stage !== undefined; stage = trail.pop()) {
    const step = draw(stage, quiz, setting)
    if (step !== null) return { ...quiz, step, trail }
  }
  return quiz
}

/**
 * The quiz over. With nobody known, a mark the member disowned is taken back,
 * if it is still where they disowned it.
 */
function end(quiz: Quiz, setting: QuizSetting): Quiz {
  const { person, disowned } = quiz
  const unmark = person === null && disowned !== null && setting.marks.mine === disowned
  return { ...quiz, step: { kind: 'end', personId: person, openEntry: person !== null, unmark } }
}

function stageOf(step: Step): Stage | null {
  switch (step.kind) {
    case 'name':
    case 'photo':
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

// ── Inside: drawing a step ──────────────────────────────────────

/** How many pages this member is asked: the dates are only asked of a role that may change them. */
const pagesFor = (setting: QuizSetting) => (can(setting.role, 'editPerson') ? 3 : 1)

function nameStep(person: string | null, setting: QuizSetting): Step {
  const yours = person === null ? null : shown(setting.graph, person)
  const question = yours ? `You're ${nameInSentence(yours.name)}` : "What's your name?"
  return { kind: 'name', page: 1, pages: pagesFor(setting), question, yours }
}

/**
 * Page 1's photo step, or null when there is nothing to offer: the member's
 * person already shows a photo of this tree's, or the member may not change it.
 * The member has said this is them, so the question is asked of them as their
 * own person: the mark is theirs the moment the session says so, which may be
 * a render after the answer is given.
 */
function photoStep(graph: FamilyGraph, personId: string, pages: number, setting: QuizSetting): Step | null {
  const person = shown(graph, personId)
  if (person === null || !mayChangePhoto(setting.role, personId, personId)) return null
  if (hasPhoto(person, setting.treeId)) return null
  return {
    kind: 'photo',
    page: 1,
    pages,
    question: 'Want to add a photo of yourself?',
    line: 'Everyone in this tree will see it.',
    person,
    saved: false,
  }
}

/** Whether this person shows a photo of this tree's: another tree's address, a full URL and the like are none. */
const hasPhoto = (person: QuizPerson, treeId: string) => photoAddressFor(person.photoUrl, treeId) !== null

/** A step drawn as the tree has it now, or null when it would show nobody. */
function draw(stage: Stage, quiz: Quiz, setting: QuizSetting): Step | null {
  const { graph } = setting
  const { person } = quiz
  if (stage.kind === 'name') return nameStep(person, setting)
  if (person === null) return null
  const pages = pagesFor(setting)

  switch (stage.kind) {
    case 'photo':
      return photoStep(graph, person, pages, setting)
    case 'parents': {
      const parents = people(graph, asTheyStand(graph, graph.parentsOf(person)))
      if (parents.length === 0) return null
      return { kind: 'parents', page: 2, pages, question: parentsQuestion(graph, parents), parents }
    }
    case 'grandparents': {
      const groups = asTheyStand(graph, graph.parentsOf(person))
        .map((parent) => ({
          heading: `${possessive(graph, parent)} parents`,
          rows: rowsFor(graph, graph.parentsOf(parent)),
        }))
        .filter((group) => group.rows.length > 0)
      if (groups.length === 0) return null
      return { kind: 'grandparents', page: 2, pages, question: "Are these your grandparents' birthdays?", groups }
    }
    case 'children':
      return childrenStep(graph, person, pages)
    case 'page3': {
      const children = childrenStep(graph, person, pages)
      if (children !== null) return children
      const groups = cousinGroupsOf(graph, person)
      if (groups.length === 0) return null
      const offered = new Set(groups.flatMap((group) => group.cousins.map((cousin) => cousin.id)))
      const chosen = stage.chosen.filter((id) => offered.has(id))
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

/** Page 3a: the member's children as they stand, or null when the tree records none. */
function childrenStep(graph: FamilyGraph, personId: string, pages: number): Step | null {
  const rows = rowsFor(graph, graph.childrenOf(personId))
  if (rows.length === 0) return null
  return { kind: 'children', page: 3, pages, question: "Are these your children's birthdays?", rows }
}

/** One parent asked about alone, by the sex the tree records for them. */
const PARENT_WORD: Record<Sex, string> = { '': 'parent', female: 'mother', male: 'father' }

/** "Are these your parents?", or for one, "Is this your mother?" by their recorded sex. */
function parentsQuestion(graph: FamilyGraph, parents: QuizPerson[]): string {
  if (parents.length > 1) return 'Are these your parents?'
  return `Is this your ${PARENT_WORD[sexOf(graph.person(parents[0].id)?.sex)]}?`
}

/** "Lan's", as a heading or a question names whose these are. */
function possessive(graph: FamilyGraph, personId: string): string {
  return `${nameInSentence(graph.person(personId)?.name ?? '')}'s`
}

/** The line under a name on page 1. */
function introduce(graph: FamilyGraph, personId: string): string {
  const person = graph.person(personId)
  if (!person) return ''
  const parents = familyOfChild(graph, personId)?.parents ?? []
  const names = parents.map((id) => nameInSentence(graph.person(id)?.name ?? ''))
  return [listYears(person), names.length > 0 ? `child of ${inWords(names)}` : '']
    .filter((part) => part !== '')
    .join(' · ')
}

/**
 * First cousins under the aunt or uncle by blood each comes through, the
 * groups as those aunts and uncles stand and the cousins as they stand. A
 * cousin both of whose parents are the member's aunt or uncle (cousins who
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

function people(graph: FamilyGraph, ids: string[]): QuizPerson[] {
  return ids.map((id) => shown(graph, id)).filter((person) => person !== null)
}

function shown(graph: FamilyGraph, personId: string): QuizPerson | null {
  const person = graph.person(personId)
  return person ? { id: person.id, name: person.name, photoUrl: person.photoUrl } : null
}

// ── Inside: date rows ───────────────────────────────────────────

/** Date rows for these people, as they stand. */
function rowsFor(graph: FamilyGraph, ids: string[]): DateRow[] {
  return people(graph, asTheyStand(graph, ids)).map((person) => drawRow(graph, person))
}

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

/** A row's dates as they stand on the page: no date of death while the 🕊️ is off. */
function datesOf(row: DateRow): { birth: string; death: string } {
  return { birth: row.birth.stored, death: row.died ? row.death.stored : '' }
}

/** Whether a date of death may stand beside this birthday, by the date module's own rule. */
function agrees(birth: string, death: string, today: CalendarDay): boolean {
  const read = readDate(birth)
  if (death === '' || read.kind === 'legacy' || read.parts.year === null) return true
  // The birthday's own year chosen again changes nothing, and is checked
  // against the death like any choice.
  return editDate({ birth, death }, 'birth', { field: 'year', value: read.parts.year }, today).kind === 'accepted'
}

/** The date rows on a step, in the order shown. */
function rowsOn(step: Step): DateRow[] {
  if (step.kind === 'grandparents') return step.groups.flatMap((group) => group.rows)
  if (step.kind === 'children') return step.rows
  if (step.kind === 'cousin') return [step.row]
  return []
}

/** The quiz with one person's date row on screen passed through `change`. */
function withRows(quiz: Quiz, personId: string, change: (row: DateRow) => DateRow): Quiz {
  const one = (row: DateRow) => (row.person.id === personId ? change(row) : row)
  const { step } = quiz
  if (step.kind === 'grandparents') {
    return { ...quiz, step: { ...step, groups: step.groups.map((group) => ({ ...group, rows: group.rows.map(one) })) } }
  }
  if (step.kind === 'children') return { ...quiz, step: { ...step, rows: step.rows.map(one) } }
  if (step.kind === 'cousin') return { ...quiz, step: { ...step, row: one(step.row) } }
  return quiz
}

/** Per person, the fields that differ from what the tree held when the page was drawn. */
function writesOf(rows: DateRow[]): QuizWrite[] {
  const writes: QuizWrite[] = []
  for (const row of rows) {
    const now = datesOf(row)
    const patch: QuizWrite['patch'] = {}
    if (now.birth !== row.drawn.birth) patch.birth = now.birth
    if (now.death !== row.drawn.death) patch.death = now.death
    if (Object.keys(patch).length > 0) writes.push({ personId: row.person.id, patch })
  }
  return writes
}
