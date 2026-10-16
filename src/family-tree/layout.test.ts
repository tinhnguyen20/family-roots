/**
 * Auto-layout tests.
 *
 * autoLayout is a pure function of a FamilyGraph, so these assert the shape of
 * the result rather than pixel values: who shares a row, who sits below whom,
 * and that the union anchors never leak into the positions.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyGraph } from './familyGraph'
import { autoLayout } from './layout'
import type { UnionKind } from './relations'
import { NODE_W } from './types'
import type { PersonNode, RelationEdge } from './types'

const person = (id: string): PersonNode => ({
  id,
  name: id,
  nicknames: [],
  birth: '',
  death: '',
  notes: '',
  photoUrl: '',
  sex: '',
  x: 0,
  y: 0,
})

let ids = 0
const parent = (from: string, to: string): RelationEdge => ({ id: `e${++ids}`, from, to, kind: 'parent' })
const union = (from: string, to: string, unionKind: UnionKind = 'marriage'): RelationEdge => ({
  id: `u${++ids}`,
  from,
  to,
  kind: 'union',
  unionKind,
})

function graphOf(edges: RelationEdge[], extra: string[] = []) {
  const people = new Set<string>(extra)
  for (const edge of edges) {
    people.add(edge.from)
    people.add(edge.to)
  }
  return new FamilyGraph([...people].map(person), edges)
}

function layoutOf(edges: RelationEdge[], extra: string[] = []) {
  return autoLayout(graphOf(edges, extra))
}

/** A couple and the children they share. */
const family = (a: string, b: string, kids: string[]): RelationEdge[] => [
  union(a, b),
  ...kids.flatMap((kid) => [parent(a, kid), parent(b, kid)]),
]

test('a couple share a row and their child sits below both', () => {
  const at = layoutOf([union('alice', 'bob'), parent('alice', 'kid'), parent('bob', 'kid')])

  assert.equal(at.alice.y, at.bob.y, 'partners should be on the same rank')
  assert.ok(at.kid.y > at.alice.y, 'the child should be a generation down')
  assert.ok(at.kid.x > Math.min(at.alice.x, at.bob.x), 'and routed between its parents')
  assert.ok(at.kid.x < Math.max(at.alice.x, at.bob.x))
})

test('siblings share a row', () => {
  const at = layoutOf([
    union('alice', 'bob'),
    parent('alice', 'ema'),
    parent('bob', 'ema'),
    parent('alice', 'fred'),
    parent('bob', 'fred'),
  ])

  assert.equal(at.ema.y, at.fred.y)
  assert.notEqual(at.ema.x, at.fred.x)
})

test('co-parents with no recorded union still draw as one group', () => {
  const at = layoutOf([parent('alice', 'kid'), parent('bob', 'kid')])

  assert.equal(at.alice.y, at.bob.y)
  assert.ok(at.kid.y > at.alice.y)
})

test('three generations occupy three rows', () => {
  const at = layoutOf([parent('alice', 'bob'), parent('bob', 'carl')])

  assert.ok(at.bob.y > at.alice.y)
  assert.ok(at.carl.y > at.bob.y)
  assert.equal(at.bob.y - at.alice.y, at.carl.y - at.bob.y, 'generation spacing should be even')
})

test('a childless couple is not laid out with strangers between them', () => {
  const at = layoutOf([union('alice', 'bob')], ['stranger', 'other'])

  const [left, right] = [at.alice.x, at.bob.x].sort((a, b) => a - b)
  for (const outsider of ['stranger', 'other']) {
    const x = at[outsider].x
    assert.ok(x < left || x > right, `${outsider} was placed between the couple`)
  }
})

test('only people are positioned, never the anchors', () => {
  const at = layoutOf([union('alice', 'bob'), parent('alice', 'kid'), parent('bob', 'kid')])

  assert.deepEqual(Object.keys(at).sort(), ['alice', 'bob', 'kid'])
})

test('a person with no relations is still placed', () => {
  const at = layoutOf([parent('alice', 'kid')], ['loner'])

  assert.ok(Number.isFinite(at.loner.x))
  assert.ok(Number.isFinite(at.loner.y))
})

/**
 * Remarriage ordering.
 *
 * A person with two unions has to sit *between* their partners, or the junction
 * — drawn at the midpoint of its two members, see ./flowNodes — lands on top of
 * whoever dagre put in the gap, and the children's trunk drops through them.
 *
 * These run over every naming of the people involved: the failure dagre used to
 * produce depended on which id sorted first, so a single naming passed by luck.
 */

type At = Record<string, { x: number; y: number }>

/** Whoever shares a rank with the pair and sits strictly between them. */
function between(at: At, a: string, b: string, others: string[]): string[] {
  const [lo, hi] = [at[a].x, at[b].x].sort((l, r) => l - r)
  return others.filter((id) => at[id].y === at[a].y && at[id].x > lo && at[id].x < hi)
}

const NAMINGS = [
  ['Alpha', 'Bravo', 'Charlie'],
  ['Alpha', 'Charlie', 'Bravo'],
  ['Bravo', 'Alpha', 'Charlie'],
  ['Bravo', 'Charlie', 'Alpha'],
  ['Charlie', 'Alpha', 'Bravo'],
  ['Charlie', 'Bravo', 'Alpha'],
]

test('a remarried person sits between their two partners', () => {
  for (const [hub, spouse, ex] of NAMINGS) {
    const at = layoutOf([
      union(hub, spouse, 'marriage'),
      union(hub, ex, 'formerMarriage'),
      parent(hub, 'kid'),
      parent(spouse, 'kid'),
    ])

    assert.equal(at[hub].y, at[spouse].y, `${hub} and ${spouse} should share a rank`)
    assert.equal(at[hub].y, at[ex].y, `${hub} and ${ex} should share a rank`)

    const order = [hub, spouse, ex].sort((l, r) => at[l].x - at[r].x)
    assert.equal(order[1], hub, `expected ${hub} in the middle, got ${order.join(', ')}`)
    assert.deepEqual(between(at, hub, spouse, [ex]), [], `${ex} was laid out between the couple`)
  }
})

test('two remarriage hubs in one generation each keep their partners adjacent', () => {
  const at = layoutOf([
    union('A', 'B', 'marriage'),
    union('A', 'AA', 'formerMarriage'),
    union('C', 'D', 'marriage'),
    union('C', 'CC', 'formerMarriage'),
    parent('A', 'k1'),
    parent('B', 'k1'),
    parent('C', 'k2'),
    parent('D', 'k2'),
  ])

  const generation = ['A', 'B', 'AA', 'C', 'D', 'CC']
  for (const [a, b] of [['A', 'B'], ['A', 'AA'], ['C', 'D'], ['C', 'CC']]) {
    const others = generation.filter((id) => id !== a && id !== b)
    assert.deepEqual(between(at, a, b, others), [], `someone sits between ${a} and ${b}`)
  }
})

test('both spouses remarried still reads as one chain', () => {
  // AA — A — B — BB: every couple adjacent, nobody stranded in a gap.
  const at = layoutOf([
    union('A', 'B', 'marriage'),
    union('A', 'AA', 'formerMarriage'),
    union('B', 'BB', 'formerMarriage'),
    parent('A', 'kid'),
    parent('B', 'kid'),
  ])

  const generation = ['A', 'B', 'AA', 'BB']
  for (const [a, b] of [['A', 'B'], ['A', 'AA'], ['B', 'BB']]) {
    const others = generation.filter((id) => id !== a && id !== b)
    assert.deepEqual(between(at, a, b, others), [], `someone sits between ${a} and ${b}`)
  }
})

test('a sibling group stays under its parents', () => {
  const at = layoutOf([
    union('A', 'B', 'marriage'),
    union('A', 'AA', 'formerMarriage'),
    parent('A', 'k1'),
    parent('B', 'k1'),
    parent('A', 'k2'),
    parent('AA', 'k2'),
  ])

  for (const [kid, [ma, mb]] of [['k1', ['A', 'B']], ['k2', ['A', 'AA']]] as const) {
    const midpoint = (at[ma].x + at[mb].x) / 2
    assert.ok(
      Math.abs(at[kid].x - midpoint) <= NODE_W,
      `${kid} sits ${Math.round(Math.abs(at[kid].x - midpoint))}px from the midpoint of ${ma} and ${mb}`,
    )
  }
})

test('a sibling group of three or more is centred under its parents, not left-adjusted', () => {
  // k3 has its own spouse and four kids, giving dagre's barycenter pass extra
  // "gravity" on that branch — the exact shape that used to strand k1/k2 off
  // to one side while only k3 landed under the junction.
  const at = layoutOf([
    union('A', 'B'),
    parent('A', 'k1'), parent('B', 'k1'),
    parent('A', 'k2'), parent('B', 'k2'),
    parent('A', 'k3'), parent('B', 'k3'),
    union('k3', 'k3s'),
    parent('k3', 'g1'), parent('k3s', 'g1'),
    parent('k3', 'g2'), parent('k3s', 'g2'),
    parent('k3', 'g3'), parent('k3s', 'g3'),
    parent('k3', 'g4'), parent('k3s', 'g4'),
  ])

  const junctionX = (at.A.x + at.B.x) / 2
  const kidXs = ['k1', 'k2', 'k3'].map((id) => at[id].x)
  const groupCenter = (Math.min(...kidXs) + Math.max(...kidXs)) / 2

  assert.ok(
    Math.abs(groupCenter - junctionX) <= 1,
    `sibling group centred at ${groupCenter}, junction at ${junctionX}`,
  )
})

test('auto-layout is stable: the same graph lays out the same way twice', () => {
  const edges = [
    union('A', 'B', 'marriage'),
    union('A', 'AA', 'formerMarriage'),
    parent('A', 'kid'),
    parent('B', 'kid'),
  ]
  const people = ['A', 'B', 'AA', 'kid'].map(person)

  const once = autoLayout(new FamilyGraph(people, edges))
  const twice = autoLayout(new FamilyGraph(people, edges))
  assert.deepEqual(once, twice)

  // And re-running over the laid-out positions must not mirror the row.
  const settled = people.map((p) => ({ ...p, ...once[p.id] }))
  assert.deepEqual(autoLayout(new FamilyGraph(settled, edges)), once)
})

test('a person with three partners is still placed', () => {
  const at = layoutOf([
    union('A', 'B', 'marriage'),
    union('A', 'AA', 'formerMarriage'),
    union('A', 'AB', 'formerMarriage'),
    parent('A', 'kid'),
    parent('B', 'kid'),
  ])

  for (const id of ['A', 'B', 'AA', 'AB', 'kid']) {
    assert.ok(Number.isFinite(at[id].x) && Number.isFinite(at[id].y), `${id} was not placed`)
  }
  // A cannot touch all three, but must be interior rather than stranded at an end.
  const order = ['A', 'B', 'AA', 'AB'].sort((l, r) => at[l].x - at[r].x)
  assert.notEqual(order[0], 'A', 'the thrice-married person should not be at an end of the row')
  assert.notEqual(order[3], 'A', 'the thrice-married person should not be at an end of the row')
})

/**
 * Branches.
 *
 * A person's branch is everyone who descends from them, plus whoever those
 * descendants married. Each branch owns a vertical strip of the canvas: nothing
 * from a sibling's branch may sit inside it, on any row, or the picture stops
 * saying who descends from whom.
 */

/** Everyone in a person's branch: their descendants, and those descendants' partners. */
function branchOf(graph: FamilyGraph, id: string): string[] {
  const branch = new Set<string>()
  for (const member of graph.descendantsOf(id).keys()) {
    branch.add(member)
    for (const partner of graph.partnersOf(member)) branch.add(partner)
  }
  return [...branch]
}

/** The strip a set of people occupies, left edge to right edge, whatever their rows. */
function stripOf(at: At, ids: string[]): [number, number] {
  const xs = ids.map((id) => at[id].x)
  return [Math.min(...xs), Math.max(...xs) + NODE_W]
}

function assertBranchesApart(graph: FamilyGraph, at: At, a: string, b: string) {
  const [aLeft, aRight] = stripOf(at, branchOf(graph, a))
  const [bLeft, bRight] = stripOf(at, branchOf(graph, b))
  assert.ok(
    aRight <= bLeft || bRight <= aLeft,
    `the branches of ${a} [${aLeft}, ${aRight}] and ${b} [${bLeft}, ${bRight}] overlap`,
  )
}

/**
 * Four generations, uneven on purpose: a narrow branch beside a wide one at every
 * depth, a childless sibling between two with families, and a lone parent.
 *
 * The younger brother's branch is the wide one two generations down, which is
 * the shape that used to spill his grandchildren under his brother.
 */
const clan = () =>
  graphOf([
    ...family('grandpa', 'grandma', ['an', 'binh']),
    ...family('an', 'anWife', ['an1', 'an2', 'an3']),
    ...family('an1', 'an1Wife', ['an1a', 'an1b']),
    ...family('an1a', 'an1aWife', ['an1a1', 'an1a2', 'an1a3']),
    ...family('an3', 'an3Wife', ['an3a']),
    ...family('binh', 'binhWife', ['binh1', 'binh2']),
    ...family('binh1', 'binh1Wife', ['binh1a', 'binh1b', 'binh1c', 'binh1d']),
    ...family('binh2', 'binh2Wife', ['binh2a', 'binh2b', 'binh2c']),
    ...family('binh2b', 'binh2bWife', ['binh2b1']),
    parent('binh2c', 'binh2c1'),
    parent('binh2c', 'binh2c2'),
  ])

/** Every pair of siblings in the graph, once each. */
function siblingPairs(graph: FamilyGraph): [string, string][] {
  const pairs = new Map<string, [string, string]>()
  for (const person of graph.people()) {
    const kids = graph.childrenOf(person.id)
    for (const a of kids) {
      for (const b of kids) {
        if (a < b) pairs.set(`${a}|${b}`, [a, b])
      }
    }
  }
  return [...pairs.values()]
}

test('two brothers who are grandparents keep their branches apart', () => {
  const graph = clan()
  const at = autoLayout(graph)

  assertBranchesApart(graph, at, 'an', 'binh')
})

test('every sibling keeps their branch apart from every other, at every depth', () => {
  const graph = clan()
  const at = autoLayout(graph)

  const pairs = siblingPairs(graph)
  assert.ok(pairs.length > 10, 'the fixture should have siblings at several depths')
  for (const [a, b] of pairs) assertBranchesApart(graph, at, a, b)
})

test('a couple stands over the middle of their children, at every depth', () => {
  const graph = clan()
  const at = autoLayout(graph)

  const couples = graph.allUnions().filter((couple) => graph.childrenOfUnion(couple.id).length > 0)
  assert.ok(couples.length > 5, 'the fixture should have couples with children at several depths')

  for (const couple of couples) {
    const [a, b] = couple.members
    const kidXs = graph.childrenOfUnion(couple.id).map((id) => at[id].x)
    const marker = (at[a].x + at[b].x) / 2
    const middle = (Math.min(...kidXs) + Math.max(...kidXs)) / 2

    assert.ok(
      Math.abs(marker - middle) <= 1,
      `${a} and ${b} stand ${Math.round(marker - middle)}px off the middle of their children`,
    )
  }
})

test('nobody is laid out on top of anybody else', () => {
  const at = autoLayout(clan())

  const rows = new Map<number, number[]>()
  for (const { x, y } of Object.values(at)) rows.set(y, [...(rows.get(y) ?? []), x])

  for (const xs of rows.values()) {
    xs.sort((l, r) => l - r)
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] - xs[i - 1] >= NODE_W, `two boxes on one row are ${xs[i] - xs[i - 1]}px apart`)
    }
  }
})

/**
 * Sibling order.
 *
 * Which sibling comes first is not something the relationships say, so it is
 * taken from where people already stand: auto-layout tidies a row, it does not
 * shuffle it. That is also what lets someone choose the order — drag a sibling
 * past another, lay out again, and it holds.
 */

/** The same people, standing where a layout put them. */
function standingAt(graph: FamilyGraph, at: At, edges: RelationEdge[]): FamilyGraph {
  return new FamilyGraph(graph.people().map((p) => ({ ...p, ...at[p.id] })), edges)
}

test('siblings keep the left-to-right order they already stand in', () => {
  const edges = family('ma', 'pa', ['kim', 'lan', 'mai'])
  const standing = (xs: Record<string, number>) =>
    new FamilyGraph(['ma', 'pa', 'kim', 'lan', 'mai'].map((id) => ({ ...person(id), x: xs[id] ?? 0 })), edges)
  const orderOf = (at: At) => ['kim', 'lan', 'mai'].sort((l, r) => at[l].x - at[r].x)

  assert.deepEqual(orderOf(autoLayout(standing({ kim: 900, lan: 100, mai: 500 }))), ['lan', 'mai', 'kim'])
  // Mai dragged out past Kim, and nothing else touched.
  assert.deepEqual(orderOf(autoLayout(standing({ kim: 900, lan: 100, mai: 1300 }))), ['lan', 'kim', 'mai'])
})

test('laying out a tree that is already laid out moves nobody', () => {
  const edges = [
    ...family('grandpa', 'grandma', ['an', 'binh', 'chi']),
    ...family('an', 'anWife', ['an1', 'an2']),
    ...family('chi', 'chiHusband', ['chi1', 'chi2', 'chi3']),
    union('chi', 'chiEx', 'formerMarriage'),
    parent('chi', 'chi0'),
    parent('chiEx', 'chi0'),
    parent('binh', 'binh1'),
  ]
  const graph = graphOf(edges, ['loner'])

  const once = autoLayout(graph)
  assert.deepEqual(autoLayout(standingAt(graph, once, edges)), once)
})

test('a person with three partners keeps them in the same order when laid out again', () => {
  // Three partners cannot all stand next to one person, so two of them are placed
  // by a rule rather than by the relationships — and a rule that reads the canvas
  // has to give the same answer once the canvas is its own result.
  const edges = [
    union('hub', 'first', 'formerMarriage'),
    union('hub', 'second', 'formerMarriage'),
    union('hub', 'third', 'marriage'),
    parent('hub', 'kid'),
    parent('third', 'kid'),
  ]
  const graph = graphOf(edges)

  const once = autoLayout(graph)
  assert.deepEqual(autoLayout(standingAt(graph, once, edges)), once)
})

/**
 * Compactness.
 *
 * A strip is as wide as what is in it and no wider: siblings with no families of
 * their own stand shoulder to shoulder, and room is only spent setting one family
 * apart from the next.
 */

test('childless siblings stand close together, and evenly', () => {
  const at = layoutOf(family('ma', 'pa', ['k1', 'k2', 'k3', 'k4']))

  const xs = ['k1', 'k2', 'k3', 'k4'].map((id) => at[id].x).sort((l, r) => l - r)
  const gaps = xs.slice(1).map((x, i) => x - xs[i] - NODE_W)

  assert.equal(new Set(gaps).size, 1, `siblings are unevenly spaced: ${gaps.join(', ')}`)
  assert.ok(
    gaps.reduce((total, gap) => total + gap, 0) < NODE_W,
    `four siblings spend ${gaps.reduce((total, gap) => total + gap, 0)}px on the gaps between them`,
  )
})

test('cousins are set further apart than siblings', () => {
  const at = layoutOf([
    ...family('grandpa', 'grandma', ['an', 'binh']),
    ...family('an', 'anWife', ['an1', 'an2']),
    ...family('binh', 'binhWife', ['binh1', 'binh2']),
  ])

  // Left to right, whichever family that puts first: two siblings, then their two cousins.
  const [x1, x2, x3, x4] = ['an1', 'an2', 'binh1', 'binh2'].map((id) => at[id].x).sort((l, r) => l - r)
  assert.ok(x3 - x2 > x2 - x1, 'the two families run together as one row')
  assert.equal(x2 - x1, x4 - x3, 'the two families are spaced differently')
})

/**
 * A marriage between two families.
 *
 * When both partners have parents in the tree, the couple cannot hang under both
 * sets of parents at once. What keeps it legible is the two families standing next
 * to each other with the couple on the seam, each partner on their own family's
 * side — otherwise one partner's line to their parents has to cross a whole
 * unrelated branch to reach them.
 *
 * Run over every place the two could have been recorded among their siblings:
 * recorded last on one side and first on the other, the seam falls out by luck.
 */
test('a marriage between two families puts each partner beside their own', () => {
  for (const groomAt of [0, 1, 2]) {
    for (const brideAt of [0, 1, 2]) {
      for (const hisFamilyFirst of [true, false]) {
        const sons = ['g1', 'g2']
        sons.splice(groomAt, 0, 'groom')
        const daughters = ['b1', 'b2']
        daughters.splice(brideAt, 0, 'bride')

        const his = [...family('hisPa', 'hisMa', sons), ...family('g1', 'g1Wife', ['g1a', 'g1b'])]
        const hers = [...family('herPa', 'herMa', daughters), ...family('b2', 'b2Husband', ['b2a'])]
        const edges = [
          ...(hisFamilyFirst ? [...his, ...hers] : [...hers, ...his]),
          ...family('groom', 'bride', ['baby1', 'baby2']),
        ]
        const graph = graphOf(edges)
        const at = autoLayout(graph)
        const recordedAs = `groom ${groomAt}, bride ${brideAt}, ${hisFamilyFirst ? 'his' : 'her'} family first`

        const row = Object.keys(at)
          .filter((id) => at[id].y === at.groom.y)
          .sort((l, r) => at[l].x - at[r].x)
        assert.deepEqual(
          between(at, 'groom', 'bride', row.filter((id) => id !== 'groom' && id !== 'bride')),
          [],
          `someone stands between the couple (${recordedAs}): ${row.join(', ')}`,
        )

        // Read along the row, the siblings are one family and then the other.
        const sides = row
          .filter((id) => sons.includes(id) || daughters.includes(id))
          .map((id) => (sons.includes(id) ? 'his' : 'hers'))
        const changes = sides.filter((side, i) => i > 0 && side !== sides[i - 1]).length
        assert.equal(changes, 1, `the two families are interleaved (${recordedAs}): ${row.join(', ')}`)

        for (const siblings of [sons, daughters]) {
          for (const a of siblings) {
            for (const b of siblings) {
              if (a < b) assertBranchesApart(graph, at, a, b)
            }
          }
        }

        const [hisLeft, hisRight] = stripOf(at, ['hisPa', 'hisMa', ...branchOf(graph, 'g1'), ...branchOf(graph, 'g2')])
        const [herLeft, herRight] = stripOf(at, ['herPa', 'herMa', ...branchOf(graph, 'b1'), ...branchOf(graph, 'b2')])
        assert.ok(
          hisRight <= herLeft || herRight <= hisLeft,
          `the two families overlap (${recordedAs}): [${hisLeft}, ${hisRight}] and [${herLeft}, ${herRight}]`,
        )

        assert.deepEqual(
          autoLayout(standingAt(graph, at, edges)),
          at,
          `laying out again moved someone (${recordedAs})`,
        )
      }
    }
  }
})

test('a family that married into two others stands between them', () => {
  // Whichever family is recorded first, the middle one has a neighbour on each
  // side: both in-laws on the same side would put one couple's line home across
  // the whole of the other family.
  const families = {
    middle: family('midPa', 'midMa', ['m1', 'm2', 'm3']),
    east: family('eastPa', 'eastMa', ['e1', 'e2']),
    west: family('westPa', 'westMa', ['w1', 'w2']),
  }
  const marriages = [...family('m1', 'e2', ['me']), ...family('m3', 'w1', ['mw'])]
  const sideOf = (id: string) => ({ m: 'middle', e: 'east', w: 'west' })[id[0]]

  for (const recorded of [
    ['middle', 'east', 'west'],
    ['east', 'middle', 'west'],
    ['east', 'west', 'middle'],
    ['west', 'east', 'middle'],
  ] as const) {
    const edges = [...recorded.flatMap((name) => families[name]), ...marriages]
    const graph = graphOf(edges)
    const at = autoLayout(graph)

    const row = ['m1', 'm2', 'm3', 'e1', 'e2', 'w1', 'w2'].sort((l, r) => at[l].x - at[r].x)
    const sides = row.map(sideOf).filter((side, i, all) => i === 0 || side !== all[i - 1])
    assert.equal(sides[1], 'middle', `recorded ${recorded.join(', ')}: ${row.join(', ')}`)
    assert.equal(sides.length, 3, `recorded ${recorded.join(', ')}: ${row.join(', ')}`)

    for (const [a, b] of [['m1', 'e2'], ['m3', 'w1']]) {
      assert.deepEqual(between(at, a, b, row.filter((id) => id !== a && id !== b)), [], `someone stands between ${a} and ${b}`)
    }
    assert.deepEqual(autoLayout(standingAt(graph, at, edges)), at, 'laying out again moved someone')
  }
})

/**
 * More than one marriage.
 *
 * Each marriage's children hang off its own marker, and all of one person's
 * markers sit at the same height — so their trunks turn at the same height too.
 * Two of those lines that reach across each other read as one line, and nothing
 * on the canvas then says which children came from which marriage.
 */

/** The stretch of canvas a sibling group's line covers: from its parents' marker out to its furthest child. */
function reachOf(at: At, parents: string[], kids: string[]): [number, number] {
  const marker = parents.reduce((total, id) => total + at[id].x, 0) / parents.length
  const xs = kids.map((id) => at[id].x)
  return [Math.min(marker, ...xs), Math.max(marker, ...xs)]
}

function assertLinesApart(at: At, groups: { parents: string[]; kids: string[] }[]) {
  const reaches = groups.map((group) => reachOf(at, group.parents, group.kids)).sort((l, r) => l[0] - r[0])
  for (let i = 1; i < reaches.length; i++) {
    assert.ok(
      reaches[i][0] > reaches[i - 1][1],
      `two marriages' lines run together: [${reaches[i - 1].join(', ')}] and [${reaches[i].join(', ')}]`,
    )
  }
}

/** A child with a spouse and children of their own, so the sibling group is a wide one. */
const withFamily = (kid: string): RelationEdge[] => family(kid, `${kid}Spouse`, [`${kid}a`, `${kid}b`, `${kid}c`])

test('a remarried person keeps each marriage\'s children on a line of their own', () => {
  // One marriage with a single child beside one with a wide family, both ways
  // round: the lopsided shape is the one that drags a marker across its neighbour.
  for (const [first, second] of [
    [['f1'], ['s1', 's2', 's3', 's4']],
    [['f1', 'f2', 'f3', 'f4'], ['s1']],
  ]) {
    const at = layoutOf([
      union('hub', 'ex', 'formerMarriage'),
      union('hub', 'spouse'),
      ...first.flatMap((kid) => [parent('hub', kid), parent('ex', kid)]),
      ...second.flatMap((kid) => [parent('hub', kid), parent('spouse', kid)]),
      ...[...first, ...second].filter((kid) => kid.endsWith('1') || kid.endsWith('3')).flatMap(withFamily),
    ])

    assertLinesApart(at, [
      { parents: ['hub', 'ex'], kids: first },
      { parents: ['hub', 'spouse'], kids: second },
    ])
  }
})

test('a person married three times keeps all three families on lines of their own', () => {
  // The middle family is the wide one: with the three partners shoulder to
  // shoulder there is no room above it for the markers either side.
  const marriages = { first: ['a1', 'a2', 'a3'], second: ['b1', 'b2', 'b3'], third: ['c1', 'c2'] }
  const edges = [
    union('hub', 'first', 'formerMarriage'),
    union('hub', 'second', 'formerMarriage'),
    union('hub', 'third'),
    ...Object.entries(marriages).flatMap(([partner, kids]) =>
      kids.flatMap((kid) => [parent('hub', kid), parent(partner, kid)]),
    ),
    ...['a1', 'a3', 'b1', 'b2', 'b3', 'c2'].flatMap(withFamily),
  ]
  const graph = graphOf(edges)
  const at = autoLayout(graph)

  assertLinesApart(
    at,
    Object.entries(marriages).map(([partner, kids]) => ({ parents: ['hub', partner], kids })),
  )
  for (const [a, b] of siblingPairs(graph)) assertBranchesApart(graph, at, a, b)
  assert.deepEqual(autoLayout(standingAt(graph, at, edges)), at, 'laying out again moved someone')
})

/** Whoever on the hub's row the marker for one of their marriages stands under, other than the couple. */
function underMarker(at: At, hub: string, partner: string): string[] {
  const marker = (at[hub].x + at[partner].x) / 2
  return Object.keys(at).filter(
    (id) => id !== hub && id !== partner && at[id].y === at[hub].y && Math.abs(marker - at[id].x) < NODE_W / 2,
  )
}

/**
 * Three partners cannot all stand next to one person. The partner left further out
 * must not have the marker for their marriage land on whoever stands between: it
 * would read as that person's marriage instead.
 */
test('a marriage\'s marker never stands under someone outside the marriage', () => {
  for (const partners of [3, 4]) {
    const names = ['first', 'second', 'third', 'fourth'].slice(0, partners)
    const at = layoutOf(names.map((name) => union('hub', name, 'formerMarriage')))

    for (const name of names) {
      assert.deepEqual(underMarker(at, 'hub', name), [], `with ${partners} childless partners, hub and ${name}`)
    }
  }
})

test('a marker stays out from under a third person when children push the partners apart', () => {
  // Children of the hub alone sit between the two marriages' children and push
  // the second partner outward — which must carry the third along, or the
  // third's marker ends up back under the second.
  const withSoloChildren = layoutOf([
    union('hub', 'first', 'formerMarriage'),
    union('hub', 'second', 'formerMarriage'),
    union('hub', 'third'),
    parent('hub', 'k1'), parent('first', 'k1'),
    parent('hub', 'k2'), parent('second', 'k2'),
    parent('hub', 'solo1'),
    parent('hub', 'solo2'),
  ])
  for (const name of ['first', 'second', 'third']) {
    assert.deepEqual(underMarker(withSoloChildren, 'hub', name), [], `hub and ${name}`)
  }

  // Four partners, the third with the wide family.
  const marriages = { second: ['b1'], third: ['c1', 'c2', 'c3'], fourth: ['d1'] }
  const fourPartners = layoutOf([
    union('hub', 'first', 'formerMarriage'),
    union('hub', 'second', 'formerMarriage'),
    union('hub', 'third', 'formerMarriage'),
    union('hub', 'fourth'),
    ...Object.entries(marriages).flatMap(([partner, kids]) =>
      kids.flatMap((kid) => [parent('hub', kid), parent(partner, kid)]),
    ),
    ...marriages.third.flatMap(withFamily),
  ])
  for (const name of ['first', 'second', 'third', 'fourth']) {
    assert.deepEqual(underMarker(fourPartners, 'hub', name), [], `hub and ${name}`)
  }
  assertLinesApart(
    fourPartners,
    Object.entries(marriages).map(([partner, kids]) => ({ parents: ['hub', partner], kids })),
  )
})

test('a thrice-married person whose partner has parents in the tree is still laid out the same way twice', () => {
  // The couple is turned to face the partner's family, and a row of four turned
  // round is not a row the partnerships alone would string out.
  for (const partner of ['first', 'second', 'third']) {
    const edges = [
      parent('hisPa', 'hub'),
      parent('herPa', partner),
      union('hub', 'first', 'formerMarriage'),
      union('hub', 'second', 'formerMarriage'),
      union('hub', 'third'),
    ]
    const graph = graphOf(edges)
    const at = autoLayout(graph)

    for (const name of ['first', 'second', 'third']) {
      assert.deepEqual(underMarker(at, 'hub', name), [], `${partner}'s family in the tree: hub and ${name}`)
    }
    assert.deepEqual(autoLayout(standingAt(graph, at, edges)), at, `${partner}'s family in the tree: someone moved`)
  }
})
