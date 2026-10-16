import type { KeyboardEvent } from 'react'

interface BlankProps {
  value: string
  onChange: (value: string) => void
  /** What the blank says while it is empty: the hint for what belongs in it. */
  placeholder: string
  /** A blank sits mid-sentence with no label of its own; this is its name to a screen reader. */
  label: string
  /** Handwriting for what a person would say, typewriter for what the system records. */
  face: 'script' | 'mono'
  /** Wraps onto further lines rather than scrolling sideways: a name, the notes. */
  multiline?: boolean
  /**
   * Given, Enter is taken instead of typed: a name is one value however many
   * lines it wraps to, and a nickname is not one until Enter says so.
   */
  onEnter?: (field: HTMLInputElement | HTMLTextAreaElement) => void
  /** A reader gets the words and no field. */
  readOnly?: boolean
  className?: string
  /** Where a spec, or the panel putting focus back, finds this blank. */
  entry?: string
}

/**
 * A blank in a sentence: text that is edited where it stands.
 *
 * It is always a real field and never a label that turns into one. A swap
 * would have to move the caret into something that did not exist a moment
 * ago, and every way of doing that loses a keystroke somewhere; it would also
 * walk past the editor's keyboard shortcuts, which leave Backspace and "/"
 * alone by asking whether the caret is in an INPUT or a TEXTAREA.
 *
 * A field cannot size itself to what is typed in it, so the wrapper lays the
 * value out a second time, unseen, in the same grid cell, and the field takes
 * that cell's size (see .ft-blank in the stylesheet). No measuring, and it is
 * right on the first frame.
 *
 * A reader gets a plain span, and nothing at all for a value nobody recorded:
 * the sentence around it decides whether it still has anything to say.
 */
export function Blank({
  value,
  onChange,
  placeholder,
  label,
  face,
  multiline = false,
  onEnter,
  readOnly = false,
  className = '',
  entry,
}: BlankProps) {
  if (readOnly) {
    if (!value) return null
    return (
      <span className={`ft-blank-text ft-blank--${face} ${className}`} data-entry={entry}>
        {value}
      </span>
    )
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || !onEnter) return
    e.preventDefault()
    onEnter(e.currentTarget)
  }

  const frame = [
    'ft-blank',
    `ft-blank--${face}`,
    multiline ? 'ft-blank--multiline' : '',
    value ? '' : 'ft-blank--empty',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={frame} data-value={value || placeholder}>
      {multiline ? (
        <textarea
          rows={1}
          value={value}
          placeholder={placeholder}
          aria-label={label}
          data-entry={entry}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
      ) : (
        <input
          // The grid cell sizes it; left alone, a text field insists on room
          // for twenty characters.
          size={1}
          value={value}
          placeholder={placeholder}
          aria-label={label}
          data-entry={entry}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
      )}
    </span>
  )
}
