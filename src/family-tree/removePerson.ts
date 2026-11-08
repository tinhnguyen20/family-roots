/**
 * Removing a person, and what has to be typed before the app will do it.
 *
 * A person comes off the tree for everyone who shares it, and every
 * relationship recorded for them goes too. Nothing in the editor undoes that,
 * so every way of asking for it — the bin in their entry, the one beside their
 * box on the canvas, the Delete key — stops at a dialog that wants their name
 * typed back first. This is that dialog's arithmetic; RemovePersonDialog draws
 * it.
 *
 * Pure, so it can be tested without rendering anything.
 */

/** What to type for someone nobody has named: there is no name to type back. */
export const UNNAMED_CONFIRMATION = 'remove'

/**
 * The words the dialog asks for, exactly as they have to be typed.
 *
 * Runs of whitespace inside a name count as one space. The page draws them as
 * one, so a double space nobody can see would otherwise be a name nobody could
 * type correctly.
 */
export function confirmationFor(name: string): string {
  return tidy(name) || UNNAMED_CONFIRMATION
}

/**
 * Does what has been typed authorise removing someone called `name`?
 *
 * The rule the tree's own deletion uses (deleteTreeFlow's `confirms`): trimmed,
 * and otherwise exact, capitals included, because the typing is the friction and
 * a looser match would be easier to hit by accident than the name itself. Two
 * allowances on top, both for differences nobody can see: a run of spaces is one
 * space (see `confirmationFor`), and both sides are compared in one Unicode
 * form. A Vietnamese keyboard can send "ễ" as one character or as "e" and two
 * marks, which look identical; refusing whichever the keyboard happened to send
 * would refuse a name typed correctly.
 *
 * An empty box never confirms, whatever the name: the box opens empty.
 */
export function confirmsRemoval(typed: string, name: string): boolean {
  const answer = tidy(typed)
  if (answer.length === 0) return false
  return answer === confirmationFor(name)
}

/**
 * As long as the name, or longer, and still not it — so close that the person
 * is looking at a button that will not work rather than at a name half typed.
 * Worth telling them it is a capital or an accent.
 */
export function looksMistyped(typed: string, name: string): boolean {
  return tidy(typed).length >= confirmationFor(name).length && !confirmsRemoval(typed, name)
}

function tidy(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ')
}
