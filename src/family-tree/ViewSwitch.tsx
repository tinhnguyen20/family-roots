import { pressable } from './pressable'

/**
 * What the editor shows under its top bar: the canvas, or the Calendar view's
 * list of birthdays and anniversaries.
 *
 * Never remembered: a tree always opens on the canvas, and the view is not
 * sent, saved or put in a link. Only the editor holds it, for as long as the
 * tree is open.
 */
export type EditorView = 'tree' | 'calendar'

const VIEWS: ReadonlyArray<[view: EditorView, label: string]> = [
  ['tree', 'Tree'],
  ['calendar', 'Calendar'],
]

export interface ViewSwitchProps {
  view: EditorView
  /**
   * While a relative is being picked the canvas is asking one thing, and the
   * switch waits until it has been answered or called off. It stays in its
   * place and a tab stop, the way every locked control here does.
   */
  locked: boolean
  onChange: (view: EditorView) => void
}

/**
 * "Tree | Calendar" in the top bar, in both shells, between the tree's name and
 * the people present.
 *
 * A quiet pair of text actions with the current one marked: Share stays the
 * bar's one gold control. Each choice says whether it is current, so a screen
 * reader hears which view this is as well as how to reach the other.
 */
export function ViewSwitch({ view, locked, onChange }: ViewSwitchProps) {
  return (
    <div className="ft-pair ft-view-switch" role="group" aria-label="View">
      {VIEWS.map(([value, label]) => (
        <div
          key={value}
          className="ft-pair-choice"
          aria-pressed={view === value}
          aria-disabled={locked || undefined}
          {...pressable(() => {
            if (!locked) onChange(value)
          })}
        >
          {label}
        </div>
      ))}
    </div>
  )
}
