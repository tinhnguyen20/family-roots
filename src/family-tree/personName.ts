/** A person's name, laid out over the two lines a canvas node has room for. */
export interface NameLines {
  /** Everything before the last word: the given (and any middle) names. */
  first: string
  /** The last word of the name, `''` when the name is a single word. */
  last: string
}

/**
 * Split a name over the node's two lines: the last word below, everything else
 * above. Two shorter lines is what lets a node 140px wide show a name in full
 * instead of trailing off into an ellipsis.
 *
 * The last word is the surname here regardless of where the family reckons it
 * belongs — a Vietnamese name has it first and its given name last, and both
 * orderings read correctly split this way, because the line that stands alone is
 * the one word the family uses on its own.
 *
 * A single word goes on the top line, not the bottom: a node whose first line is
 * blank reads as a person whose name failed to load.
 */
export function nameLines(name: string): NameLines {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return { first: words[0] ?? '', last: '' }
  const last = words.pop() as string
  return { first: words.join(' '), last }
}

/**
 * A name as a list, a row or a button shows it. Somebody nobody has named yet
 * is still somebody, and still has to be something a finger can land on.
 */
export function displayName(name: string): string {
  return name.trim() || 'someone unnamed'
}
