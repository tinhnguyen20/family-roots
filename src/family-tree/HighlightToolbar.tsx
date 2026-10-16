import type { HighlightChoice, HighlightOption } from './highlight'
import { pressable } from './pressable'

/**
 * The row of readings over the canvas: which of the selected person's relatives
 * to light up.
 *
 * A wall of boxes cannot answer, by being looked at, which of them are *theirs*.
 * So while somebody is selected this stands in the corner with one toggle per
 * reading — pick one and everyone outside it fades.
 *
 * It reads and changes nothing about the tree, so a viewer gets it in full:
 * highlighting is a way of looking, not an edit.
 *
 * Props are values rather than the graph — the options and which one is on. The
 * Editor asks ./highlight for those; this file only has to draw them.
 */
export interface HighlightToolbarProps {
  /**
   * Whose relatives these options are about, as a sentence would name them. It
   * is never drawn — the ring round the selected person says it to the eye —
   * and is the whole of what a screen reader is told the row is for.
   */
  personName: string
  options: HighlightOption[]
  /** The option id that is on, or null for none. */
  activeId: string | null
  onPick: (choice: HighlightChoice) => void
  onClear: () => void
}

export function HighlightToolbar({ personName, options, activeId, onPick, onClear }: HighlightToolbarProps) {
  if (options.length === 0) return null

  return (
    // The canvas is underneath: a pointerdown that reaches it starts a pan, and
    // React Flow reads the gesture as a drag of the background.
    <div
      className="ft-highlight"
      role="group"
      aria-label={`Highlight around ${personName}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {options.map((option) => {
        const active = option.id === activeId
        const classes = ['ft-highlight-option']
        if (option.choice.kind === 'side') classes.push('ft-highlight-option--side')
        if (active) classes.push('ft-highlight-option--active')
        return (
          <div
            key={option.id}
            className={classes.join(' ')}
            data-highlight={option.id}
            aria-pressed={active}
            // A side named off a long name is cut short on screen. This is the
            // whole of it for a pointer; a screen reader is read the words
            // themselves, which the cut does not touch.
            title={option.label}
            // Picking the option that is already on puts the whole tree back:
            // the control that turned the reading on is the one that turns it off.
            {...pressable(() => (active ? onClear() : onPick(option.choice)))}
          >
            <span className="ft-highlight-label">{option.label}</span>
          </div>
        )
      })}
    </div>
  )
}
