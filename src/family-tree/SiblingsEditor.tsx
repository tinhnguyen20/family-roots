import { Fragment } from 'react'
import { ClauseDone, ClauseLead, PersonLink, PersonPill, type ClauseState } from './Clause'
import { separatorAfter } from './personEntry'
import { pressable } from './pressable'

/** One sibling of the selected person, ready to render. */
export interface SiblingRow {
  id: string
  name: string
}

export interface SiblingsEditorProps {
  rows: SiblingRow[]
  /** A reader still walks across the tree from here. */
  readOnly: boolean
  /**
   * Whether a sibling can be recorded at all, which takes a recorded parent to
   * share. Without one the session would add a person joined to nobody, and
   * this clause would go on saying they have no siblings.
   */
  canAdd: boolean
  /** Adds a new person under the same parents. */
  onAdd: () => void
  onSelect: (personId: string) => void
}

/**
 * The siblings clause of a person's entry: "Sibling of Lan and Tú".
 *
 * Nobody is stored as a sibling. The list is everyone who shares a recorded
 * parent, so there is nothing here to unrecord — a sibling stops being one when
 * a parent is unrecorded, in that person's own parents clause — and the only
 * thing to do is add another child to the same parents.
 */
export function SiblingsEditor({
  rows,
  readOnly,
  canAdd,
  open,
  onOpenChange,
  onAdd,
  onSelect,
}: SiblingsEditorProps & ClauseState) {
  const close = () => onOpenChange(false)

  const add = () => {
    onAdd()
    close()
  }

  if (rows.length === 0 && !open) return null

  return (
    <div className={`ft-entry-clause ft-siblings${open ? ' ft-entry-clause--open' : ''}`}>
      <div className="ft-entry-line">
        <ClauseLead
          clause="siblings"
          open={open}
          readOnly={readOnly}
          title="Add a sibling"
          onToggle={() => (open ? close() : onOpenChange(true))}
        >
          {/* Opened on someone with no siblings, it was the hint that was
              pressed, and "Sibling of" with nobody after it says nothing. */}
          {rows.length > 0 ? 'Sibling of' : 'add a sibling'}
        </ClauseLead>{' '}
        {open ? (
          rows.map((row) => <PersonPill key={row.id} id={row.id} name={row.name} kin="sibling" onSelect={onSelect} />)
        ) : (
          <>
            {rows.map((row, index) => (
              <Fragment key={row.id}>
                <PersonLink id={row.id} name={row.name} kin="sibling" onSelect={onSelect} />
                {separatorAfter(index, rows.length)}
              </Fragment>
            ))}
            .
          </>
        )}
      </div>

      {open && (
        <div className="ft-entry-edit">
          {canAdd ? (
            <div className="ft-kin-btn ft-kin-btn--accent" {...pressable(add)}>
              ＋ Add sibling
            </div>
          ) : (
            <div className="ft-kin-sub">siblings share a parent, so add a parent first</div>
          )}
          <ClauseDone onDone={close} />
        </div>
      )}
    </div>
  )
}
