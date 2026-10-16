import { Fragment } from 'react'
import type { ParentLine } from './families'
import { pressable } from './pressable'

/**
 * The note above the family bar: whose children the parents of the family on
 * screen are.
 *
 * A family framed on its own has lost the thing that said whose it is — the
 * parents' own parents are somewhere off the top of the screen. So this says it
 * in a sentence per parent, "Mona, child of Maya and Miguel", and each name
 * after "child of" goes up to that family.
 *
 * It stays, where a tooltip would come and go: its names are there to be
 * pressed, and a phone has nothing to hover with.
 *
 * Props are values. ./families writes the lines; this file only has to draw them.
 */
export interface ParentsNoteProps {
  /** One per parent with recorded parents. With none there is no note. */
  lines: ParentLine[]
  /** A name after "child of" was pressed: go up to the family those people head. */
  onGoUp: (familyId: string) => void
}

export function ParentsNote({ lines, onGoUp }: ParentsNoteProps) {
  if (lines.length === 0) return null

  return (
    // The canvas is underneath: a pointerdown that reaches it starts a pan, and
    // React Flow reads the gesture as a drag of the background.
    <div
      className="ft-parents-note"
      role="group"
      aria-label="Whose children the parents are"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {lines.map((line) => (
        <p key={line.parent.id} className="ft-parents-note-line">
          {/* A name is never cut short: the sentence takes another line instead.
              Each name rides with the punctuation after it, so a line never
              starts with a comma; see .ft-parents-note-unit. */}
          <span className="ft-parents-note-unit">
            {/* Only being said, so not underlined and not pressable. */}
            <span className="ft-parents-note-name">
              <span className="ft-parents-note-label">{line.parent.name}</span>
            </span>
            ,
          </span>
          {/* Held together, so a line never ends on "child". */}
          {' child\u00a0of '}
          {line.childOf.map((person, index) => (
            <Fragment key={person.id}>
              {index > 0 && (index === line.childOf.length - 1 ? ' and ' : ' ')}
              <span className="ft-parents-note-unit">
                <span
                  className="ft-parents-note-name ft-parents-note-name--up"
                  aria-label={`${person.name}, go up to this family`}
                  {...pressable(() => onGoUp(line.familyId))}
                >
                  <span className="ft-parents-note-label">{person.name}</span>
                </span>
                {index < line.childOf.length - 2 && ','}
              </span>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  )
}
