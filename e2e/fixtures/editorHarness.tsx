// Test fixture: mounts the REAL <Editor> with a stubbed useFamilyTree result, so e2e
// specs can drive the production ReactFlow wiring without auth, server or Yjs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/index.css'
import '../../src/family-tree/family-tree.css'
import { Editor } from '../../src/family-tree/Editor'
import { FamilyGraph } from '../../src/family-tree/familyGraph'
import type { ActiveUser } from '../../src/family-tree/activeUsers'
import { can as roleCan, type Permission, type Role } from '../../src/family-tree/permissions'
import { photoFailureSentence } from '../../src/family-tree/photoCheck'
import type { UseFamilyTree } from '../../src/family-tree/useFamilyTree'
import type { PersonNode, RelationEdge, TreeState } from '../../src/family-tree/types'
import type { UnionKind } from '../../src/family-tree/relations'
import type { Sex } from '../../src/family-tree/sex'

function person(id: string, name: string, x: number, y: number, sex: Sex = ''): PersonNode {
  return { id, name, nicknames: [], birth: '1900', death: '', notes: '', photoUrl: '', sex, x, y }
}

/**
 * Several fixtures behind one page (`?sides`, `?clan` and others below). The default
 * is a single node, which is what the
 * drag specs measure against — seeding a family into it would change the numbers
 * they assert. `?family` adds Ann, who is with Bob and was previously with
 * Tyler: enough shape that a spec can tell her two couples apart. Cara is the
 * child of Ann and Bob, and Dan has Ann as his only recorded parent, so the
 * descendants list has both shapes of row in it.
 */
const FAMILY = new URLSearchParams(window.location.search).has('family')

/**
 * `?refuse` makes the app decline every removal, the way it does when the
 * keyboard shortcut is suppressed or a delete fails on the server. Nothing but
 * the app may take a person off the canvas, so under this flag the canvas must
 * not change no matter what the user presses.
 */
const REFUSE_REMOVAL = new URLSearchParams(window.location.search).has('refuse')

/**
 * `?mobile` forces the editor's mobile shell — the bottom sheet instead of the
 * sidebar — regardless of the window size, so a touch spec drives the same
 * layout a phone gets. useFamilyTree derives this from the viewport width
 * (`vw < 780`); the harness has no window listener, so it is a flag.
 */
const MOBILE = new URLSearchParams(window.location.search).has('mobile')

/**
 * `?viewer` mounts the same editor for someone who may only read. The role is
 * the only thing that changes: what it costs them is decided by permissions.ts
 * and the editor, which is what the read-only specs are checking.
 */
const ROLE: Role = new URLSearchParams(window.location.search).has('viewer') ? 'viewer' : 'editor'

/**
 * `?gone` is the editor once its tree has been deleted: the canvas stays and only
 * reading is left, which is the same answer useFamilyTree's `can` gives. Leaving
 * is recorded as an action, because that is the one thing still there to do.
 */
const GONE = new URLSearchParams(window.location.search).has('gone')

/**
 * `?present` fills the top bar the way a busy tree does: three relatives here
 * at once, and a tree name too long for a phone's bar. Everything else in the
 * bar (the view switch, the people present and Share) has to stay in it and
 * pressable; only the name may give way. Without it nobody else is present and
 * the name is short, and a bar that fits proves nothing.
 */
const PRESENT = new URLSearchParams(window.location.search).has('present')

const PRESENT_USERS: ActiveUser[] = [
  { clientId: 1, userId: 'u-mai', name: 'Mai', color: '#7a9e7e', sessions: 1 },
  { clientId: 2, userId: 'u-long', name: 'Long', color: '#b07d62', sessions: 1 },
  { clientId: 3, userId: 'u-thu', name: 'Thu', color: '#6b7fa8', sessions: 2 },
]

/**
 * `?apply` makes the ＋ chips actually mint a person and their edges, the way
 * TreeSession.runAddRelative does, instead of only recording the action.
 *
 * The recording default is what the panel specs measure — which union a control
 * fired on — and seeding new people into them would change every list they
 * assert. But a chip that changes nothing cannot show what happens to the canvas
 * when the people and the markers between them both change, which is the whole
 * of what the canvas has to get right. So: same harness, two behaviours.
 */
const APPLY = new URLSearchParams(window.location.search).has('apply')

/**
 * Photos. Photo reads are the spec's to answer (`page.route` on the address);
 * nothing here fetches one.
 *
 *  - `?photo` gives the first person a photo address in this tree, PHOTO_SEEDED.
 *    `?photo=<value>` gives them that value instead, for a field that is not an
 *    address (a full URL written before addresses existed).
 *  - `?photoFail` makes setting a photo fail, the way a refused upload does: it
 *    answers false and puts the reason where the session puts it, `state.error`.
 *  - `?me=<personId>` is the person this member has marked as themselves.
 *  - `?taken=<personId>` is a person some other member has marked.
 *
 * The three photo commands are recorded in the actions readout, a photo with its
 * type, byte size and pixel dimensions: `setPhoto ann image/jpeg 1234B 320x320`,
 * `removePhoto ann`, `markSelf ann` (or `markSelf none`). Under `?apply` they are
 * also applied: a set photo gets the address PHOTO_ADDRESS_PREFIX + a counter.
 * The last picture handed to set-photo is `window.lastPhoto`, for a spec to
 * read its pixels.
 */
const PARAMS = new URLSearchParams(window.location.search)
const PHOTO = PARAMS.has('photo')
const PHOTO_FAIL = PARAMS.has('photoFail')
const ME = PARAMS.get('me') || null
const TAKEN = PARAMS.getAll('taken').filter(Boolean)

const HARNESS_TREE_ID = 't-harness'

/**
 * The share dialog's link. `?noClipboard` stands in for a browser that refuses
 * the clipboard. Copying, sending and "Manage tree’s access" are recorded in
 * the actions readout. (No unconfirmed account here: what the dialog shows one
 * asks the AuthProvider this harness does not have.) "Quiz them when they
 * join" swaps in a link of its own, as the app mints a new one.
 */
const NO_CLIPBOARD = PARAMS.has('noClipboard')
const HARNESS_LINK = 'http://localhost:5173/?join=harness-token-8f2c41d9e7'
const HARNESS_QUIZ_LINK = 'http://localhost:5173/?join=harness-quiz-token-3b7e90a1c4'
const PHOTO_ADDRESS_PREFIX = `/trees/${HARNESS_TREE_ID}/photos/`
const PHOTO_SEEDED = PARAMS.get('photo') || `${PHOTO_ADDRESS_PREFIX}seeded`

/**
 * `?quiz` is a tree opened by a quiz link: the join said so, and the quiz is
 * waiting to be asked. In the initial state, because here the first snapshot
 * is in from the first render. Ending the quiz is `endQuiz`, as in the app.
 * `?clan` has a member with the shape the whole walk needs: Lena, with two
 * parents, grandparents on her mother's side, and a child.
 */
const QUIZ = PARAMS.has('quiz')

/** "320x320", or "?x?" when the browser cannot open the picture. */
async function pixelSize(picture: Blob): Promise<string> {
  try {
    const bitmap = await createImageBitmap(picture)
    const size = `${bitmap.width}x${bitmap.height}`
    bitmap.close()
    return size
  } catch {
    return '?x?'
  }
}

/**
 * `?sides` seeds three generations either side of one child: two families at the
 * bottom of the tree, each with grandparents above, which `?family` has none of.
 *
 * A flag of its own rather than a deeper `?family`: the panel and chip specs
 * assert against that seed's exact rows and counts.
 *
 *   Maya══Miguel                 Pia══Paul
 *        │                           │
 *   ┌────┴─────┐                     │
 *  Alice══Uwe  Mona════════════════Dave
 *        │           │
 *      Cleo      ┌───┴───┐
 *                Kim    Sara
 */
const SIDES = new URLSearchParams(window.location.search).has('sides')

const SIDES_PEOPLE: PersonNode[] = [
  person('maya', 'Maya', 120, 60, 'female'),
  person('miguel', 'Miguel', 320, 60, 'male'),
  person('pia', 'Pia', 760, 60, 'female'),
  person('paul', 'Paul', 960, 60, 'male'),
  person('alice', 'Alice', 60, 240, 'female'),
  person('uwe', 'Uwe', 240, 240, 'male'),
  person('mona', 'Mona', 460, 240, 'female'),
  person('dave', 'Dave', 700, 240, 'male'),
  person('cleo', 'Cleo', 140, 420),
  person('kim', 'Kim', 460, 420),
  person('sara', 'Sara', 680, 420),
]

const SIDES_EDGES: RelationEdge[] = [
  { id: 'u-mg', from: 'maya', to: 'miguel', kind: 'union', unionKind: 'marriage' },
  { id: 'u-pg', from: 'pia', to: 'paul', kind: 'union', unionKind: 'marriage' },
  { id: 'u-au', from: 'alice', to: 'uwe', kind: 'union', unionKind: 'marriage' },
  { id: 'u-md', from: 'mona', to: 'dave', kind: 'union', unionKind: 'marriage' },
  { id: 'p-alice-maya', from: 'maya', to: 'alice', kind: 'parent' },
  { id: 'p-alice-miguel', from: 'miguel', to: 'alice', kind: 'parent' },
  { id: 'p-mona-maya', from: 'maya', to: 'mona', kind: 'parent' },
  { id: 'p-mona-miguel', from: 'miguel', to: 'mona', kind: 'parent' },
  { id: 'p-dave-pia', from: 'pia', to: 'dave', kind: 'parent' },
  { id: 'p-dave-paul', from: 'paul', to: 'dave', kind: 'parent' },
  { id: 'p-cleo-alice', from: 'alice', to: 'cleo', kind: 'parent' },
  { id: 'p-cleo-uwe', from: 'uwe', to: 'cleo', kind: 'parent' },
  { id: 'p-kim-mona', from: 'mona', to: 'kim', kind: 'parent' },
  { id: 'p-kim-dave', from: 'dave', to: 'kim', kind: 'parent' },
  { id: 'p-sara-mona', from: 'mona', to: 'sara', kind: 'parent' },
  { id: 'p-sara-dave', from: 'dave', to: 'sara', kind: 'parent' },
]

/**
 * `?names` seeds the names the node has to work hardest to show: a four-word
 * Vietnamese name, an English surname that fills a line on its own, and a
 * one-word name that must not end up on the wrong line. The other fixtures are
 * all short single names, so this is the only place the two-line split and the
 * shrink-to-fit are under any pressure.
 */
const NAMES = new URLSearchParams(window.location.search).has('names')

const NAMES_PEOPLE: PersonNode[] = [
  person('long', 'Nguyễn Thị Minh Khai', 120, 120, 'female'),
  person('wide', 'Bartholomew Cunningham', 380, 120, 'male'),
  person('one', 'Cher', 640, 120),
]

/**
 * `?crowd` seeds the only thing search has anything to say about: a list of
 * names long enough, and alike enough, to rank.
 *
 * A flag of its own because every other fixture is three to eleven short,
 * distinct, unaccented names — enough to show that a box filters, and nothing at
 * all about folding, ranking, duplicates or a cap. Here every rule has something
 * to bite on: three Nguyễns (one of them typed without its marks), a Đỗ that no
 * decomposition takes apart, ơ and ư in Hương, `An` exactly inside `Nguyễn Văn
 * An`, three names that all begin `Ann`, two people who share a name outright,
 * one person nobody has named, and thirteen names containing an `a` — more than
 * the list shows at once.
 *
 * Kim is parked far to the right, past anything on screen at zoom 1, so that
 * picking a result has somewhere to travel to. The one parent edge is there so a
 * row has a relationship to state and not only dates.
 */
const CROWD = new URLSearchParams(window.location.search).has('crowd')

const dated = (id: string, name: string, x: number, y: number, birth = '', death = '', nicknames: string[] = []): PersonNode => ({
  id,
  name,
  nicknames,
  birth,
  death,
  notes: '',
  photoUrl: '',
  sex: '',
  x,
  y,
})

const CROWD_PEOPLE: PersonNode[] = [
  dated('nguyen-1', 'Nguyễn Thị Minh Khai', 60, 60, '1952'),
  dated('nguyen-2', 'Nguyễn Văn An', 240, 60, '1950', '2011'),
  dated('nguyen-3', 'Nguyen Bao', 420, 60, '1978'),
  dated('do', 'Đỗ Thanh Hà', 600, 60, '1981'),
  dated('huong', 'Hương Trần', 60, 180, '1985'),
  dated('an', 'An', 240, 180, '1990'),
  dated('ann', 'Ann', 420, 180),
  dated('anna', 'Anna', 600, 180),
  dated('annabel', 'Annabel', 60, 300),
  dated('bob-1', 'Bob Smith', 240, 300, '1944'),
  dated('bob-2', 'Bob Smith', 420, 300, '1988'),
  dated('unnamed', '', 600, 300),
  dated('alice', 'Alice', 60, 420),
  dated('alina', 'Alina', 240, 420),
  dated('alana', 'Alana', 420, 420),
  dated('amara', 'Amara', 600, 420),
  dated('kim', 'Kim', 2600, 180),
]

const CROWD_EDGES: RelationEdge[] = [
  { id: 'p-khai', from: 'nguyen-2', to: 'nguyen-1', kind: 'parent' },
]

/**
 * `?clan` seeds four generations, which is what stepping through a tree family
 * by family needs and no other fixture has: three families at the bottom to
 * step between, a generation above them to climb to, and another above that.
 *
 *              Gus══Greta
 *                  │
 *              ┌───┴────┐
 *  Khai·Bart  Ivan     Hana══Hugo
 *      │                    │
 *      │       ┌────────────┼─────────┬───────┐
 *     Leo═════Lena      Mark══Mia    Nora   Quinn
 *          │                 │                │
 *        Olga        Abe … Gil (seven)      Rita
 *
 * The three stops, left to right: Leo and Lena with Olga, Mark and Mia with
 * their seven, Quinn alone with Rita. Three things here are on purpose:
 *
 *  - Nora and Ivan have no children and a brother or sister who does, so
 *    neither is in any family the arrows stop at.
 *  - The seven stand 1340px across: wider than a phone shows at the smallest
 *    zoom a pinch reaches, so framing them has to go past it.
 *  - Leo's parents carry the two longest names in the harness, so the note
 *    about him has to cut them short on a phone. They were never recorded as a
 *    couple, which is the other way a family comes to exist.
 */
const CLAN = new URLSearchParams(window.location.search).has('clan')

const SEVEN = ['Abe', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gil']

const CLAN_PEOPLE: PersonNode[] = [
  person('gus', 'Gus', 600, 0),
  person('greta', 'Greta', 800, 0),
  person('khai', 'Nguyễn Thị Minh Khai', -200, 180),
  person('bart', 'Bartholomew Cunningham', 0, 180),
  person('ivan', 'Ivan', 500, 180),
  person('hana', 'Hana', 900, 180),
  person('hugo', 'Hugo', 1100, 180),
  person('leo', 'Leo', 0, 360),
  person('lena', 'Lena', 200, 360),
  person('mark', 'Mark', 900, 360),
  person('mia', 'Mia', 1100, 360),
  person('nora', 'Nora', 1900, 360),
  person('quinn', 'Quinn', 2100, 360),
  person('olga', 'Olga', 100, 540),
  ...SEVEN.map((name, i) => person(name.toLowerCase(), name, 400 + i * 200, 540)),
  person('rita', 'Rita', 2100, 540),
]

const bothParents = (a: string, b: string, child: string): RelationEdge[] => [
  { id: `p-${child}-${a}`, from: a, to: child, kind: 'parent' },
  { id: `p-${child}-${b}`, from: b, to: child, kind: 'parent' },
]

const CLAN_EDGES: RelationEdge[] = [
  { id: 'u-gg', from: 'gus', to: 'greta', kind: 'union', unionKind: 'marriage' },
  { id: 'u-hh', from: 'hana', to: 'hugo', kind: 'union', unionKind: 'marriage' },
  { id: 'u-ll', from: 'leo', to: 'lena', kind: 'union', unionKind: 'marriage' },
  { id: 'u-mm', from: 'mark', to: 'mia', kind: 'union', unionKind: 'marriage' },
  ...bothParents('gus', 'greta', 'ivan'),
  ...bothParents('gus', 'greta', 'hana'),
  ...bothParents('khai', 'bart', 'leo'),
  ...['lena', 'mark', 'nora', 'quinn'].flatMap((child) => bothParents('hana', 'hugo', child)),
  ...bothParents('leo', 'lena', 'olga'),
  ...SEVEN.flatMap((name) => bothParents('mark', 'mia', name.toLowerCase())),
  { id: 'p-rita-quinn', from: 'quinn', to: 'rita', kind: 'parent' },
]

/**
 * `?apart` is a couple a screen away from their children, as a parent with three
 * partners has: Cat stands among hers, and Sam and Sue, her children by Lin,
 * stand in a group of their own to the right. Cat's parents stand over her.
 *
 *   Nan══Pop            (over Cat)
 *     │
 *   Cat═Mid═Lin                                   Sam  Sue
 */
const APART = new URLSearchParams(window.location.search).has('apart')

const APART_PEOPLE: PersonNode[] = [
  person('nan', 'Nan', -100, 0, 'female'),
  person('pop', 'Pop', 100, 0, 'male'),
  person('cat', 'Cat', 0, 180, 'female'),
  person('mid', 'Mid', 200, 180, 'male'),
  person('lin', 'Lin', 400, 180, 'female'),
  person('sam', 'Sam', 3000, 360, 'male'),
  person('sue', 'Sue', 3200, 360, 'female'),
]

const APART_EDGES: RelationEdge[] = [
  { id: 'u-np', from: 'nan', to: 'pop', kind: 'union', unionKind: 'marriage' },
  { id: 'u-cm', from: 'cat', to: 'mid', kind: 'union', unionKind: 'formerMarriage' },
  { id: 'u-cl', from: 'cat', to: 'lin', kind: 'union', unionKind: 'formerMarriage' },
  ...bothParents('nan', 'pop', 'cat'),
  ...bothParents('cat', 'lin', 'sam'),
  ...bothParents('cat', 'lin', 'sue'),
]

/**
 * `?calendar` seeds every kind of date the Calendar view and a person's entry
 * have something different to say about. Nobody is related to anybody: what is
 * under test is the dates, and a family would only add rows the specs have to
 * step round.
 *
 * **The dates are written against a today of 2026-11-07 (a Saturday), local
 * time.** A spec using this seed must fix the clock to that day before the page
 * loads (`page.clock.setFixedTime(new Date('2026-11-07T12:00:00'))`), or "today",
 * "tomorrow" and every age move with the real date. The year ahead from there
 * runs to 2027-11-06, and holds a February with no 29th.
 *
 * Living, each with a birthday:
 *   Hana   1952-11-07  today, turns 74
 *   Theo   1985-11-08  tomorrow, turns 41
 *   Lucy   2001-11-20  later this month, turns 25
 *   Omar   1960-12-03  next month, turns 66
 *   Ines   1978-01-15  January 2027, turns 49
 *   Pip    1996-02-29  a leap day: listed on February 28, 2027, turns 31
 *   Rosa   --07-04     a birthday with no year, so no age
 *
 * Living, with no birthday recorded:
 *   Sam    1990        a year of birth alone
 *   Vy     3:4:1980    a legacy birth, written before dates had fields
 *   Ezra   (nothing)   nothing recorded at all
 *
 * Not living, so only under Everyone:
 *   Bao    1940-03-12, died 2011-11-23  a birthday ("born 1940") and an
 *          anniversary this November ("died 2011 · 15 years")
 *   Duc    1915, died 1998              a year of death alone: no anniversary,
 *          and no birthday either, so he joins the people with none
 *   Kim    1931-09-10, died --05-20     a day and month of death with no year:
 *          a birthday, and no anniversary
 *   Agnes  1880-06-15                   no death recorded, but born too long
 *          ago to be living (147 at her birthday in June 2027): "born 1880"
 *
 * So Living lists seven birthdays and three people with none; Everyone adds
 * three birthdays and one anniversary, and a fourth person with none.
 */
const CALENDAR = new URLSearchParams(window.location.search).has('calendar')

const CALENDAR_DATES: Array<[id: string, name: string, birth: string, death: string]> = [
  ['hana', 'Hana', '1952-11-07', ''],
  ['theo', 'Theo', '1985-11-08', ''],
  ['lucy', 'Lucy', '2001-11-20', ''],
  ['omar', 'Omar', '1960-12-03', ''],
  ['ines', 'Ines', '1978-01-15', ''],
  ['pip', 'Pip', '1996-02-29', ''],
  ['rosa', 'Rosa', '--07-04', ''],
  ['sam', 'Sam', '1990', ''],
  ['vy', 'Vy', '3:4:1980', ''],
  ['ezra', 'Ezra', '', ''],
  ['bao', 'Bao', '1940-03-12', '2011-11-23'],
  ['duc', 'Duc', '1915', '1998'],
  ['kim', 'Kim', '1931-09-10', '--05-20'],
  ['agnes', 'Agnes', '1880-06-15', ''],
]

// Four to a row, clear of each other and of the sidebar when it opens.
const CALENDAR_PEOPLE: PersonNode[] = CALENDAR_DATES.map(([id, name, birth, death], i) =>
  dated(id, name, 40 + (i % 4) * 180, 40 + Math.floor(i / 4) * 130, birth, death),
)

const ADA = person('p1', 'Ada', 120, 120)

const FAMILY_PEOPLE: PersonNode[] = [
  ADA,
  person('ann', 'Ann', 320, 120),
  person('bob', 'Bob', 520, 120),
  person('tyler', 'Tyler', 720, 120),
  person('cara', 'Cara', 420, 300),
  person('dan', 'Dan', 240, 300),
]

const FAMILY_EDGES: RelationEdge[] = [
  { id: 'u-bob', from: 'ann', to: 'bob', kind: 'union', unionKind: 'marriage' },
  { id: 'u-tyler', from: 'ann', to: 'tyler', kind: 'union', unionKind: 'formerMarriage' },
  { id: 'p-cara-ann', from: 'ann', to: 'cara', kind: 'parent' },
  { id: 'p-cara-bob', from: 'bob', to: 'cara', kind: 'parent' },
  { id: 'p-dan-ann', from: 'ann', to: 'dan', kind: 'parent' },
]

/**
 * One row per seed, first match wins. A chain of ternaries was fine at three and
 * is not at five: a new fixture should be one line, not another level of nesting.
 */
const SEEDS: Array<{ on: boolean; people: PersonNode[]; edges: RelationEdge[] }> = [
  { on: NAMES, people: NAMES_PEOPLE, edges: [] },
  { on: SIDES, people: SIDES_PEOPLE, edges: SIDES_EDGES },
  { on: CROWD, people: CROWD_PEOPLE, edges: CROWD_EDGES },
  { on: CLAN, people: CLAN_PEOPLE, edges: CLAN_EDGES },
  { on: APART, people: APART_PEOPLE, edges: APART_EDGES },
  { on: CALENDAR, people: CALENDAR_PEOPLE, edges: [] },
  { on: FAMILY, people: FAMILY_PEOPLE, edges: FAMILY_EDGES },
]

const SEED = SEEDS.find((seed) => seed.on) ?? { on: true, people: [ADA], edges: [] }
const SEED_PEOPLE = PHOTO
  ? SEED.people.map((p, i) => (i === 0 ? { ...p, photoUrl: PHOTO_SEEDED } : p))
  : SEED.people
const SEED_EDGES = SEED.edges

/** Mirrors TreeSession's generation/sibling offsets closely enough to lay out. */
const OFFSET = { generation: 180, sibling: 200 }

let minted = 0

/**
 * The edges TreeSession.runAddRelative would record for a newly minted relative.
 *
 * The co-parent rule is the one worth mirroring exactly: a child picks up the
 * anchor's partner as a second parent only when there is exactly one partner, so
 * the marker the child hangs off is the couple's rather than a guess.
 */
function relativeEdges(
  anchorId: string,
  id: string,
  relative: string,
  kind: UnionKind | undefined,
  existing: RelationEdge[],
): RelationEdge[] {
  switch (relative) {
    case 'partner':
      return [{ id: `u-${id}`, from: anchorId, to: id, kind: 'union', unionKind: kind ?? 'marriage' }]
    case 'parent':
      return [{ id: `p-${id}`, from: id, to: anchorId, kind: 'parent' }]
    case 'sibling':
      return existing
        .filter((e) => e.kind === 'parent' && e.to === anchorId)
        .map((e) => ({ id: `p-${id}-${e.from}`, from: e.from, to: id, kind: 'parent' as const }))
    default: {
      const rows: RelationEdge[] = [{ id: `p-${id}`, from: anchorId, to: id, kind: 'parent' }]
      const partners = existing
        .filter((e) => e.kind === 'union' && (e.from === anchorId || e.to === anchorId))
        .map((e) => (e.from === anchorId ? e.to : e.from))
      if (partners.length === 1) {
        rows.push({ id: `p-${id}-${partners[0]}`, from: partners[0], to: id, kind: 'parent' })
      }
      return rows
    }
  }
}

/**
 * The readouts the specs read state from, laid over the foot of the page. They
 * let presses through: a long one wraps upwards over the canvas, and the bar at
 * the bottom of it has to stay something a spec can press.
 */
const READOUT = { position: 'fixed', left: 0, zIndex: 99, font: '12px monospace', pointerEvents: 'none' } as const

function Harness() {
  const [nodes, setNodes] = useState<PersonNode[]>(SEED_PEOPLE)
  const [edges, setEdges] = useState<RelationEdge[]>(SEED_EDGES)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  // addRelative is memoized on nothing that changes, the way useFamilyTree's is;
  // it reads who is selected through a ref rather than closing over it.
  const selectedRef = useRef<string | null>(null)

  // every moveNode commit is recorded so specs can assert the canvas commits
  // on drop rather than on every drag frame
  const [commits, setCommits] = useState<string[]>([])

  // Every viewport the canvas publishes, so a spec can see a pan land — and see
  // anything that pulls the viewport back afterwards.
  const [viewports, setViewports] = useState<string[]>([])

  // Relationship actions are recorded rather than applied: this harness has no
  // TreeSession, and what a spec needs to see is which union each control fired on.
  const [actions, setActions] = useState<string[]>([])
  const note = useCallback((entry: string) => setActions((l) => [...l, entry]), [])

  // The share dialog, open or not, and what it has been asked to do.
  const [sharing, setSharing] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [inviteQuiz, setInviteQuiz] = useState(false)
  const [quizPending, setQuizPending] = useState(QUIZ)
  const endQuiz = useCallback(() => setQuizPending(false), [])
  // Stable identities, like useFamilyTree's useCallbacks: the canvas memoizes its
  // node handlers on these, and a fresh closure per render would re-sync the
  // canvas from app state on every keystroke — hiding exactly the bug where the
  // canvas and app state disagree.
  const removeNode = useCallback(
    (id: string) => {
      note(`removeNode ${id}`)
      if (!REFUSE_REMOVAL) setNodes((ns) => ns.filter((n) => n.id !== id))
    },
    [note],
  )
  // Mirrors useFamilyTree. On a phone, selecting someone also grows the sheet
  // round their entry, which shrinks the canvas — and what the canvas does when
  // it is resized mid-gesture is the whole of what the touch specs are checking.
  const selectNode = useCallback((id: string | null) => {
    selectedRef.current = id
    setSelectedId(id)
  }, [])

  const addRelative = useCallback(
    (relative: string, kind?: UnionKind) => {
      note(`addRelative ${relative} ${kind ?? '-'}`)
      const anchorId = selectedRef.current
      if (!APPLY || !anchorId) return

      // Named rather than random, so a spec can say which lines it expects the
      // canvas to be drawing afterwards.
      const id = `n${++minted}`
      setNodes((ns) => {
        const anchor = ns.find((n) => n.id === anchorId)
        if (!anchor) return ns
        const at =
          relative === 'child'
            ? { x: anchor.x, y: anchor.y + OFFSET.generation }
            : relative === 'parent'
              ? { x: anchor.x, y: anchor.y - OFFSET.generation }
              : { x: anchor.x + OFFSET.sibling, y: anchor.y }
        return [...ns, person(id, 'New person', at.x, at.y)]
      })
      setEdges((es) => [...es, ...relativeEdges(anchorId, id, relative, kind, es)])
    },
    [note],
  )

  // Recording a parentage between two people who are both already here, in
  // either direction. Recorded always, and under ?apply drawn as well: what a
  // person is offered next — no ＋ parent once there are two — depends on the
  // link having landed, and a readout alone cannot show that.
  const link = useCallback(
    (entry: string, parentId: string | null, childId: string | null) => {
      note(entry)
      if (!APPLY || !parentId || !childId) return
      setEdges((es) => [...es, { id: `p-${childId}-${parentId}`, from: parentId, to: childId, kind: 'parent' }])
    },
    [note],
  )
  const addParent = useCallback(
    (parentId: string) => link(`addParent ${parentId}`, parentId, selectedRef.current),
    [link],
  )
  const addExistingChild = useCallback(
    (childId: string) => link(`addExistingChild ${childId}`, selectedRef.current, childId),
    [link],
  )
  const removeParent = useCallback((parentId: string) => note(`removeParent ${parentId}`), [note])

  // A collaborator's edit, as the editor meets it: the tree changes underneath
  // without anything here having been pressed. A spec calls these from the
  // page, so it does not have to go through the details panel — whose markup is
  // not what such a spec is about — to make a parentage appear or disappear.
  useEffect(() => {
    const collaborator = {
      link: (parentId: string, childId: string) =>
        setEdges((es) => [...es, { id: `p-${childId}-${parentId}`, from: parentId, to: childId, kind: 'parent' }]),
      unlink: (parentId: string, childId: string) =>
        setEdges((es) => es.filter((e) => !(e.kind === 'parent' && e.from === parentId && e.to === childId))),
    }
    Object.assign(window, { collaborator })
  }, [])

  const moveNode = useCallback((id: string, x: number, y: number) => {
    setCommits((l) => [...l, `${id}@${Math.round(x)},${Math.round(y)}`])
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, x, y } : n)))
  }, [])

  // Gated on ?apply like addRelative: the panel specs record which field changed
  // without seeding it back into state, but a spec checking that editing a field
  // actually changes what the canvas (or search) sees needs the write to land.
  const updateNode = useCallback((id: string, patch: Partial<PersonNode>) => {
    if (!APPLY) return
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)))
  }, [])

  // The photo commands, as useFamilyTree exposes them. Recorded always, applied
  // under ?apply, the way updateNode is.
  const [myPersonId, setMyPersonId] = useState<string | null>(ME)
  const [error, setError] = useState<string | null>(null)
  const photos = useRef(0)

  const setPhotoFromPicture = useCallback(
    async (id: string, picture: Blob) => {
      // Kept for a spec to look inside: which part of a picture was cropped
      // shows only in its pixels.
      Object.assign(window, { lastPhoto: picture })
      note(`setPhoto ${id} ${picture.type || '-'} ${picture.size}B ${await pixelSize(picture)}`)
      if (PHOTO_FAIL) {
        setError(photoFailureSentence(null, 'photo'))
        return false
      }
      if (APPLY) {
        const address = `${PHOTO_ADDRESS_PREFIX}h${++photos.current}`
        setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, photoUrl: address } : n)))
      }
      return true
    },
    [note],
  )
  const removePhoto = useCallback(
    (id: string) => {
      note(`removePhoto ${id}`)
      if (APPLY) setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, photoUrl: '' } : n)))
    },
    [note],
  )
  const markSelf = useCallback(
    async (id: string | null) => {
      note(`markSelf ${id ?? 'none'}`)
      if (id !== null && TAKEN.includes(id)) return 'taken' as const
      if (APPLY) setMyPersonId(id)
      return 'ok' as const
    },
    [note],
  )

  // One per snapshot, the way TreeSession hands one out: rebuilding it every render
  // would make everything derived from it — the junctions between parents included —
  // look new on every keystroke.
  const graph = useMemo(() => new FamilyGraph(nodes, edges), [nodes, edges])
  const selected = nodes.find((n) => n.id === selectedId) ?? null

  const state: TreeState = {
    route: 'editor',
    treeName: PRESENT ? 'The Nguyễn and Cunningham Family Tree' : 'Harness Tree',
    treeId: HARNESS_TREE_ID,
    shareRole: 'Can edit',
    selectedId,
    role: ROLE,
    inviteRole: 'editor',
    inviteQuiz,
    quizPending,
    sharing,
    // `?fresh` is a tree with no viewport kept, as one just opened is.
    viewport: PARAMS.has('fresh') ? undefined : { x: 0, y: 0, zoom: 1 },
    nodes,
    edges,
    loading: false,
    error,
    treeGone: GONE ? 'deleted' : null,
    marks: { mine: myPersonId, taken: TAKEN },
  }

  const noop = () => {}
  const ft = {
    state,
    graph,
    can: (permission: Permission) => (!GONE || permission === 'viewTree') && roleCan(ROLE, permission),
    isMobile: MOBILE,
    activeUsers: PRESENT ? PRESENT_USERS : [],
    linkCopied,
    treeLink: inviteQuiz ? HARNESS_QUIZ_LINK : HARNESS_LINK,
    inviteFailed: false,
    inviteRoles: ['viewer', 'commenter', 'editor'],
    mustConfirmEmail: false,
    rootRef,
    moveNode,
    selectNode: selectNode,
    go: GONE ? (route: string) => note(`go ${route}`) : noop,
    reset: noop,
    undo: noop,
    addPerson: noop,
    removeNode,
    updateNode,
    setPhotoFromPicture,
    removePhoto,
    markSelf,
    setUnionKind: (unionId: string, kind: UnionKind) => note(`setKind ${unionId} ${kind}`),
    addUnionWith: (partnerId: string, kind: UnionKind) => note(`addUnion ${partnerId} ${kind}`),
    removeUnion: (unionId: string) => note(`removeUnion ${unionId}`),
    addParent,
    addExistingChild,
    removeParent,
    addChildToUnion: async (unionId: string) => note(`addChild ${unionId}`),
    addChildToPerson: async (personId: string) => note(`addChild alone ${personId}`),
    addRelative,
    layoutNodes: async () => {},
    setViewport: (v: { x: number; y: number; zoom: number }) =>
      setViewports((l) => [...l, `${Math.round(v.x)},${Math.round(v.y)}@${v.zoom.toFixed(2)}`]),
    copyLink: async () => {
      note('copyLink')
      if (NO_CLIPBOARD) return false
      setLinkCopied(true)
      return true
    },
    sendLink: async () => note('sendLink'),
    retryInvite: noop,
    cycleRole: noop,
    toggleInviteQuiz: () => setInviteQuiz((on) => !on),
    setTreeName: noop,
    startCreate: async () => {},
    openSharing: (treeId: string) => {
      setSharing(false)
      note(`openSharing ${treeId}`)
    },
    openShareDialog: () => setSharing(true),
    closeShareDialog: () => setSharing(false),
    openTree: noop,
    joinAndOpen: noop,
    endQuiz,
  } as unknown as UseFamilyTree

  return (
    <>
      {/* FamilyTreeApp wraps every screen in .ft-root, and .ft-editor is
          positioned against it — so the harness must have it too, or the canvas
          is sized by the window instead and mobile height bugs vanish. */}
      <div ref={rootRef} className="ft-root">
        <Editor {...ft} />
      </div>
      <div
        data-testid="committed"
        style={{ ...READOUT, bottom: 0 }}
      >
        {nodes.map((n) => `${n.id}:${Math.round(n.x)},${Math.round(n.y)}`).join(' ')}
      </div>
      <div
        data-testid="actions"
        style={{ ...READOUT, bottom: 40 }}
      >
        {actions.length ? actions.join(' | ') : 'none'}
      </div>
      <div
        data-testid="viewports"
        style={{ ...READOUT, bottom: 60 }}
      >
        {viewports.length ? viewports.join(' | ') : 'none'}
      </div>
      <div
        data-testid="commits"
        style={{ ...READOUT, bottom: 20 }}
      >
        {commits.length ? commits.join(' | ') : 'none'}
      </div>
      {/* What the selected person has stored as their dates, exactly: the entry
          shows them in words and fields, and a spec checking what a choice
          saved needs the string itself. */}
      <div
        data-testid="dates"
        style={{ ...READOUT, bottom: 80 }}
      >
        {selected ? JSON.stringify({ birth: selected.birth, death: selected.death }) : 'none'}
      </div>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<Harness />)
