import { placeInWords } from './families'
import type { ViewSwitches } from './familyView'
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
 * Once a family is in focus, two toggles stand after the arrows: Grandparents
 * and Partners, who else to show with the family (see ./familyView).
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
  /**
   * The family view's two switches, or null while no family is in focus: with
   * nothing framed they have nothing to act on, and are not offered.
   */
  switches: ViewSwitches | null
  onSwitch: (which: keyof ViewSwitches) => void
}

const SWITCHES: { which: keyof ViewSwitches; label: string; name: string }[] = [
  { which: 'grandparents', label: 'Grandparents', name: 'Show grandparents' },
  { which: 'partners', label: 'Partners', name: 'Show partners' },
]

export function FamilyBar({ count, place, above, onPrevious, onNext, onReturn, switches, onSwitch }: FamilyBarProps) {
  const words = placeInWords(count, place, above)

  const arrow = (glyph: string, name: string, act: () => void) => (
    <div className="ft-command-item ft-family-arrow" aria-label={name} {...pressable(act)}>
      <span aria-hidden="true">{glyph}</span>
    </div>
  )

  return (
    <>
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
      {switches && (
        <>
          <div className="ft-command-divider ft-family-switches-divider" />
          {/* Toggles, so each says whether it is on. What they bring in is
              ./familyView's to decide, not this file's. */}
          <div className="ft-family-switches" role="group" aria-label="Show with the family">
            {SWITCHES.map(({ which, label, name }) => (
              <div
                key={which}
                className="ft-command-item ft-family-switch"
                aria-label={name}
                aria-pressed={switches[which]}
                {...pressable(() => onSwitch(which))}
              >
                {label}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
