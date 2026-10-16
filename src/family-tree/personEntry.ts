/**
 * How a person's entry words a list of relatives.
 *
 * The entry is a few sentences rather than a form — "Child of Mai and Hùng",
 * "Parent of Cara and Eve (with Bob) and Dan" — and the sentences are assembled
 * out of links and pills, not strings, so what lives here is the part that is
 * the same whichever of those is being drawn: which words go between two names,
 * and which children belong in the same breath.
 *
 * Plain TypeScript: no React, no graph. Tests hand it arrays.
 */

/**
 * What follows the name at `index` in a list of `count`: "Mai", "Mai and Hùng",
 * "Mai, Hùng and Lan". Nothing follows the last one — the full stop is the
 * sentence's to add, because a list is not always where a sentence ends.
 */
export function separatorAfter(index: number, count: number): string {
  if (index >= count - 1) return ''
  return index === count - 2 ? ' and ' : ', '
}

/** Children who share their other parent, or who have none recorded. */
export interface CoParentGroup<Row> {
  otherParentId: string | null
  children: Row[]
}

/**
 * A person's children, gathered by who they were had with.
 *
 * Said once per couple rather than once per child: four children with Bob read
 * "Cara, Dan, Eve and Finn (with Bob)", not "(with Bob)" four times. Grouped by
 * the other parent's id and not their name, because a family reuses names and
 * two partners called Mai are still two people.
 *
 * Groups come in the order their first child does. The children with no second
 * parent recorded go last however early they were added: a sentence that ends
 * "...and Dan" says nothing about Dan's other parent, which is exactly what is
 * known, whereas one that opens with him reads as though the others share his.
 */
export function childrenByCoParent<Row extends { otherParentId: string | null }>(rows: Row[]): CoParentGroup<Row>[] {
  const groups = new Map<string, CoParentGroup<Row>>()
  const alone: Row[] = []

  for (const row of rows) {
    if (row.otherParentId === null) {
      alone.push(row)
      continue
    }
    const group = groups.get(row.otherParentId)
    if (group) group.children.push(row)
    else groups.set(row.otherParentId, { otherParentId: row.otherParentId, children: [row] })
  }

  const ordered = [...groups.values()]
  if (alone.length > 0) ordered.push({ otherParentId: null, children: alone })
  return ordered
}
