/**
 * The Kardashian–Jenner example tree: public-record facts only, no photos.
 *
 * Pure data and no prisma import, so a unit test can check it without a database.
 * Dates are written as precisely as the sources agree: a full date where they do, a
 * bare year where they conflict, nothing where nobody printed one. Partners who were
 * never married have no union: the app's only union kinds are married and previously
 * married, so an unmarried couple is shown by both being a parent of the same child.
 *
 * Every id starts with `example-` so nothing here can collide with a user's tree.
 */

export const EXAMPLE_TREE_ID = 'example-kardashian-jenner'
export const EXAMPLE_TREE_NAME = 'Kardashian–Jenner family (example)'
/** The account that owns example trees. Not a person; it never signs in. */
export const EXAMPLE_OWNER_PHONE = '+15550100100'
export const EXAMPLE_OWNER_NAME = 'Family Roots examples'

export interface ExamplePerson {
  id: string
  name: string
  sex: 'female' | 'male'
  birth: string
  death: string
  notes: string
  x: number
  y: number
}

export interface ExampleEdge {
  id: string
  fromId: string
  toId: string
  kind: 'UNION' | 'PARENT'
  unionKind?: 'marriage' | 'formerMarriage'
  since?: string
  until?: string
}

type Sex = 'female' | 'male'
interface Spec {
  key: string
  name: string
  sex: Sex
  birth?: string
  death?: string
  notes?: string
}

const GEN0: Spec[] = [
  { key: 'robertSr', name: 'Robert Kardashian', sex: 'male', birth: '1944-02-22', death: '2003-09-30', notes: 'Attorney. Member of O. J. Simpson’s defence team.' },
  { key: 'kris', name: 'Kris Jenner', sex: 'female', birth: '1955-11-05', notes: 'Born Kristen Houghton. Manager of her children’s careers.' },
  { key: 'caitlyn', name: 'Caitlyn Jenner', sex: 'female', birth: '1949-10-28', notes: 'Olympic decathlon champion, 1976. Known as Bruce Jenner until 2015.' },
  { key: 'chrystie', name: 'Chrystie Crownover', sex: 'female', notes: 'Caitlyn’s first wife.' },
  { key: 'linda', name: 'Linda Thompson', sex: 'female', notes: 'Caitlyn’s second wife. Singer-songwriter and actress.' },
]

const GEN1: Spec[] = [
  { key: 'scott', name: 'Scott Disick', sex: 'male', birth: '1983-05-26', notes: 'Never married to Kourtney.' },
  { key: 'kourtney', name: 'Kourtney Kardashian', sex: 'female', birth: '1979-04-18' },
  { key: 'travisB', name: 'Travis Barker', sex: 'male', birth: '1975-11-14', notes: 'Drummer of Blink-182.' },
  { key: 'damon', name: 'Damon Thomas', sex: 'male', notes: 'Kim’s first husband.' },
  { key: 'kim', name: 'Kim Kardashian', sex: 'female', birth: '1980-10-21' },
  { key: 'humphries', name: 'Kris Humphries', sex: 'male', notes: 'Basketball player. Married to Kim for 72 days.' },
  { key: 'kanye', name: 'Kanye West', sex: 'male', birth: '1977-06-08', notes: 'Now known as Ye.' },
  { key: 'lamar', name: 'Lamar Odom', sex: 'male', notes: 'Basketball player.' },
  { key: 'khloe', name: 'Khloé Kardashian', sex: 'female', birth: '1984-06-27' },
  { key: 'tristan', name: 'Tristan Thompson', sex: 'male', birth: '1991-03-13', notes: 'Basketball player. Never married to Khloé.' },
  { key: 'chyna', name: 'Blac Chyna', sex: 'female', notes: 'Born Angela White. Never married to Rob.' },
  { key: 'rob', name: 'Rob Kardashian', sex: 'male', birth: '1987-03-17' },
  { key: 'travisS', name: 'Travis Scott', sex: 'male', birth: '1991-04-30', notes: 'Rapper. Never married to Kylie.' },
  { key: 'kylie', name: 'Kylie Jenner', sex: 'female', birth: '1997-08-10' },
  { key: 'kendall', name: 'Kendall Jenner', sex: 'female', birth: '1995-11-03' },
  { key: 'burt', name: 'Burt Jenner', sex: 'male', birth: '1978' },
  { key: 'cassandra', name: 'Cassandra Marino', sex: 'female', birth: '1980', notes: 'Known as Casey.' },
  { key: 'brandon', name: 'Brandon Jenner', sex: 'male', birth: '1981-06-04' },
  { key: 'brody', name: 'Brody Jenner', sex: 'male', birth: '1983-08-21' },
]

const GEN2: Spec[] = [
  { key: 'mason', name: 'Mason Disick', sex: 'male', birth: '2009-12-14' },
  { key: 'penelope', name: 'Penelope Disick', sex: 'female', birth: '2012-07-08' },
  { key: 'reign', name: 'Reign Disick', sex: 'male', birth: '2014-12-14' },
  { key: 'rocky', name: 'Rocky Barker', sex: 'male', birth: '2023-11-01', notes: 'Rocky Thirteen Barker.' },
  { key: 'north', name: 'North West', sex: 'female', birth: '2013-06-15' },
  { key: 'saint', name: 'Saint West', sex: 'male', birth: '2015-12-05' },
  { key: 'chicago', name: 'Chicago West', sex: 'female', birth: '2018-01-15' },
  { key: 'psalm', name: 'Psalm West', sex: 'male', birth: '2019-05-09' },
  { key: 'true', name: 'True Thompson', sex: 'female', birth: '2018-04-12' },
  { key: 'tatum', name: 'Tatum Thompson', sex: 'male', birth: '2022-07-05' },
  { key: 'dream', name: 'Dream Kardashian', sex: 'female', birth: '2016-11-10' },
  { key: 'stormi', name: 'Stormi Webster', sex: 'female', birth: '2018-02-01' },
  { key: 'aire', name: 'Aire Webster', sex: 'male', birth: '2022-02-21', notes: 'First named Wolf.' },
]

/** Children by the two parents' keys: [father-or-first, mother, [child keys]]. */
const FAMILIES: [string, string, string[]][] = [
  ['robertSr', 'kris', ['kourtney', 'kim', 'khloe', 'rob']],
  ['caitlyn', 'kris', ['kendall', 'kylie']],
  ['caitlyn', 'chrystie', ['burt', 'cassandra']],
  ['caitlyn', 'linda', ['brandon', 'brody']],
  ['scott', 'kourtney', ['mason', 'penelope', 'reign']],
  ['travisB', 'kourtney', ['rocky']],
  ['kanye', 'kim', ['north', 'saint', 'chicago', 'psalm']],
  ['tristan', 'khloe', ['true', 'tatum']],
  ['chyna', 'rob', ['dream']],
  ['travisS', 'kylie', ['stormi', 'aire']],
]

const UNIONS: [string, string, 'marriage' | 'formerMarriage', string, string?][] = [
  ['robertSr', 'kris', 'formerMarriage', '1978', '1991'],
  ['caitlyn', 'kris', 'formerMarriage', '1991', '2015'],
  ['caitlyn', 'chrystie', 'formerMarriage', '1972', '1981'],
  ['caitlyn', 'linda', 'formerMarriage', '1981', '1986'],
  ['travisB', 'kourtney', 'marriage', '2022'],
  ['damon', 'kim', 'formerMarriage', '2000', '2004'],
  ['humphries', 'kim', 'formerMarriage', '2011', '2013'],
  ['kanye', 'kim', 'formerMarriage', '2014', '2022'],
  ['lamar', 'khloe', 'formerMarriage', '2009', '2016'],
]

const COLUMN = 250
const ROW = 169
const CHILD_GAP = 190

const idOf = (key: string) => `example-person-${key}`

function build() {
  const rows: Spec[][] = [GEN0, GEN1, GEN2]
  const pos = new Map<string, { x: number; y: number }>()

  // Generation 1 in one row, in the order partners should sit beside each other.
  GEN1.forEach((s, i) => pos.set(s.key, { x: i * COLUMN, y: ROW }))

  // Grandchildren are centred under their mother, then pushed right of the
  // previous sibling group where two groups would touch.
  let nextFree = -Infinity
  for (const [, mother, kids] of FAMILIES) {
    const cx = pos.get(mother)?.x
    const grand = kids.filter((k) => GEN2.some((s) => s.key === k))
    if (cx === undefined || grand.length === 0) continue
    const span = (grand.length - 1) * CHILD_GAP
    const start = Math.max(cx - span / 2, nextFree)
    grand.forEach((k, i) => pos.set(k, { x: start + i * CHILD_GAP, y: ROW * 2 }))
    nextFree = start + span + CHILD_GAP
  }

  // Generation 0 above the people they parented.
  const centre = (keys: string[]) => keys.reduce((n, k) => n + pos.get(k)!.x, 0) / keys.length
  pos.set('robertSr', { x: centre(['kourtney', 'kim', 'khloe', 'rob']) - COLUMN, y: 0 })
  pos.set('kris', { x: centre(['kourtney', 'kim', 'khloe', 'rob']) + COLUMN * 0.5, y: 0 })
  pos.set('caitlyn', { x: pos.get('kris')!.x + COLUMN * 1.5, y: 0 })
  pos.set('chrystie', { x: pos.get('caitlyn')!.x + COLUMN * 1.5, y: 0 })
  pos.set('linda', { x: pos.get('chrystie')!.x + COLUMN * 1.5, y: 0 })

  const persons: ExamplePerson[] = rows.flat().map((s) => ({
    id: idOf(s.key),
    name: s.name,
    sex: s.sex,
    birth: s.birth ?? '',
    death: s.death ?? '',
    notes: s.notes ?? '',
    x: Math.round(pos.get(s.key)!.x),
    y: pos.get(s.key)!.y,
  }))

  const edges: ExampleEdge[] = []
  for (const [a, b, unionKind, since, until] of UNIONS) {
    edges.push({
      id: `example-union-${a}-${b}`,
      fromId: idOf(a),
      toId: idOf(b),
      kind: 'UNION',
      unionKind,
      since,
      ...(until ? { until } : {}),
    })
  }
  for (const [a, b, kids] of FAMILIES) {
    for (const kid of kids) {
      for (const parent of [a, b]) {
        edges.push({ id: `example-parent-${parent}-${kid}`, fromId: idOf(parent), toId: idOf(kid), kind: 'PARENT' })
      }
    }
  }
  return { persons, edges }
}

export const EXAMPLE_TREE = build()
