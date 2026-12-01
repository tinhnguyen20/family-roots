/**
 * Quiz tests.
 *
 * Pure: one fixture family built from two arrays, and the quiz walked through
 * it by its answers. Each test gives answers and reads back the steps, the
 * writes and the ending. No React, no session, no server.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import type { Role } from './permissions'
import {
  answer,
  nameChoices,
  settle,
  startQuiz,
  toggleCousin,
  toggleDied,
  typeInBlank,
  type Answer,
  type Blank,
  type Quiz,
  type QuizSetting,
} from './quiz'
import type { Marks, PersonNode, RelationEdge } from './types'

// ── The fixture family ────────────────────────────────────────────
//
//                              Tam
//                               │
//              ┌────────────────┴──────────────────────┐
//   Xuan ══ Hung ══ Mai                               Phuc                Son
//        │       │                                     │                   │
//      Tuan   ┌──┴───────────┐                        Duc            ┌─────┴────┐
//        │   Hoa ══ Dung   Minh ══ Lan   (Minh ══ Thao)  │           Lan        Quang
//      Linh   │      │       │          │              Bao (2)                  │
//            Lien    Bao     Kim        An                                      Nam
//
// Kim is childless, with two parents and three of four grandparents (Lan's
// mother is not recorded). Her first cousins: Linh (through Tuan, Minh's
// half-brother), Bao and Lien (through Hoa), Nam (through Quang). Duc is her
// first cousin once removed and the second Bao her second cousin: neither is
// asked about. Minh has children by two partners, Lan and Thao.
//
// Everyone's place on the canvas differs from the order they were recorded
// in, so anything said to be "in canvas order" is.

const person = (
  id: string,
  name: string,
  x: number,
  y: number,
  more: Partial<PersonNode> = {},
): PersonNode => ({
  id,
  name,
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x,
  y,
  ...more,
})

const PEOPLE: PersonNode[] = [
  person('tam', 'Tam', 300, 0, { sex: 'male', birth: '1905' }),
  person('phuc', 'Phuc', 900, 200, { sex: 'male' }),
  person('mai', 'Mai', 400, 200, { sex: 'female', birth: '1934' }),
  person('hung', 'Hung', 200, 200, { sex: 'male', birth: '1930-02-14', death: '2001-08-09' }),
  person('xuan', 'Xuan', 0, 200, { sex: 'female' }),
  person('son', 'Son', 1300, 200, { sex: 'male', birth: 'Tết 1931' }),
  person('lan', 'Lan', 900, 400, { sex: 'female', birth: '1962' }),
  person('minh', 'Minh', 700, 400, { sex: 'male', birth: '1960-03-03' }),
  person('hoa', 'Hoa', 200, 400, { sex: 'female' }),
  person('dung', 'Dung', 400, 400, { sex: 'male' }),
  person('tuan', 'Tuan', 0, 400, { sex: 'male' }),
  person('thao', 'Thao', 500, 400, { sex: 'female' }),
  person('duc', 'Duc', 1100, 400),
  person('quang', 'Quang', 1400, 400, { sex: 'male' }),
  person('kim', 'Kim', 800, 600, { sex: 'female', birth: '1995-06-01' }),
  person('an', 'An', 550, 600),
  person('lien', 'Lien', 300, 600, { sex: 'female', birth: '--05-12' }),
  person('bao', 'Bao', 150, 600, { sex: 'male', birth: '1988-10-10' }),
  person('linh', 'Linh', 0, 600),
  person('bao2', 'Bao', 1100, 600, { birth: '2001' }),
  person('nam', 'Nam', 1400, 600, { sex: 'male' }),
]

let edgeId = 0
const parentOf = (from: string, to: string): RelationEdge => ({ id: `p${edgeId++}`, from, to, kind: 'parent' })
const unionOf = (from: string, to: string): RelationEdge => ({
  id: `u${edgeId++}`,
  from,
  to,
  kind: 'union',
  unionKind: 'marriage',
})

const EDGES: RelationEdge[] = [
  unionOf('hung', 'mai'),
  unionOf('hung', 'xuan'),
  unionOf('minh', 'lan'),
  unionOf('minh', 'thao'),
  unionOf('hoa', 'dung'),
  parentOf('tam', 'phuc'),
  parentOf('tam', 'hung'),
  // Mai is recorded before Hung, though Hung stands to her left.
  parentOf('mai', 'minh'),
  parentOf('hung', 'minh'),
  parentOf('mai', 'hoa'),
  parentOf('hung', 'hoa'),
  parentOf('hung', 'tuan'),
  parentOf('xuan', 'tuan'),
  parentOf('son', 'lan'),
  parentOf('son', 'quang'),
  parentOf('phuc', 'duc'),
  // Lan is recorded before Minh, though Minh stands to her left.
  parentOf('lan', 'kim'),
  parentOf('minh', 'kim'),
  parentOf('minh', 'an'),
  parentOf('thao', 'an'),
  // Lien is Hoa's alone; Bao is Hoa's and Dung's.
  parentOf('hoa', 'lien'),
  parentOf('hoa', 'bao'),
  parentOf('dung', 'bao'),
  parentOf('tuan', 'linh'),
  parentOf('duc', 'bao2'),
  parentOf('quang', 'nam'),
]

const GRAPH = new FamilyGraph(PEOPLE, EDGES)

const TODAY = { year: 2026, month: 11, day: 30 }

/** The tree the quiz is asked in: a photo is this tree's only at an address under it. */
const TREE = 't-quiz'

/** Thao and Duc are marked by other accounts. */
const TAKEN = ['thao', 'duc']

const setting = (
  { mine = null, role = 'editor', graph = GRAPH }: { mine?: string | null; role?: Role; graph?: FamilyGraph } = {},
): QuizSetting => {
  const marks: Marks = { mine, taken: TAKEN }
  return { treeId: TREE, graph, marks, role, today: TODAY }
}

/** The quiz after these answers, each given to the step before it. */
const walk = (s: QuizSetting, ...answers: Answer[]): Quiz =>
  answers.reduce((quiz, given) => answer(quiz, s, given).quiz, startQuiz(s))

// ── Opening ───────────────────────────────────────────────────────

test('the quiz opens on page 1, asking the name of someone who has not marked themselves', () => {
  const quiz = walk(setting())

  assert.equal(quiz.step.kind, 'name')
  assert.equal(quiz.step.kind === 'name' && quiz.step.question, "What's your name?")
  assert.equal(quiz.step.kind === 'name' && `${quiz.step.page} of ${quiz.step.pages}`, '1 of 3')
})

// ── Which pages, in what order ────────────────────────────────────

/** The step on screen after each answer, the first page included: "name", "parents", …, "end". */
const route = (s: QuizSetting, ...answers: Answer[]): string[] => {
  let quiz = startQuiz(s)
  const seen = [quiz.step.kind as string]
  for (const given of answers) {
    quiz = answer(quiz, s, given).quiz
    seen.push(quiz.step.kind)
  }
  return seen
}

const me = (personId: string): Answer => ({ kind: 'me', personId })
const YES: Answer = { kind: 'yes' }
const SKIP: Answer = { kind: 'skip' }

test('an editor with children is asked their name, parents, grandparents, then their children', () => {
  assert.deepEqual(route(setting(), me('minh'), SKIP, YES, YES, YES), [
    'name',
    'photo',
    'parents',
    'grandparents',
    'children',
    'end',
  ])
})

const NONE_OF_THEM: Answer = { kind: 'noneOfThem' }

test('a childless editor is asked their name, parents, grandparents, then which cousins they know', () => {
  assert.deepEqual(route(setting(), me('kim'), SKIP, YES, YES, NONE_OF_THEM), [
    'name',
    'photo',
    'parents',
    'grandparents',
    'cousins',
    'end',
  ])
})

test('after "That\'s me" an editor is offered a photo of themselves, still on page 1, before page 2', () => {
  assert.deepEqual(route(setting(), me('kim')), ['name', 'photo'])
  const step = walk(setting(), me('kim')).step
  assert.equal(step.kind === 'photo' && step.question, 'Want to add a photo of yourself?')
  assert.equal(step.kind === 'photo' && step.line, 'Everyone in this tree will see it.')
  assert.equal(step.kind === 'photo' && step.person.id, 'kim')
})

test('a viewer is asked their name and for a photo, and nothing else, on a quiz of one page', () => {
  const viewer = setting({ role: 'viewer' })

  assert.deepEqual(route(viewer, me('kim'), SKIP), ['name', 'photo', 'end'])
  const first = startQuiz(viewer).step
  assert.equal(first.kind === 'name' && `${first.page} of ${first.pages}`, '1 of 1')
})

test('a member with no parents recorded goes from their name straight to page 3', () => {
  assert.deepEqual(route(setting(), me('tam'), SKIP, YES), ['name', 'photo', 'children', 'end'])
})

test("a member whose parents have no parents recorded goes from Yes straight to page 3", () => {
  assert.deepEqual(route(setting(), me('hung'), SKIP, YES, YES), ['name', 'photo', 'parents', 'children', 'end'])
})

test('a member with neither children nor cousins is not shown page 3', () => {
  // The second Bao: Duc's only child, and Duc his father's only child.
  assert.deepEqual(route(setting(), me('bao2'), SKIP, YES, YES), [
    'name',
    'photo',
    'parents',
    'grandparents',
    'end',
  ])
})

// ── Page 1's photo step ──────────────────────────────────────────

/** The fixture with these people shown with these photo fields, as the tree holds them. */
const withPhotos = (photos: Record<string, string>) =>
  new FamilyGraph(
    PEOPLE.map((p) => (p.id in photos ? { ...p, photoUrl: photos[p.id] } : p)),
    EDGES,
  )

/** A photo in this tree, and in another. */
const HERE = `/trees/${TREE}/photos/p1`
const ELSEWHERE = '/trees/t-other/photos/p1'

test('"That\'s right" on a mark the member already had is followed by the photo step too', () => {
  assert.deepEqual(route(setting({ mine: 'kim' }), me('kim')), ['name', 'photo'])
})

test('the photo step is left out when the member\'s person already shows a photo of this tree\'s', () => {
  const s = setting({ graph: withPhotos({ kim: HERE }) })

  assert.deepEqual(route(s, me('kim')), ['name', 'parents'])
  assert.deepEqual(route(setting({ mine: 'kim', graph: withPhotos({ kim: HERE }) }), me('kim')), ['name', 'parents'])
  // A viewer, who is asked nothing else, is done.
  assert.deepEqual(route(setting({ role: 'viewer', graph: withPhotos({ kim: HERE }) }), me('kim')), ['name', 'end'])
})

test('another tree\'s photo address, or a full URL, is no photo here, so the step is shown', () => {
  for (const photoUrl of [ELSEWHERE, 'https://example.com/kim.jpg', '/trees/t-quiz/photos/', 'kim.jpg']) {
    const s = setting({ graph: withPhotos({ kim: photoUrl }) })
    assert.deepEqual(route(s, me('kim')), ['name', 'photo'], photoUrl)
  }
})

test("someone else's photo makes no difference: the step is about the member's own person", () => {
  const s = setting({ graph: withPhotos({ minh: HERE, lan: HERE }) })
  assert.deepEqual(route(s, me('kim')), ['name', 'photo'])
})

test('the photo step is part of page 1: the count is the same, 1 of 3 or 1 of 1', () => {
  const count = (s: QuizSetting) => {
    const { step } = walk(s, me('kim'))
    return step.kind === 'photo' ? `${step.page} of ${step.pages}` : null
  }
  assert.equal(count(setting()), '1 of 3')
  assert.equal(count(setting({ role: 'viewer' })), '1 of 1')
  assert.equal(count(setting({ role: 'commenter' })), '1 of 1')
})

test('a viewer is offered the photo of themselves, though their mark is not yet in what the quiz was asked against', () => {
  // `setting` has the member marked nobody: the session's mark comes back a moment after "That's me" is answered.
  const viewer = setting({ role: 'viewer', mine: null })
  assert.equal(walk(viewer, me('kim')).step.kind, 'photo')
})

test('Skip and Next both go on from the photo step, and neither writes anything', () => {
  const s = setting()
  const onPhoto = walk(s, me('kim'))

  for (const given of [SKIP, YES]) {
    const move = answer(onPhoto, s, given)
    assert.equal(move.quiz.step.kind, 'parents', given.kind)
    assert.deepEqual(move.writes, [], given.kind)
  }
  const viewer = setting({ role: 'viewer' })
  for (const given of [SKIP, YES]) {
    assert.deepEqual(ending(answer(walk(viewer, me('kim')), viewer, given).quiz), framed('kim'), given.kind)
  }
})

test('Skip on page 1 for a member already marked passes the photo step with the rest of the page', () => {
  assert.deepEqual(route(setting({ mine: 'kim' }), SKIP), ['name', 'parents'])
})

test('"Skip to the tree" on the photo step ends the quiz framed on the member, with their entry open', () => {
  assert.deepEqual(ending(walk(setting(), me('minh'), { kind: 'skipToTree' })), framed('minh'))
})

test('Back from the photo step is the name step, which says who the member is', () => {
  const back = walk(setting(), me('kim'), BACK).step
  assert.equal(back.kind === 'name' && back.question, "You're Kim")
  assert.equal(back.kind === 'name' && back.yours?.id, 'kim')
})

test('Back from page 2 is the photo step while there is no photo, and the name step once there is one', () => {
  const s = setting()
  const onParents = walk(s, me('kim'), SKIP)
  assert.equal(answer(onParents, s, BACK).quiz.step.kind, 'photo')

  // The photo was saved on the step; the tree now holds it, and the member went on with Next.
  const saved = setting({ graph: withPhotos({ kim: HERE }) })
  const onwards = answer(walk(s, me('kim')), saved, YES).quiz
  assert.equal(onwards.step.kind, 'parents')
  const back = answer(onwards, saved, BACK).quiz.step
  assert.equal(back.kind === 'name' && back.yours?.id, 'kim')
  // And from the name step, "That's right" goes on to page 2: Back never loops.
  assert.deepEqual(route(saved, me('kim'), BACK, me('kim')), ['name', 'parents', 'name', 'parents'])
})

test('Back from the name step after saving a photo, and "That\'s right", is not asked for a photo again', () => {
  const s = setting()
  const saved = setting({ graph: withPhotos({ kim: HERE }) })
  const quiz = answer(answer(walk(s, me('kim')), saved, BACK).quiz, saved, me('kim')).quiz
  assert.equal(quiz.step.kind, 'parents')
})

test('a photo saved on the photo step is shown there as saved, and the step stays until the member goes on', () => {
  const s = setting()
  const onPhoto = walk(s, me('kim'))
  const shown = (quiz: Quiz) =>
    quiz.step.kind === 'photo' ? { saved: quiz.step.saved, photoUrl: quiz.step.person.photoUrl } : quiz.step.kind

  assert.deepEqual(shown(onPhoto), { saved: false, photoUrl: '' })
  const saved = setting({ graph: withPhotos({ kim: HERE }) })
  const afterSave = settle(onPhoto, saved)
  assert.deepEqual(shown(afterSave), { saved: true, photoUrl: HERE })
  // The question does not change, so the screen does not take the keyboard back to it.
  assert.equal(afterSave.step.kind === 'photo' && afterSave.step.question, 'Want to add a photo of yourself?')
  // Removed again (an undo, or the control's "remove"): the step offers it again.
  assert.deepEqual(shown(settle(afterSave, s)), { saved: false, photoUrl: '' })
  // A photo that is not this tree's was never saved here.
  const elsewhere = setting({ graph: withPhotos({ kim: ELSEWHERE }) })
  assert.deepEqual(shown(settle(onPhoto, elsewhere)), { saved: false, photoUrl: ELSEWHERE })
})

test('a tree change that does not touch the member on the photo step hands back the very same quiz', () => {
  const onPhoto = walk(setting(), me('kim'))
  assert.equal(settle(onPhoto, setting({ graph: withPhotos({ nam: HERE }) })), onPhoto)
  const afterSave = settle(onPhoto, setting({ graph: withPhotos({ kim: HERE }) }))
  assert.equal(settle(afterSave, setting({ graph: withPhotos({ kim: HERE }) })), afterSave)
})

test("the member's own person removed while on the photo step ends the quiz with nobody to frame", () => {
  const onPhoto = walk(setting(), me('kim'))
  assert.deepEqual(ending(settle(onPhoto, setting({ graph: without('kim') }))), NOBODY)
})

// ── Page 1: what's your name ─────────────────────────────────────

const offered = (quiz: Quiz, s: QuizSetting) => nameChoices(quiz, s).people.map((p) => p.id)

test('page 1 offers everyone in the tree but the people other accounts have marked', () => {
  const s = setting()
  const ids = offered(startQuiz(s), s)

  assert.equal(ids.length, PEOPLE.length - TAKEN.length)
  for (const taken of TAKEN) assert.ok(!ids.includes(taken), `${taken} is offered`)
})

test("each answer on page 1 says the person's years and whose child they are", () => {
  const s = setting()
  const { describe } = nameChoices(startQuiz(s), s)

  // The two Baos, told apart by their parents; parents named as they stand.
  assert.equal(describe('bao'), '1988– · child of Hoa and Dung')
  assert.equal(describe('bao2'), '2001– · child of Duc')
  // Kim's parents were recorded Lan first; Minh stands to her left.
  assert.equal(describe('kim'), '1995– · child of Minh and Lan')
  // Nothing to say is said as nothing.
  assert.equal(describe('linh'), 'child of Tuan')
  assert.equal(describe('hung'), '1930–2001 · child of Tam')
  assert.equal(describe('tam'), '1905–')
  assert.equal(describe('dung'), '')
})

test('someone found taken when pressing "That\'s me" leaves the answers, and page 1 stays', () => {
  const s = setting()
  const quiz = walk(s, { kind: 'taken', personId: 'kim' })

  assert.equal(quiz.step.kind, 'name')
  assert.ok(!offered(quiz, s).includes('kim'))
  assert.ok(offered(quiz, s).includes('an'))
})

test("a member who has marked themselves is told who they are on page 1, and still offered in the search", () => {
  const s = setting({ mine: 'kim' })
  const quiz = startQuiz(s)

  assert.equal(quiz.step.kind === 'name' && quiz.step.question, "You're Kim")
  assert.equal(quiz.step.kind === 'name' && quiz.step.yours?.id, 'kim')
  assert.ok(offered(quiz, s).includes('kim'))
})

test('"Not me" turns page 1 back into the question, and a new answer moves on with that person', () => {
  const s = setting({ mine: 'kim' })
  const quiz = walk(s, { kind: 'notMe' })

  assert.equal(quiz.step.kind === 'name' && quiz.step.question, "What's your name?")
  assert.equal(quiz.step.kind === 'name' && quiz.step.yours, null)
  assert.deepEqual(route(s, { kind: 'notMe' }, me('minh'), SKIP, YES, YES, YES), [
    'name',
    'name',
    'photo',
    'parents',
    'grandparents',
    'children',
    'end',
  ])
})

const ending = ({ step }: Quiz) =>
  step.kind === 'end' ? { personId: step.personId, openEntry: step.openEntry, unmark: step.unmark } : null

/** The tree as it opens today: nobody framed, and the member's mark left as it is. */
const NOBODY = { personId: null, openEntry: false, unmark: false }
/** Framed on this person with their entry open, and the member's mark left as it is. */
const framed = (personId: string) => ({ personId, openEntry: true, unmark: false })

test('"I\'m not in the tree yet" ends the quiz with nobody to frame', () => {
  assert.deepEqual(ending(walk(setting(), { kind: 'notInTree' })), NOBODY)
})

test('Skip on page 1 ends the quiz for someone not marked, and goes on for someone who is', () => {
  assert.deepEqual(ending(walk(setting(), SKIP)), NOBODY)
  assert.deepEqual(route(setting({ mine: 'kim' }), SKIP), ['name', 'parents'])
})

// The owner's decision of 2026-11-30: "Not me" says the mark is wrong, so a
// member who then leaves without saying who they are has it taken back.
const NOT_ME: Answer = { kind: 'notMe' }
const DISOWNED = { personId: null, openEntry: false, unmark: true }

test('"Not me" and then nobody chosen takes the mark back, however the quiz is left', () => {
  const s = setting({ mine: 'kim' })

  assert.deepEqual(ending(walk(s, NOT_ME, { kind: 'notInTree' })), DISOWNED)
  assert.deepEqual(ending(walk(s, NOT_ME, SKIP)), DISOWNED)
  assert.deepEqual(ending(walk(s, NOT_ME, { kind: 'skipToTree' })), DISOWNED)
  // Someone found taken on the way is not someone chosen.
  assert.deepEqual(ending(walk(s, NOT_ME, { kind: 'taken', personId: 'an' }, SKIP)), DISOWNED)
  // A viewer's mark is theirs to take back too.
  assert.deepEqual(ending(walk(setting({ mine: 'kim', role: 'viewer' }), NOT_ME, SKIP)), DISOWNED)
})

test('"Not me" and then somebody chosen moves the mark instead, so nothing is taken back', () => {
  const s = setting({ mine: 'kim' })

  assert.deepEqual(ending(walk(s, NOT_ME, me('minh'), SKIP, YES, YES, YES)), framed('minh'))
  assert.deepEqual(ending(walk(s, NOT_ME, me('minh'), { kind: 'skipToTree' })), framed('minh'))
  // Back to page 1 after choosing, and away again from there: the choice stands.
  assert.deepEqual(ending(walk(s, NOT_ME, me('minh'), { kind: 'back' }, SKIP, { kind: 'skipToTree' })), framed('minh'))
})

test('a mark is only taken back while it is still on the person disowned', () => {
  const s = setting({ mine: 'kim' })
  const disowning = walk(s, NOT_ME)

  // Moved to An elsewhere (another window) while page 1 was open.
  const moved = setting({ mine: 'an' })
  assert.deepEqual(ending(answer(disowning, moved, SKIP).quiz), NOBODY)
  // Kim removed from the tree, which clears the mark with her.
  const removed = setting({ graph: without('kim') })
  assert.deepEqual(ending(answer(disowning, removed, { kind: 'notInTree' }).quiz), NOBODY)
})

test('the quiz ends framed on the member it was told about, with their entry open', () => {
  assert.deepEqual(ending(walk(setting(), me('minh'), SKIP, YES, YES, YES)), framed('minh'))
  assert.deepEqual(ending(walk(setting({ role: 'viewer' }), me('kim'), SKIP)), framed('kim'))
})

// ── Page 2: parents and grandparents ─────────────────────────────

const parentsStep = (personId: string) => {
  const step = walk(setting(), me(personId), SKIP).step
  assert.equal(step.kind, 'parents')
  return step.kind === 'parents' ? { question: step.question, parents: step.parents.map((p) => p.name) } : null
}

test('page 2 shows the parents the tree records, as they stand, and asks about them together', () => {
  assert.deepEqual(parentsStep('kim'), { question: 'Are these your parents?', parents: ['Minh', 'Lan'] })
})

test('one parent is asked about by their recorded sex, or as a parent when none is recorded', () => {
  assert.equal(parentsStep('lien')?.question, 'Is this your mother?')
  assert.equal(parentsStep('nam')?.question, 'Is this your father?')
  assert.equal(parentsStep('bao2')?.question, 'Is this your parent?')
})

const NOT_QUITE: Answer = { kind: 'notQuite' }

test('"Not quite" skips the grandparents and the cousins, who are found through the parents just disowned', () => {
  // Kim is childless: her cousins are her parents' nephews and nieces.
  assert.deepEqual(route(setting(), me('kim'), SKIP, NOT_QUITE), ['name', 'photo', 'parents', 'end'])
  assert.deepEqual(ending(walk(setting(), me('kim'), SKIP, NOT_QUITE)), framed('kim'))
  assert.deepEqual(ending(walk(setting(), me('bao2'), SKIP, NOT_QUITE)), framed('bao2'))
  // Only "Not quite" does: Skip leaves the parents alone, and the cousins are still asked about.
  assert.deepEqual(route(setting(), me('kim'), SKIP, SKIP, NONE_OF_THEM), [
    'name',
    'photo',
    'parents',
    'cousins',
    'end',
  ])
})

test('"Not quite" still asks about the member\'s own children, then ends with their entry open', () => {
  const s = setting()
  assert.deepEqual(route(s, me('minh'), SKIP, NOT_QUITE, YES), ['name', 'photo', 'parents', 'children', 'end'])
  assert.deepEqual(route(s, me('minh'), SKIP, NOT_QUITE, SKIP), ['name', 'photo', 'parents', 'children', 'end'])
  assert.deepEqual(ending(walk(s, me('minh'), SKIP, NOT_QUITE, YES)), framed('minh'))

  // The page is the one the member would have had, counted the same: "3 of 3".
  const step = walk(s, me('minh'), SKIP, NOT_QUITE).step
  assert.equal(step.kind === 'children' && `${step.page} of ${step.pages}`, '3 of 3')
  assert.deepEqual(step.kind === 'children' && step.rows.map((row) => row.person.name), ['An', 'Kim'])
  // And Back from it is the parents, asked again.
  assert.equal(answer(walk(s, me('minh'), SKIP, NOT_QUITE), s, BACK).quiz.step.kind, 'parents')
})

const grandparentsOf = (personId: string) => {
  const step = walk(setting(), me(personId), SKIP, YES).step
  assert.equal(step.kind, 'grandparents')
  if (step.kind !== 'grandparents') return null
  return {
    question: step.question,
    groups: step.groups.map((group) => `${group.heading}: ${group.rows.map((row) => row.person.name).join(', ')}`),
  }
}

test('grandparents are grouped under the parent they are parents of, both sides as they stand', () => {
  assert.deepEqual(grandparentsOf('kim'), {
    question: "Are these your grandparents' birthdays?",
    groups: ["Minh's parents: Hung, Mai", "Lan's parents: Son"],
  })
})

test('a parent with no parents recorded has no group, so only recorded grandparents are shown', () => {
  assert.deepEqual(grandparentsOf('minh')?.groups, ["Hung's parents: Tam"])
})

// ── Page 3 ────────────────────────────────────────────────────────

test("page 3a shows a member's children by every partner, left to right as they stand", () => {
  const step = walk(setting(), me('minh'), SKIP, YES, YES).step

  assert.equal(step.kind === 'children' && step.question, "Are these your children's birthdays?")
  // Kim was recorded first; An, Minh's child with Thao, stands to her left.
  assert.deepEqual(step.kind === 'children' && step.rows.map((row) => row.person.name), ['An', 'Kim'])
})

test('page 3b offers first cousins under the aunt or uncle by blood they come through, half-cousins in', () => {
  const step = walk(setting(), me('kim'), SKIP, YES, YES).step

  assert.equal(step.kind === 'cousins' && step.question, 'Which of these cousins do you know well?')
  // Groups as the aunts and uncles stand, cousins as they stand. Linh comes
  // through Tuan, Minh's half-brother. Bao comes through Hoa, not Dung, who
  // married in. Duc (once removed) and the second Bao (second cousin) are out.
  assert.deepEqual(
    step.kind === 'cousins' && step.groups.map((g) => `${g.heading}: ${g.cousins.map((c) => c.name).join(', ')}`),
    ["Tuan's children: Linh", "Hoa's children: Bao, Lien", "Quang's children: Nam"],
  )
})

/** Kim on the cousins page, with these cousins chosen, in the order pressed. */
const choosing = (s: QuizSetting, ...cousins: string[]): Quiz =>
  cousins.reduce((quiz, id) => toggleCousin(quiz, s, id), walk(s, me('kim'), SKIP, YES, YES))

const cousinLine = (quiz: Quiz) =>
  quiz.step.kind === 'cousin' ? `${quiz.step.question} ${quiz.step.place} of ${quiz.step.of}` : quiz.step.kind

test('the cousins chosen are asked about one at a time, as they were shown, counted as they go', () => {
  const s = setting()
  let quiz = choosing(s, 'nam', 'lien', 'bao')
  assert.deepEqual(quiz.step.kind === 'cousins' && quiz.step.chosen, ['bao', 'lien', 'nam'])

  const lines: string[] = []
  for (let i = 0; i < 4; i++) {
    quiz = answer(quiz, s, i === 1 ? SKIP : YES).quiz
    lines.push(cousinLine(quiz))
  }
  assert.deepEqual(lines, [
    "Is this Bao's birthday? 1 of 3",
    "Is this Lien's birthday? 2 of 3",
    "Is this Nam's birthday? 3 of 3",
    'end',
  ])
})

test('a cousin pressed twice is not chosen, and "None of them" or nobody chosen ends the quiz', () => {
  const s = setting()
  const twice = choosing(s, 'nam', 'bao', 'nam').step
  assert.deepEqual(twice.kind === 'cousins' && twice.chosen, ['bao'])
  assert.equal(answer(choosing(s, 'bao'), s, NONE_OF_THEM).quiz.step.kind, 'end')
  assert.equal(answer(choosing(s), s, YES).quiz.step.kind, 'end')
})

test('"Skip to the tree" on a cousin skips the rest and ends framed on the member', () => {
  const s = setting()
  const quiz = answer(choosing(s, 'bao', 'nam'), s, YES).quiz
  assert.deepEqual(ending(answer(quiz, s, { kind: 'skipToTree' }).quiz), framed('kim'))
})

// ── Date rows ─────────────────────────────────────────────────────

/** Kim's grandparents' page. */
const grandparentsPage = (s: QuizSetting = setting()) => walk(s, me('kim'), SKIP, YES)

const rowsOf = (quiz: Quiz) => {
  const { step } = quiz
  if (step.kind === 'grandparents') return step.groups.flatMap((group) => group.rows)
  if (step.kind === 'children') return step.rows
  if (step.kind === 'cousin') return [step.row]
  return []
}

/** A row as someone reads it: "Hung 02/14/1930 🕊️ 08/09/2001", empty blanks as MM, DD, YYYY. */
const read = (quiz: Quiz, personId?: string): string[] =>
  rowsOf(quiz)
    .filter((row) => personId === undefined || row.person.id === personId)
    .map((row) => {
      const date = (b: { month: string; day: string; year: string; legacy: string | null }) =>
        `${b.legacy === null ? '' : `"${b.legacy}" `}${b.month || 'MM'}/${b.day || 'DD'}/${b.year || 'YYYY'}`
      return `${row.person.name} ${date(row.birth)}${row.died ? ` 🕊️ ${date(row.death)}` : ''}`
    })

test('a date row shows the birthday as MM/DD/YYYY, a partial date with its gaps, a legacy date as written', () => {
  assert.deepEqual(read(grandparentsPage()), [
    // A recorded death: the 🕊️ already pressed, the date filled in.
    'Hung 02/14/1930 🕊️ 08/09/2001',
    // A year alone.
    'Mai MM/DD/1934',
    // Written before dates had fields: shown as written, over empty blanks.
    'Son "Tết 1931" MM/DD/YYYY',
  ])
})

/** Types into blanks, one after another: `['mai', 'birth', 'month', '05']`. */
const typing = (s: QuizSetting, quiz: Quiz, ...typed: [string, Blank['which'], Blank['field'], string][]): Quiz =>
  typed.reduce((q, [personId, which, field, text]) => typeInBlank(q, s, { personId, which, field, typed: text }), quiz)

/**
 * What a thumb does in one blank: each key handed to the quiz with everything
 * typed so far, as the screen does, so "31" is "3" and then "31".
 */
const keystrokes = (
  s: QuizSetting,
  quiz: Quiz,
  personId: string,
  which: Blank['which'],
  field: Blank['field'],
  text: string,
): Quiz =>
  [...text].reduce(
    (q, _, i) => typeInBlank(q, s, { personId, which, field, typed: text.slice(0, i + 1) }),
    quiz,
  )

/** The caret leaves a blank holding this: what the screen tells the quiz on blur. */
const leaving = (
  s: QuizSetting,
  quiz: Quiz,
  personId: string,
  which: Blank['which'],
  field: Blank['field'],
  text: string,
): Quiz => typeInBlank(quiz, s, { personId, which, field, typed: text, left: true })

test('a day typed as "31" into an April birthday is refused whole, and no "3" is left behind', () => {
  const s = setting()
  const april = typing(s, grandparentsPage(s), ['hung', 'birth', 'month', '04'])
  assert.deepEqual(read(april, 'hung'), ['Hung 04/14/1930 🕊️ 08/09/2001'])

  const first = keystrokes(s, april, 'hung', 'birth', 'day', '3')
  // One digit is not yet a day: the row holds what it held, and nothing is said.
  assert.deepEqual(read(first, 'hung'), ['Hung 04/14/1930 🕊️ 08/09/2001'])
  assert.equal(saidOn(first, 'hung'), null)

  const second = keystrokes(s, april, 'hung', 'birth', 'day', '31')
  assert.deepEqual(read(second, 'hung'), ['Hung 04/14/1930 🕊️ 08/09/2001'])
  assert.equal(saidOn(second, 'hung')?.words, 'There is no April 31.')
  // Only the month was changed, so only the month is written.
  assert.deepEqual(answer(second, s, YES).writes, [{ personId: 'hung', patch: { birth: '1930-04-14' } }])
})

test('a month or day left holding one digit counts as that number, and not before', () => {
  const s = setting()
  const typed = keystrokes(s, grandparentsPage(s), 'mai', 'birth', 'month', '7')
  assert.deepEqual(read(typed, 'mai'), ['Mai MM/DD/1934'])
  assert.deepEqual(answer(typed, s, YES).writes, [])

  const left = leaving(s, typed, 'mai', 'birth', 'month', '7')
  assert.deepEqual(read(left, 'mai'), ['Mai 07/DD/1934'])
  assert.deepEqual(answer(left, s, YES).writes, [{ personId: 'mai', patch: { birth: '1934-07' } }])

  const day = leaving(s, keystrokes(s, left, 'mai', 'birth', 'day', '5'), 'mai', 'birth', 'day', '5')
  assert.deepEqual(read(day, 'mai'), ['Mai 07/05/1934'])
})

test('a lone digit refused when the blank is left changes nothing, and says why', () => {
  const s = setting()
  // A "0" is the start of "05", but left alone it is no month.
  const zero = leaving(s, keystrokes(s, grandparentsPage(s), 'mai', 'birth', 'month', '0'), 'mai', 'birth', 'month', '0')
  assert.deepEqual(read(zero, 'mai'), ['Mai MM/DD/1934'])
  assert.deepEqual(saidOn(zero, 'mai'), { which: 'birth', field: 'month', words: 'There is no such month.', refused: true })
  assert.deepEqual(answer(zero, s, YES).writes, [])

  // A lone digit that is a real day is that day: left alone, the 3 is the 3rd.
  const third = leaving(s, grandparentsPage(s), 'hung', 'birth', 'day', '3')
  assert.deepEqual(read(third, 'hung'), ['Hung 02/03/1930 🕊️ 08/09/2001'])
})

test('leaving a blank that holds a whole number, a half-typed year or nothing new changes nothing', () => {
  const s = setting()
  // March 31 moved to April clears the day and says so; leaving the month blank must not unsay it.
  const cleared = typing(s, grandparentsPage(s), ['hung', 'birth', 'month', '03'], ['hung', 'birth', 'day', '31'], ['hung', 'birth', 'month', '04'])
  assert.equal(leaving(s, cleared, 'hung', 'birth', 'month', '04'), cleared)

  const refused = typing(s, grandparentsPage(s), ['mai', 'birth', 'year', '2030'])
  assert.equal(leaving(s, refused, 'mai', 'birth', 'year', '2030'), refused)
  assert.deepEqual(read(leaving(s, refused, 'mai', 'birth', 'year', '193'), 'mai'), ['Mai MM/DD/1934'])
})

test('a death month of 12 typed in the year only January has reached is refused whole, not left as January', () => {
  const s = setting()
  const died = typing(s, toggleDied(grandparentsPage(s), s, 'mai'), ['mai', 'death', 'year', '2026'])
  assert.deepEqual(read(died, 'mai'), ['Mai MM/DD/1934 🕊️ MM/DD/2026'])

  const month = keystrokes(s, died, 'mai', 'death', 'month', '12')
  assert.deepEqual(read(month, 'mai'), ['Mai MM/DD/1934 🕊️ MM/DD/2026'])
  assert.equal(saidOn(month, 'mai')?.words, 'That date of death has not happened yet.')
  assert.deepEqual(answer(month, s, YES).writes, [{ personId: 'mai', patch: { death: '2026' } }])
  // The "1" on its own would have been January, which has happened.
  const january = leaving(s, keystrokes(s, died, 'mai', 'death', 'month', '1'), 'mai', 'death', 'month', '1')
  assert.deepEqual(read(january, 'mai'), ['Mai MM/DD/1934 🕊️ 01/DD/2026'])
})

test('"Yes, that\'s right" writes, per person, only the fields changed on the page', () => {
  const s = setting()
  const quiz = typing(s, grandparentsPage(s), ['mai', 'birth', 'month', '05'], ['mai', 'birth', 'day', '12'])

  assert.deepEqual(read(quiz, 'mai'), ['Mai 05/12/1934'])
  const move = answer(quiz, s, YES)
  assert.deepEqual(move.writes, [{ personId: 'mai', patch: { birth: '1934-05-12' } }])
  assert.equal(move.quiz.step.kind, 'cousins')
})

test('a year counts once four digits are typed, and emptying it clears the year', () => {
  const s = setting()
  const half = typing(s, grandparentsPage(s), ['mai', 'birth', 'year', '193'])
  assert.deepEqual(read(half, 'mai'), ['Mai MM/DD/1934'])
  assert.deepEqual(answer(half, s, YES).writes, [])

  const whole = typing(s, half, ['mai', 'birth', 'year', '1933'])
  assert.deepEqual(answer(whole, s, YES).writes, [{ personId: 'mai', patch: { birth: '1933' } }])

  const emptied = typing(s, half, ['mai', 'birth', 'year', ''])
  assert.deepEqual(answer(emptied, s, YES).writes, [{ personId: 'mai', patch: { birth: '' } }])
})

const saidOn = (quiz: Quiz, personId: string) => rowsOf(quiz).find((row) => row.person.id === personId)?.said ?? null

test("a date that never happened, or has not happened yet, is refused in the entry's words and never written", () => {
  const s = setting()
  const future = typing(s, grandparentsPage(s), ['mai', 'birth', 'year', '2030'])
  assert.deepEqual(read(future, 'mai'), ['Mai MM/DD/1934'])
  assert.deepEqual(saidOn(future, 'mai'), {
    which: 'birth',
    field: 'year',
    words: 'That date of birth has not happened yet.',
    refused: true,
  })

  const impossible = typing(s, future, ['hung', 'birth', 'day', '30'])
  assert.deepEqual(read(impossible, 'hung'), ['Hung 02/14/1930 🕊️ 08/09/2001'])
  assert.equal(saidOn(impossible, 'hung')?.words, 'There is no February 30.')

  assert.deepEqual(answer(impossible, s, YES).writes, [])
})

test('typing over a refused blank takes the refusal back; a month that drops the day says so', () => {
  const s = setting()
  const refused = typing(s, grandparentsPage(s), ['mai', 'birth', 'year', '2030'])
  assert.equal(saidOn(typing(s, refused, ['mai', 'birth', 'year', '19']), 'mai'), null)

  const cleared = typing(
    s,
    grandparentsPage(s),
    ['hung', 'birth', 'month', '03'],
    ['hung', 'birth', 'day', '31'],
    ['hung', 'birth', 'month', '04'],
  )
  assert.deepEqual(read(cleared, 'hung'), ['Hung 04/DD/1930 🕊️ 08/09/2001'])
  assert.deepEqual(saidOn(cleared, 'hung'), {
    which: 'birth',
    field: 'day',
    words: 'There is no April 31, so the day was cleared.',
    refused: false,
  })
})

test('a legacy date is kept unless a new one is typed over it', () => {
  const s = setting()
  assert.deepEqual(answer(grandparentsPage(s), s, YES).writes, [])

  const retyped = typing(s, grandparentsPage(s), ['son', 'birth', 'year', '1931'], ['son', 'birth', 'month', '01'])
  assert.deepEqual(read(retyped, 'son'), ['Son 01/DD/1931'])
  assert.deepEqual(answer(retyped, s, YES).writes, [{ personId: 'son', patch: { birth: '1931-01' } }])

  // Typed, then emptied again: nothing was entered after all, and the text stays.
  const undone = typing(s, grandparentsPage(s), ['son', 'birth', 'year', '1931'], ['son', 'birth', 'year', ''])
  assert.deepEqual(read(undone, 'son'), ['Son "Tết 1931" MM/DD/YYYY'])
  assert.deepEqual(answer(undone, s, YES).writes, [])
})

test('the 🕊️ turned off on someone the tree says has died writes an empty date of death', () => {
  const s = setting()
  const quiz = toggleDied(grandparentsPage(s), s, 'hung')

  assert.deepEqual(read(quiz, 'hung'), ['Hung 02/14/1930'])
  assert.deepEqual(answer(quiz, s, YES).writes, [{ personId: 'hung', patch: { death: '' } }])
})

test('the 🕊️ pressed with nothing typed writes nothing; with a date, writes the date of death', () => {
  const s = setting()
  const pressed = toggleDied(grandparentsPage(s), s, 'mai')
  assert.deepEqual(read(pressed, 'mai'), ['Mai MM/DD/1934 🕊️ MM/DD/YYYY'])
  assert.deepEqual(answer(pressed, s, YES).writes, [])

  const dated = typing(s, pressed, ['mai', 'death', 'year', '2019'], ['mai', 'death', 'month', '07'])
  assert.deepEqual(answer(dated, s, YES).writes, [{ personId: 'mai', patch: { death: '2019-07' } }])
})

test('a date of death before the birthday is refused, and so is a birthday after the death', () => {
  const s = setting()
  const early = typing(s, toggleDied(grandparentsPage(s), s, 'mai'), ['mai', 'death', 'year', '1930'])
  assert.equal(saidOn(early, 'mai')?.words, 'That is before the date of birth.')

  const late = typing(s, grandparentsPage(s), ['hung', 'birth', 'year', '2005'])
  assert.equal(saidOn(late, 'hung')?.words, 'That is after the date of death.')
  // With the 🕊️ off there is no date of death to be after.
  const freed = typing(s, toggleDied(grandparentsPage(s), s, 'hung'), ['hung', 'birth', 'year', '2005'])
  assert.deepEqual(answer(freed, s, YES).writes, [{ personId: 'hung', patch: { birth: '2005-02-14', death: '' } }])
})

test('the 🕊️ pressed off and on again by mistake puts back the date of death the tree records', () => {
  const s = setting()
  const twice = toggleDied(toggleDied(grandparentsPage(s), s, 'hung'), s, 'hung')

  assert.deepEqual(read(twice, 'hung'), ['Hung 02/14/1930 🕊️ 08/09/2001'])
  assert.deepEqual(answer(twice, s, YES).writes, [])

  // Unless the birthday has meanwhile moved past it: then the line starts empty.
  const moved = typing(s, toggleDied(grandparentsPage(s), s, 'hung'), ['hung', 'birth', 'year', '2005'])
  assert.deepEqual(read(toggleDied(moved, s, 'hung'), 'hung'), ['Hung 02/14/2005 🕊️ MM/DD/YYYY'])
})

test('Skip, or "Skip to the tree", leaves every date on the page as it was', () => {
  const s = setting()
  const changed = typing(s, toggleDied(grandparentsPage(s), s, 'hung'), ['mai', 'birth', 'month', '05'])

  const skipped = answer(changed, s, SKIP)
  assert.deepEqual(skipped.writes, [])
  assert.equal(skipped.quiz.step.kind, 'cousins')
  assert.deepEqual(answer(changed, s, { kind: 'skipToTree' }).writes, [])
})

// ── A newer graph ─────────────────────────────────────────────────

/** The fixture with these people removed, as a collaborator would remove them. */
const without = (...ids: string[]) =>
  new FamilyGraph(
    PEOPLE.filter((p) => !ids.includes(p.id)),
    EDGES.filter((e) => !ids.includes(e.from) && !ids.includes(e.to)),
  )

test('someone removed from the tree while on a page drops out of it, and what was typed for them goes too', () => {
  const s = setting()
  const typed = typing(s, grandparentsPage(s), ['mai', 'birth', 'month', '05'], ['son', 'birth', 'year', '1931'])
  const later = setting({ graph: without('mai') })

  const settled = settle(typed, later)
  assert.deepEqual(read(settled).map((line) => line.split(' ')[0]), ['Hung', 'Son'])
  assert.deepEqual(answer(typed, later, YES).writes, [{ personId: 'son', patch: { birth: '1931' } }])
  // Back in the tree (an undo), she is not drawn onto a page already drawn.
  assert.deepEqual(read(settle(settled, s)).map((line) => line.split(' ')[0]), ['Hung', 'Son'])
})

test("the member's own person removed from the tree ends the quiz with nobody to frame", () => {
  const s = setting()
  const later = setting({ graph: without('kim') })

  assert.deepEqual(ending(settle(grandparentsPage(s), later)), NOBODY)
  assert.deepEqual(ending(settle(startQuiz(setting({ mine: 'kim' })), later)), NOBODY)
})

test('a graph that changed nothing the quiz shows hands back the very same quiz', () => {
  const s = setting()
  const quiz = grandparentsPage(s)
  assert.equal(settle(quiz, setting({ graph: without('nam') })), quiz)
})

test('a page left with nobody on it moves on as Skip would, writing nothing', () => {
  const s = setting()
  // Minh's grandparents' page shows Tam alone.
  const onTam = walk(s, me('minh'), SKIP, YES)
  const move = answer(onTam, setting({ graph: without('tam') }), YES)

  assert.equal(settle(onTam, setting({ graph: without('tam') })).step.kind, 'children')
  assert.deepEqual(move.writes, [])
})

test('a chosen cousin removed from the tree is passed over, and the count shrinks', () => {
  const s = setting()
  const onBao = answer(choosing(s, 'bao', 'lien', 'nam'), s, YES).quiz
  assert.equal(cousinLine(onBao), "Is this Bao's birthday? 1 of 3")

  assert.equal(cousinLine(settle(onBao, setting({ graph: without('lien') }))), "Is this Bao's birthday? 1 of 2")
  assert.equal(cousinLine(settle(onBao, setting({ graph: without('bao') }))), "Is this Lien's birthday? 1 of 2")
  const skipped = answer(onBao, setting({ graph: without('lien') }), SKIP).quiz
  assert.equal(cousinLine(skipped), "Is this Nam's birthday? 2 of 2")
})

// ── Back ──────────────────────────────────────────────────────────

const BACK: Answer = { kind: 'back' }

test('Back goes to the step before, all the way to page 1, which then says who the member is', () => {
  assert.deepEqual(route(setting(), me('kim'), SKIP, YES, YES, BACK, BACK, BACK, BACK, BACK), [
    'name',
    'photo',
    'parents',
    'grandparents',
    'cousins',
    'grandparents',
    'parents',
    'photo',
    'name',
    'name',
  ])
  const first = walk(setting(), me('kim'), BACK).step
  assert.equal(first.kind === 'name' && first.question, "You're Kim")
})

test('Back to a saved page shows its dates as the tree now has them, with nothing typed and nothing written', () => {
  const s = setting()
  const saved = typing(s, toggleDied(grandparentsPage(s), s, 'hung'), ['mai', 'birth', 'month', '05'])
  const onwards = answer(saved, s, YES).quiz

  // The tree after the save went through.
  const after = setting({
    graph: new FamilyGraph(
      PEOPLE.map((p) => (p.id === 'mai' ? { ...p, birth: '1934-05' } : p.id === 'hung' ? { ...p, death: '' } : p)),
      EDGES,
    ),
  })
  const back = answer(onwards, after, BACK)
  assert.deepEqual(read(back.quiz), ['Hung 02/14/1930', 'Mai 05/DD/1934', 'Son "Tết 1931" MM/DD/YYYY'])
  assert.deepEqual(back.writes, [])
  assert.deepEqual(answer(back.quiz, after, YES).writes, [])
})

test('Back from the first cousin returns to the cousins page with the same cousins chosen', () => {
  const s = setting()
  const onBao = answer(choosing(s, 'nam', 'bao'), s, YES).quiz
  const nextCousin = answer(onBao, s, SKIP).quiz

  assert.equal(cousinLine(answer(nextCousin, s, BACK).quiz), "Is this Bao's birthday? 1 of 2")
  const page = answer(onBao, s, BACK).quiz.step
  assert.deepEqual(page.kind === 'cousins' && page.chosen, ['bao', 'nam'])
})

test('an answer that is not one the step on screen offers changes nothing', () => {
  const s = setting()
  const onGrandparents = grandparentsPage(s)
  for (const stray of [NOT_QUITE, NONE_OF_THEM, me('an'), { kind: 'notInTree' } as Answer]) {
    assert.equal(answer(onGrandparents, s, stray).quiz.step, onGrandparents.step, stray.kind)
  }
  const onParents = walk(s, me('kim'), SKIP)
  assert.equal(answer(onParents, s, NONE_OF_THEM).quiz.step, onParents.step)
  assert.equal(answer(walk(s), s, YES).quiz.step.kind, 'name')
  // Nobody can be someone the tree no longer has.
  assert.equal(answer(walk(s), setting({ graph: without('kim') }), me('kim')).quiz.step.kind, 'name')
})
