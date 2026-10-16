import { describeKinship, type FamilyGraph } from './familyGraph'
import type { PersonNode } from './types'

/**
 * How a person is introduced in a list: what they are to whoever is open, and
 * when they lived.
 *
 * A search for "mai" in a family with four of them returns four identical rows
 * unless something under the name tells them apart. Kinship is what tells them
 * apart, because it is the thing the person searching already knows — "the Mai
 * who is Dad's cousin" — and the dates are what separate a grandmother from the
 * granddaughter named after her.
 *
 * Two judgements live here:
 *
 *  - *Silence beats a non-answer.* A piece with nothing to say is left out
 *    rather than spelled out: no relationship for someone unrelated, no dates
 *    for someone whose dates nobody recorded, and no separator around either.
 *    `describeKinship` answers "no recorded relation", which is right in a
 *    sentence and noise repeated down eight rows of a tree whose branches are
 *    mostly unconnected.
 *  - *Dates are passed through as the family wrote them.* They are free text on
 *    the Person, and "circa 1952" is a date a family keeps on purpose. Nothing
 *    here parses, validates or reformats one.
 */

/**
 * A person's life dates as this app writes them: `1930–2001`, `1952–`, `–2011`,
 * or nothing at all.
 *
 * The trailing dash on a living person is what the members list already shows,
 * and a death date with no birth is shown rather than dropped — a tree that
 * records only when someone died is recording the thing it knows.
 */
export function lifeDates(person: Pick<PersonNode, 'birth' | 'death'>): string {
  if (!person.birth && !person.death) return ''
  return `${person.birth}–${person.death}`
}

/**
 * The line under a name, or `''` when there is nothing honest to put there.
 *
 * `relativeTo` is whoever is open — the person every row is described against.
 * Null means nobody is open, and then there is nothing for anyone to be related
 * to, so the row falls back to dates.
 */
export function personSummary(
  graph: FamilyGraph,
  personId: string,
  relativeTo: string | null,
): string {
  const person = graph.person(personId)
  if (!person) return ''

  const parts: string[] = []
  const kinship = kinshipLine(graph, personId, relativeTo)
  if (kinship) parts.push(kinship)
  const dates = lifeDates(person)
  if (dates) parts.push(dates)
  return parts.join(' · ')
}

function kinshipLine(graph: FamilyGraph, personId: string, relativeTo: string | null): string {
  if (!relativeTo) return ''
  if (relativeTo === personId) return 'open now'
  // Arguments in this order and not the other: relationshipBetween(a, b) answers
  // what *b* is to *a*, so the person already open goes first. Backwards, every
  // row would say child where it means parent.
  const kinship = graph.relationshipBetween(relativeTo, personId)
  if (kinship.kind === 'unrelated') return ''
  if (kinship.kind === 'self') return 'open now'
  return describeKinship(kinship)
}
