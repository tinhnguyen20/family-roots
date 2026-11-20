import type { PersonNode } from './types'

/**
 * Finding a person in a tree by typing their name.
 *
 * A canvas of boxes answers "who belongs to whom" and nothing at all about
 * "where is Aunt Mai" — past a few dozen people the only way to reach someone is
 * to pan around hunting for them. This file is the other way in: a name, or most
 * of one, or a near-miss of one, and the person it means.
 *
 * Everything here is a pure question to a list of people. No graph — search asks
 * nothing structural, it scans a name and its nicknames — and so no React, no
 * storage, and no per-snapshot object to keep in step with anything. The caller
 * passes whichever list it already holds and gets back ids in the order they
 * should be offered.
 *
 * Three judgements live in this file and nowhere else:
 *
 *  - *A name is matched without its marks.* `nguyen` finds `Nguyễn`, because the
 *    keyboard someone is searching from is rarely the one the name was typed on.
 *    The folding is length-mapped so a match can still be pointed at the letters
 *    of the name as it is written, marks and all.
 *  - *An empty query matches nobody*, never everybody. The box is always on
 *    screen; a stray focus must not drop the whole family over the canvas.
 *  - *A close guess is a last resort.* Edit distance only answers when spelling
 *    did not, only from four characters up, and only within a budget — the
 *    failure mode of fuzzy search is confidently offering strangers.
 */

/** All a search reads of a person: who they are, and every name they go by. */
export type Searchable = Pick<PersonNode, 'id' | 'name' | 'nicknames'>

export type MatchTier = 'exact' | 'wordPrefix' | 'substring' | 'typo'

/** The tiers in the order they rank. Data rather than a switch, as SEXES is. */
export const TIER_ORDER: readonly MatchTier[] = ['exact', 'wordPrefix', 'substring', 'typo']

export interface SearchResult {
  id: string
  /** The name as the family wrote it, for display. */
  name: string
  tier: MatchTier
  /**
   * Where the query matched, as offsets into `name` **as written** rather than
   * into its folded form. Null on a close guess, where there is no honest range
   * to draw — a guessed one underlines the wrong letters. Also null when the
   * query matched a nickname rather than `name` itself — there is no honest
   * range into `name` in that case either.
   */
  match: readonly [number, number] | null
  /** Edits between the query and the winning name/nickname. Zero for every tier but `typo`. */
  distance: number
  /**
   * The nickname the query matched, when it did not match `name` itself.
   * `name` is still what is shown; this is what explains the hit.
   */
  matchedNickname: string | null
}

export interface PersonSearch {
  /** Ranked, then capped. */
  results: SearchResult[]
  /** How many matched in all, so a capped list can say what it is not showing. */
  total: number
}

/** As many rows as fit over the canvas without becoming the canvas. */
export const SEARCH_LIMIT = 8

/**
 * Below this, a query is too short to guess from. At one edit over three
 * characters `anh` reaches `an`, `ann`, `inh` and `anb` alike — and An, Anh, Ánh
 * and Ân all fold into that neighbourhood, so a Vietnamese family's given names
 * would match each other wholesale. Nothing is lost by waiting: three characters
 * is already enough for the prefix tier to answer well.
 */
export const TYPO_MIN_QUERY = 4

/** The folded form a name is matched in, and where each of its characters came from. */
interface FoldedName {
  folded: string
  /**
   * `offsets[i]` is where folded character `i` started in the original string.
   * Folding changes length — one code point can lose its marks or gain none —
   * so an offset in folded space means nothing on its own. This is the map back.
   */
  offsets: number[]
}

/**
 * One code point, stripped of what a keyboard may not have.
 *
 * đ is the sharp one. It is a d with a *stroke*, a single code point that NFD
 * does not decompose and \p{Diacritic} therefore never sees — so without this
 * line `do` would never find `Đỗ`, and Đặng, Đỗ, Đinh and Đoàn are among the
 * commonest Vietnamese surnames there are.
 *
 * \p{Diacritic} rather than the broader \p{M}: it already covers every
 * Vietnamese tone and vowel mark — grave, acute, tilde, hook, dot below,
 * circumflex, breve and the horn of ơ and ư — while leaving alphabets whose
 * marks are letters in their own right intact.
 */
function foldCodePoint(codePoint: string): string {
  if (codePoint === 'đ' || codePoint === 'Đ') return 'd'
  return codePoint.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/**
 * Fold a name, collapsing its spacing, and record where every folded character
 * came from.
 *
 * Iterated by code point rather than by UTF-16 unit, so an emoji or any other
 * astral character is never split in half — a match range built off half a
 * surrogate pair renders as a replacement glyph.
 *
 * Spacing is collapsed on both sides of the comparison so that a name someone
 * typed with a double space is still found by a query with one. The space keeps
 * the offset of the *first* space it stood for, so a range ending at a word
 * boundary stops at the boundary instead of swallowing it.
 */
function foldWithOffsets(name: string): FoldedName {
  let folded = ''
  const offsets: number[] = []
  let index = 0
  let pendingSpace = false
  let spaceAt = 0

  for (const codePoint of name) {
    if (/\s/.test(codePoint)) {
      // Leading space is dropped rather than collapsed: it is not a gap between
      // two words, it is the name not having started yet.
      if (folded.length > 0 && !pendingSpace) {
        pendingSpace = true
        spaceAt = index
      }
      index += codePoint.length
      continue
    }
    const piece = foldCodePoint(codePoint)
    if (piece) {
      if (pendingSpace) {
        folded += ' '
        offsets.push(spaceAt)
        pendingSpace = false
      }
      for (let i = 0; i < piece.length; i++) offsets.push(index)
      folded += piece
    }
    index += codePoint.length
  }

  // A pending space at the end is trailing space, and is simply dropped.
  return { folded, offsets }
}

/** The folded form a name is matched in: spacing collapsed, marks dropped, đ → d. */
export function foldName(value: string): string {
  return foldWithOffsets(value).folded
}

/**
 * How many edits this query may be wrong by. Never three: at three edits over
 * seven characters better than a third of what was typed is being ignored, and
 * the results stop resembling the query at all.
 */
function budgetFor(query: string): number {
  if (query.length < TYPO_MIN_QUERY) return 0
  return query.length <= 5 ? 1 : 2
}

/**
 * Levenshtein distance from the whole query to the best *prefix* of `word`.
 *
 * Taking the minimum of the last row rather than its final cell is what leaves
 * the tail of the word free, and that is what makes this a generalisation of the
 * prefix tier rather than a rule competing with it: `nguyn` reaches `Nguyễn` for
 * one edit, without `Nguyễn Thị Minh Khai` needing thirteen free ones.
 *
 * Banded to `max` either side of the diagonal — every cell further out is
 * already over budget — so the working row is a handful of cells wide however
 * long the name is.
 */
function prefixDistance(query: string, word: string, max: number): number {
  const m = query.length
  const n = word.length
  const over = max + 1
  // Even consuming every character of the word, the query has more left than the
  // budget can delete.
  if (n + max < m) return over

  let previous = new Array<number>(n + 1).fill(over)
  for (let j = 0; j <= Math.min(n, max); j++) previous[j] = j

  for (let i = 1; i <= m; i++) {
    const current = new Array<number>(n + 1).fill(over)
    const lo = Math.max(1, i - max)
    const hi = Math.min(n, i + max)
    if (i <= max) current[0] = i
    for (let j = lo; j <= hi; j++) {
      const cost = query[i - 1] === word[j - 1] ? 0 : 1
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
    }
    previous = current
  }

  let best = over
  for (let j = 0; j <= n; j++) if (previous[j] < best) best = previous[j]
  return best
}

/**
 * How close this query comes to this name, or null for not close enough.
 *
 * A query of one word is measured against each word of the name — and against
 * the whole name too, which is what lets `nguyenvan` reach `Nguyễn Văn` for the
 * cost of the space it was typed without.
 *
 * A query of several words has to line up with *consecutive* words of the name,
 * each within its own budget. That restraint is the whole point: measured against
 * the run-on name instead, `Nguyễn Văn` reaches `Nguyen Bao` for two edits,
 * because seven characters of agreement pay for a wholly different word. Word by
 * word, `van` gets a budget of its own — which at three characters is nothing —
 * and a stranger stays out of the list.
 */
function typoDistance(needle: string, folded: string): number | null {
  const needleWords = needle.split(' ')
  const nameWords = folded.split(' ').filter(Boolean)
  let best: number | null = null
  const consider = (distance: number) => {
    if (best === null || distance < best) best = distance
  }

  if (needleWords.length === 1) {
    const budget = budgetFor(needle)
    if (budget === 0) return null
    for (const word of nameWords) {
      const distance = prefixDistance(needle, word, budget)
      if (distance <= budget) consider(distance)
    }
    if (nameWords.length > 1) {
      const distance = prefixDistance(needle, folded, budget)
      if (distance <= budget) consider(distance)
    }
    return best
  }

  for (let start = 0; start + needleWords.length <= nameWords.length; start++) {
    let total = 0
    let aligned = true
    for (let step = 0; step < needleWords.length; step++) {
      const word = needleWords[step]
      const budget = budgetFor(word)
      const distance = prefixDistance(word, nameWords[start + step], budget)
      if (distance > budget) {
        aligned = false
        break
      }
      total += distance
    }
    if (aligned) consider(total)
  }
  return best
}

interface Candidate extends SearchResult {
  /** Where in the folded name the reported match starts, for ranking. */
  matchAt: number
  /** The person's place in the list as it arrived, so ties never reshuffle. */
  order: number
}

/** One string a person can be found by: their name, or one of their nicknames. */
interface NameCandidate {
  text: string
  isNickname: boolean
  folded: FoldedName
}

/**
 * Every string this person can be found by, folded and ready to match against —
 * the name first, so a tie between it and a nickname is won by the name.
 * Blank entries (nobody has named this person, or a nickname is only spaces)
 * are left out, the same as an unnamed person is left out of `people` entirely.
 */
function candidatesFor(person: Searchable): NameCandidate[] {
  const all = [
    { text: person.name, isNickname: false, folded: foldWithOffsets(person.name) },
    ...person.nicknames.map((nickname) => ({
      text: nickname,
      isNickname: true,
      folded: foldWithOffsets(nickname),
    })),
  ]
  return all.filter((candidate) => candidate.folded.folded !== '')
}

/**
 * The best tier this name reaches for this query, and where — or null.
 *
 * Tiers are tried cheapest first and the earliest occurrence achieving the best
 * one is what gets reported: a hit on someone's first word is a better answer
 * than a hit on their fourth, and that is the only thing left to say once the
 * tier is settled.
 */
function spellingMatch(
  folded: string,
  query: string,
): { tier: MatchTier; at: number; length: number } | null {
  if (folded === query) return { tier: 'exact', at: folded.indexOf(query), length: query.length }

  let first = -1
  for (let at = folded.indexOf(query); at !== -1; at = folded.indexOf(query, at + 1)) {
    if (first === -1) first = at
    if (at === 0 || folded[at - 1] === ' ') return { tier: 'wordPrefix', at, length: query.length }
  }
  return first === -1 ? null : { tier: 'substring', at: first, length: query.length }
}

/**
 * Who this query means, best first.
 *
 * `people` is whatever list the caller holds — `graph.people()` or the snapshot's
 * nodes; both are in the order the tree records, which is what breaks the last
 * tie. The result is capped *after* ranking, so the best match is never the one
 * dropped.
 */
export function searchPeople(
  people: readonly Searchable[],
  query: string,
  limit: number = SEARCH_LIMIT,
): PersonSearch {
  const needle = foldName(query)
  if (!needle) return { results: [], total: 0 }

  const matched: Candidate[] = []
  // People whose spelling did not answer on any of their names, kept aside
  // rather than guessed at straight away: a close guess is only ever a last
  // resort.
  const unmatched: Array<{ person: Searchable; candidates: NameCandidate[]; order: number }> = []

  people.forEach((person, order) => {
    const candidates = candidatesFor(person)
    // Nobody has named this person, under any name. A blank row in a list of
    // names says nothing, and an empty needle would otherwise match them for
    // every query.
    if (candidates.length === 0) return

    // Cheapest tier first, then earliest occurrence — the same ordering the
    // final sort uses across people, applied here across one person's own
    // names so their best name is the one carried forward.
    let best: { tier: MatchTier; at: number; length: number; candidate: NameCandidate } | null = null
    for (const candidate of candidates) {
      const hit = spellingMatch(candidate.folded.folded, needle)
      if (!hit) continue
      const better =
        best === null ||
        TIER_ORDER.indexOf(hit.tier) < TIER_ORDER.indexOf(best.tier) ||
        (hit.tier === best.tier && hit.at < best.at)
      if (better) best = { ...hit, candidate }
    }

    if (!best) {
      unmatched.push({ person, candidates, order })
      return
    }

    const { candidate } = best
    const start = candidate.folded.offsets[best.at]
    const end = candidate.folded.offsets[best.at + best.length] ?? candidate.text.length
    matched.push({
      id: person.id,
      name: person.name,
      tier: best.tier,
      // No honest range into `name` when a nickname is what answered.
      match: candidate.isNickname ? null : [start, end],
      distance: 0,
      matchedNickname: candidate.isNickname ? candidate.text : null,
      matchAt: best.at,
      order,
    })
  })

  for (const { person, candidates, order } of unmatched) {
    let best: { distance: number; candidate: NameCandidate } | null = null
    for (const candidate of candidates) {
      const distance = typoDistance(needle, candidate.folded.folded)
      if (distance === null) continue
      if (best === null || distance < best.distance) best = { distance, candidate }
    }
    if (!best) continue
    matched.push({
      id: person.id,
      name: person.name,
      tier: 'typo',
      match: null,
      distance: best.distance,
      matchedNickname: best.candidate.isNickname ? best.candidate.text : null,
      matchAt: 0,
      order,
    })
  }

  // Every step a rule of its own, rather than a property of the sort: closest
  // tier, then closest guess, then the earliest word it was found in, then the
  // shorter name — Kim before Kimberly Nguyễn — then the order the tree records.
  matched.sort(
    (a, b) =>
      TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) ||
      a.distance - b.distance ||
      a.matchAt - b.matchAt ||
      a.name.length - b.name.length ||
      a.order - b.order,
  )

  return {
    total: matched.length,
    results: matched.slice(0, limit).map(({ id, name, tier, match, distance, matchedNickname }) => ({
      id,
      name,
      tier,
      match,
      distance,
      matchedNickname,
    })),
  }
}
