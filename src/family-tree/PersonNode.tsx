import { useEffect, useLayoutEffect, useRef } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { describeOption, type ChoiceOption, type PickedRelative } from './candidacy'
import { fittedFontSize } from './fitText'
import { boxLabel, boxYears } from './personDates'
import { nameLines } from './personName'
import { Portrait } from './PortraitSlot'
import { pressable } from './pressable'
import { TrashIcon } from './TrashIcon'
import type { RelativeKind } from './TreeSession'
import { NODE_H, NODE_W, type PersonNode as PersonNodeData } from './types'

/**
 * The sizes the two name lines are designed at, and the size they will not
 * shrink past. They live here rather than in the stylesheet because the fitting
 * below sets the size on the element, and one source of truth beats two.
 *
 * The given-names line is the smaller of the two: it is the one that carries any
 * middle names, so it is the one most often over its room.
 */
const FIRST_PX = 13
const LAST_PX = 16
const NAME_MIN_PX = 9

/**
 * Size a name line so the whole of it fits the node's fixed width.
 *
 * Measured off the element rather than computed from the string: the node is
 * drawn in a handwriting face whose glyphs are nothing like uniform, so the only
 * honest measure of how wide a name runs is the browser's.
 */
function useFitToWidth(text: string, base: number) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return

    const fit = () => {
      el.style.fontSize = `${base}px`
      // The text is measured with a Range rather than by scrollWidth, which
      // never reports less than the element it is clipped to and so makes every
      // name that fits look like a name that exactly fills its line. Both widths
      // carry the canvas zoom, which cancels in the ratio.
      const range = document.createRange()
      range.selectNodeContents(el)
      const size = fittedFontSize({
        content: range.getBoundingClientRect().width,
        available: el.getBoundingClientRect().width,
        base,
        min: NAME_MIN_PX,
      })
      if (size !== base) el.style.fontSize = `${size}px`
    }

    fit()
    // Gaegu lands after the first paint, and a name measured in the fallback
    // face is wrong by enough to shrink a name that would have fitted.
    document.fonts?.ready.then(fit).catch(() => {})
  }, [text, base])

  return ref
}

/** The pair standing in for ＋ parent or ＋ child once that chip has been pressed. */
export interface ChipChoice {
  relative: PickedRelative
  /** True while the editor is waiting for someone already in the tree to be picked. */
  picking: boolean
  /** Nobody in the tree could be that relative, so "existing" has nobody to offer. */
  existingLocked: boolean
}

export interface PersonNodeFlowData extends Record<string, unknown> {
  node: PersonNodeData
  selected: boolean
  dimmed: boolean
  showChips: boolean
  /** Whether ＋ parent is among the chips; see NodeView. */
  offerParent: boolean
  /** Which of ＋ parent and ＋ child has been pressed, if either; see NodeView. */
  choice: ChipChoice | null
  /** Their photo, already fetched by the editor, or null for the initial. */
  photo: string | null
  onChip: (kind: RelativeKind) => void
  onChoice: (relative: PickedRelative, option: ChoiceOption) => void
  onRemove: () => void
}

/**
 * pressable(), for a control that sits inside a node.
 *
 * The press must not travel on to the node: React Flow would read the click as
 * a click on the person, and Enter or Space as selecting them.
 */
function chipPress(act: () => void) {
  const press = pressable(act)
  return {
    ...press,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation()
      press.onClick()
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
      press.onKeyDown(e)
    },
  }
}

/**
 * "new" and "existing", standing exactly where the chip that was pressed stood.
 *
 * Nothing on screen says which relative the pair is about once the chip has
 * gone but where it is standing — above for a parent, below for a child — so
 * each half carries the whole question as its label.
 */
function ChoiceChips({
  choice,
  personName,
  onChoice,
}: {
  choice: ChipChoice
  personName: string
  onChoice: (relative: PickedRelative, option: ChoiceOption) => void
}) {
  const { relative, picking, existingLocked } = choice
  const newRef = useRef<HTMLDivElement>(null)

  // The chip that was pressed is gone, and the keyboard's place went with it.
  useEffect(() => {
    newRef.current?.focus({ preventScroll: true })
  }, [])

  const existing = `ft-chip${picking ? ' ft-chip--active' : ''}${existingLocked ? ' ft-chip--locked' : ''}`

  return (
    <div className={`ft-chip-choice ft-chip-choice--${relative} nodrag nopan`}>
      <div
        ref={newRef}
        className="ft-chip"
        aria-label={describeOption('new', relative, personName)}
        {...chipPress(() => onChoice(relative, 'new'))}
      >
        new
      </div>
      <div
        className={existing}
        aria-label={describeOption('existing', relative, personName)}
        aria-pressed={picking}
        aria-disabled={existingLocked || undefined}
        {...chipPress(() => {
          if (!existingLocked) onChoice(relative, 'existing')
        })}
      >
        existing
      </div>
    </div>
  )
}

export function PersonNode({ data }: NodeProps & { data: PersonNodeFlowData }) {
  const { node, selected, dimmed, showChips, offerParent, choice, photo, onChip, onChoice, onRemove } = data
  const { first, last } = nameLines(node.name)
  const firstRef = useFitToWidth(first, FIRST_PX)
  const lastRef = useFitToWidth(last, LAST_PX)

  return (
    <div
      className={`ft-node${dimmed ? ' ft-node--dimmed' : ''}`}
      style={{ width: NODE_W, height: NODE_H, left: 0, top: 0 }}
    >
      <Handle type="source" position={Position.Top} id="top" className="ft-handle" />
      <Handle type="target" position={Position.Top} id="top" className="ft-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="ft-handle" />
      <Handle type="target" position={Position.Bottom} id="bottom" className="ft-handle" />
      <Handle type="source" position={Position.Left} id="left" className="ft-handle" />
      <Handle type="target" position={Position.Left} id="left" className="ft-handle" />
      <Handle type="source" position={Position.Right} id="right" className="ft-handle" />
      <Handle type="target" position={Position.Right} id="right" className="ft-handle" />

      {selected && <div className="ft-node-selected-ring" />}
      {/* The face of the box is a real button, so Tab reaches the person and
          Enter or Space opens them. It has no handler of its own: its click,
          from a press or a key, bubbles to React Flow's node, the one path a
          click on the person has always taken. Its label is what a screen
          reader says in place of the initial, the two name lines and the
          bare years. The chips are its siblings, never inside it, since
          nothing in a button can be pressed on its own. */}
      <button type="button" className="ft-node-face" aria-label={boxLabel(node)} aria-current={selected || undefined}>
        {/* Display only: a press on the photo is a press on the person. */}
        <Portrait className="ft-node-portrait" src={photo} name={node.name} />
        <span className="ft-node-text">
          {/* Two lines, so a full name fits where one line would have trailed off
              into an ellipsis. The title carries the whole thing for the rare name
              too long for even that. */}
          <span className="ft-node-name" title={node.name}>
            {first && (
              <span ref={firstRef} className="ft-node-name-first">
                {first}
              </span>
            )}
            {last && (
              <span ref={lastRef} className="ft-node-name-last">
                {last}
              </span>
            )}
          </span>
          <span className="ft-node-dates">{boxYears(node)}</span>
        </span>
      </button>
      {showChips && (
        <>
          {/* ＋ parent and ＋ child ask a question before they add anyone: once
              pressed, the chip gives its place to the two answers. */}
          {choice?.relative === 'parent' ? (
            <ChoiceChips choice={choice} personName={node.name} onChoice={onChoice} />
          ) : (
            offerParent && (
              <div className="ft-chip ft-chip--parent nodrag nopan" {...chipPress(() => onChip('parent'))}>
                ＋ parent
              </div>
            )
          )}
          {choice?.relative === 'child' ? (
            <ChoiceChips choice={choice} personName={node.name} onChoice={onChoice} />
          ) : (
            <div className="ft-chip ft-chip--child nodrag nopan" {...chipPress(() => onChip('child'))}>
              ＋ child
            </div>
          )}
          <div className="ft-chip ft-chip--spouse nodrag nopan" {...chipPress(() => onChip('partner'))}>
            ＋ partner
          </div>
          <div className="ft-chip ft-chip--sibling nodrag nopan" {...chipPress(() => onChip('sibling'))}>
            ＋ sibling
          </div>
          <div className="ft-chip ft-chip--remove nodrag nopan" title="Remove person" aria-label="Remove person" {...chipPress(onRemove)}>
            <TrashIcon />
          </div>
        </>
      )}
    </div>
  )
}
