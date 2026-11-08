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
  /** `numeric` brings up a phone's number pad: a year. */
  inputMode?: 'numeric'
  maxLength?: number
  /** What is in it breaks a rule and was not saved; the words saying which are elsewhere. */
  invalid?: boolean
  /** The id of whatever else should be read out with this blank's name. */
  describedBy?: string
  onBlur?: () => void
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
  inputMode,
  maxLength,
  invalid = false,
  describedBy,
  onBlur,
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
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          data-entry={entry}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        />
      ) : (
        <input
          // The grid cell sizes it; left alone, a text field insists on room
          // for twenty characters.
          size={1}
          value={value}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          inputMode={inputMode}
          maxLength={maxLength}
          data-entry={entry}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        />
      )}
    </span>
  )
}

interface PickBlankProps {
  /** The choice it holds, as one of the options' values, or '' for none. */
  value: string
  /** What can be picked, in order. The empty choice that clears it goes in front of them. */
  options: { value: string; label: string }[]
  onPick: (value: string) => void
  /** What the blank says while it is empty, which is also what the choice that empties it says. */
  placeholder: string
  /** Its name to a screen reader, as for a typed blank. */
  label: string
  /** Not to be opened yet: a day, before there is a month for it to be in. */
  disabled?: boolean
  /** Its last choice broke a rule and was not saved. */
  invalid?: boolean
  describedBy?: string
  entry?: string
}

/**
 * A blank in a sentence that is picked rather than typed: the month and the
 * day of a date.
 *
 * What it holds is drawn as a blank, words with a rule under them, and a real
 * <select> is laid over the words unseen, the way the sex sign is. So a phone
 * brings up its own wheel, a keyboard gets the browser's own type-ahead and
 * arrow keys, and nothing here draws a menu.
 *
 * The select is controlled: a choice the caller does not take, because it
 * broke a rule, leaves the blank showing what it held before.
 */
export function PickBlank({
  value,
  options,
  onPick,
  placeholder,
  label,
  disabled = false,
  invalid = false,
  describedBy,
  entry,
}: PickBlankProps) {
  const chosen = options.find((option) => option.value === value)
  return (
    <span className={`ft-blank-pick ft-blank--mono${chosen ? '' : ' ft-blank-pick--empty'}`}>
      <span aria-hidden="true">{chosen ? chosen.label : placeholder}</span>
      <select
        value={chosen ? value : ''}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        data-entry={entry}
        onChange={(e) => onPick(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  )
}
