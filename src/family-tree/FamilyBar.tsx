import { placeInWords } from './families'
import { pressable } from './pressable'

/**
 * The arrows that step through the families at the bottom of a tree, and the
 * position between them.
 *
 * It stands in the command bar, in both shells: on a wide screen after ＋ Person,
 * on a phone alone. The position states where the arrows are standing and
 * nothing about what is lit — "2 of 5" is as true with everyone put back as it
 * is with the family framed.
 *
 * It reads the tree and changes nothing, so a viewer gets it in full: browsing
 * is a way of looking, not an edit.
 *
 * Props are values. ./families decides which families are stops and in what
 * order, and the Editor keeps the place; this file only has to draw them.
 */
export interface FamilyBarProps {
  /** How many families the arrows step through. With none there is no bar. */
  count: number
  /** Which of them the arrows are standing on, counted from one, or null before the first step. */
  place: number | null
  /** The canvas is on a family reached by going up from the place. */
  above: boolean
  /** The arrows wrap round at both ends, so there is always somewhere to go. */
  onPrevious: () => void
  onNext: () => void
  /** Back to the family at the place, framed again. */
  onReturn: () => void
}

export function FamilyBar({ count, place, above, onPrevious, onNext, onReturn }: FamilyBarProps) {
  const words = placeInWords(count, place, above)

  const arrow = (glyph: string, name: string, act: () => void) => (
    <div className="ft-command-item ft-family-arrow" aria-label={name} {...pressable(act)}>
      <span aria-hidden="true">{glyph}</span>
    </div>
  )

  return (
    <div className="ft-family-bar" role="group" aria-label="Browse families">
      {arrow('‹', 'Previous family', onPrevious)}
      {place === null ? (
        // A count, and nothing to go back to yet.
        <div className="ft-family-position">{words}</div>
      ) : (
        <div
          className="ft-command-item ft-family-position"
          // What it says, then what it does: the words on it are only where
          // the arrows stand.
          aria-label={above ? `${words}, back down to that family` : `${words}, show this family again`}
          {...pressable(onReturn)}
        >
          {words}
        </div>
      )}
      {arrow('›', 'Next family', onNext)}
    </div>
  )
}
