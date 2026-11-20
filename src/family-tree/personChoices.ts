import { SEARCH_LIMIT, searchPeople, type Searchable } from './personSearch'

/**
 * Choosing one person out of a tree to be somebody's relative.
 *
 * A `<select>` lists everyone in the order the tree records them, which is fine
 * for a family of six and hopeless for one of two hundred: the person you want
 * is a long scroll away, and three of them are called Mai. Choosing is finding,
 * so it is answered by the same search the canvas box uses — marks folded,
 * nicknames counted, a close guess as a last resort — and drawn with the same
 * rows, kinship and dates under each name to tell the Mais apart.
 *
 * Pure, like ./personSearch: a list of people and a query in, the rows to offer
 * out. Who is allowed to be chosen at all is the caller's question (./candidacy
 * for a parent or a child), answered before the list gets here.
 */

/** Someone who can be chosen, as much of them as a row needs to draw. */
export interface PickablePerson extends Searchable {
  /** Their photo field, raw: the row's portrait slot decides whether it is a photo. */
  photoUrl: string
}

/** Everything a picker is told about who can be chosen. */
export interface PersonChoices {
  /** The tree being edited, which a photo must belong to for a row to show it. */
  treeId: string
  /** Everyone who could be the answer, in the order the tree records them. */
  people: readonly PickablePerson[]
  /**
   * The line under a name: what they are to whoever is open, and when they
   * lived. A function rather than a field so that it is asked only of the rows
   * drawn — kinship walks both people's ancestors.
   */
  describe: (personId: string) => string
}

/** One offered answer. */
export interface PickerRow {
  id: string
  name: string
  /** Where to mark the name, or null when there is nothing honest to mark. */
  match: readonly [number, number] | null
  /** The nickname the query matched, when it did not match `name` itself. */
  matchedNickname: string | null
  /** True when the row is here by edit distance rather than by spelling. */
  approximate: boolean
}

export interface PickerList {
  rows: PickerRow[]
  /** How many could be offered in all, so a capped list can say what it left out. */
  total: number
}

/**
 * What the picker offers for this query.
 *
 * With nothing typed it offers the first few people who can be chosen, so a
 * small family can be picked from without typing at all and a large one is told
 * how many more there are. Only the named, though: a blank row says nothing,
 * and the search leaves the unnamed out for the same reason.
 *
 * With a query it is the canvas search, ranked and then capped.
 */
export function pickerRows(
  people: readonly PickablePerson[],
  query: string,
  limit: number = SEARCH_LIMIT,
): PickerList {
  if (query.trim() === '') {
    const named = people.filter((person) => person.name.trim() !== '')
    return {
      rows: named.slice(0, limit).map((person) => ({
        id: person.id,
        name: person.name,
        match: null,
        matchedNickname: null,
        approximate: false,
      })),
      total: named.length,
    }
  }

  const found = searchPeople(people, query, limit)
  return {
    rows: found.results.map((result) => ({
      id: result.id,
      name: result.name,
      match: result.match,
      matchedNickname: result.matchedNickname,
      approximate: result.tier === 'typo',
    })),
    total: found.total,
  }
}

/**
 * Where an arrow key takes the cursor in a list of `count` rows, wrapping at
 * both ends. From nowhere (-1), down lands on the first row and up on the last.
 */
export function stepActive(index: number, count: number, step: 1 | -1): number {
  if (count === 0) return -1
  const from = index < 0 || index >= count ? (step === 1 ? -1 : 0) : index
  return (from + step + count) % count
}
