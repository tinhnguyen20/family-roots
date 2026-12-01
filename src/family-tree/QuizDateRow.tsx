import { useId, useRef, useState } from 'react'
import { PortraitSlot } from './PortraitSlot'
import { pressable } from './pressable'
import type { DateBlanks, DateRow } from './quiz'
import { blankDigits } from './quizBlank'
import type { DateChange } from './personDates'

type Which = 'birth' | 'death'
type Field = DateChange['field']

/** U+1F54A with U+FE0F, the emoji presentation selector, as the Calendar writes it. */
const DOVE = '\u{1F54A}\u{FE0F}'

const FIELDS: readonly Field[] = ['month', 'day', 'year']
const HINT: Record<Field, string> = { month: 'MM', day: 'DD', year: 'YYYY' }
const NAMED: Record<Field, string> = { month: 'Month', day: 'Day', year: 'Year' }
const OF: Record<Which, string> = { birth: 'of birth', death: 'of death' }

interface QuizDateRowProps {
  row: DateRow
  /** The tree being viewed, which a photo must belong to for the slot to show it. */
  treeId: string
  /** What is in one blank now, as typed, and whether the caret has just left it. */
  onType: (which: Which, field: Field, typed: string, left: boolean) => void
  /** The 🕊️ pressed. */
  onToggleDied: () => void
}

/**
 * One person on page 2 or 3 of the quiz: their portrait slot and name, their
 * birthday as MM / DD / YYYY blanks, and the 🕊️ that says they have died and
 * opens a line for when. Everything it shows is the row the quiz module drew;
 * the blanks hand each keystroke back to it, and what it refuses is said in
 * one line under the row, in the entry's words.
 *
 * A group named by the person, so each "Has died" and each "Year of birth" is
 * about somebody.
 */
export function QuizDateRow({ row, treeId, onType, onToggleDied }: QuizDateRowProps) {
  const ids = useId()
  const { person, said } = row
  const name = person.name.trim()
  const refused = (which: Which, field: Field) => said?.refused === true && said.which === which && said.field === field

  const date = (which: Which, blanks: DateBlanks) => {
    const legacyId = blanks.legacy === null ? undefined : `${ids}-${which}-legacy`
    return (
      <div className="ft-quiz-date">
        <span className="ft-quiz-date-word">{which === 'birth' ? 'born' : 'died'}</span>
        <span className="ft-quiz-date-blanks">
          {blanks.legacy !== null && (
            <span className="ft-quiz-legacy" id={legacyId}>
              written <span className="ft-quiz-legacy-text">{blanks.legacy}</span> before dates had fields
            </span>
          )}
          <span className="ft-quiz-blank-set">
            {FIELDS.map((field, i) => (
              <span key={field} className="ft-quiz-blank-part">
                {i > 0 && (
                  <span className="ft-quiz-slash" aria-hidden="true">
                    /
                  </span>
                )}
                <DigitBlank
                  field={field}
                  value={blanks[field]}
                  label={`${NAMED[field]} ${OF[which]}`}
                  invalid={refused(which, field)}
                  describedBy={legacyId}
                  onType={(typed, left) => onType(which, field, typed, left)}
                />
              </span>
            ))}
          </span>
        </span>
      </div>
    )
  }

  return (
    <div className="ft-quiz-row" role="group" aria-label={name || 'someone unnamed'}>
      <PortraitSlot className="ft-quiz-portrait" photoUrl={person.photoUrl} treeId={treeId} name={person.name} />
      <div className="ft-quiz-row-body">
        <div className="ft-quiz-row-head">
          <span className={name ? 'ft-quiz-name' : 'ft-quiz-name ft-quiz-name--unnamed'}>{name || 'someone unnamed'}</span>
          <div
            className="ft-quiz-dove"
            aria-pressed={row.died}
            aria-label="Has died"
            title="Has died"
            {...pressable(onToggleDied)}
          >
            <span aria-hidden="true">{DOVE}</span>
          </div>
        </div>
        {date('birth', row.birth)}
        {row.died && date('death', row.death)}
        <div className={`ft-quiz-said${said?.refused ? ' ft-quiz-said--refused' : ''}`} role="status">
          {said?.words}
        </div>
      </div>
    </div>
  )
}

/**
 * One MM, DD or YYYY blank: digits only, with the number pad on a phone. While
 * it has the caret it shows what is being typed, every keystroke handed to the
 * quiz; once left it shows what the row holds, so a refused or half-typed
 * value goes back. Leaving is handed to the quiz too, which is when a month or
 * a day of one digit counts.
 */
function DigitBlank({
  field,
  value,
  label,
  invalid,
  describedBy,
  onType,
}: {
  field: Field
  value: string
  label: string
  invalid: boolean
  describedBy: string | undefined
  onType: (typed: string, left: boolean) => void
}) {
  const [typed, setTyped] = useState<string | null>(null)
  // Just focused by a press, whose release would otherwise put the caret
  // down and undo the selection made on focus.
  const pressed = useRef(false)
  const shown = typed ?? value
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      className={`ft-quiz-blank ft-quiz-blank--${field}${shown === '' ? ' ft-quiz-blank--empty' : ''}`}
      value={shown}
      placeholder={HINT[field]}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      maxLength={field === 'year' ? 4 : 2}
      onPointerDown={(e) => {
        pressed.current = document.activeElement !== e.currentTarget
      }}
      onFocus={(e) => {
        setTyped(value)
        // A thumb on a filled blank means to replace what is there: with two
        // digits in it already, nothing more could be typed.
        e.currentTarget.select()
      }}
      onMouseUp={(e) => {
        if (pressed.current) e.preventDefault()
        pressed.current = false
      }}
      onChange={(e) => {
        const next = blankDigits(field, e.target.value)
        setTyped(next)
        onType(next, false)
      }}
      onBlur={() => {
        if (typed !== null) onType(typed, true)
        setTyped(null)
      }}
    />
  )
}
