import { Fragment, useState } from 'react'
import { ClauseDone, ClauseLead, PersonLink, PersonPill, type ClauseState } from './Clause'
import { separatorAfter } from './personEntry'
import { pressable } from './pressable'
import { MAX_RECORDED_PARENTS } from './relations'

/** One recorded parent of the selected person, ready to render. */
export interface ParentRow {
  id: string
  name: string
}

/** Someone already on the canvas who could be recorded as a parent. */
export interface ParentCandidate {
  id: string
  name: string
}

/** The value the picker uses for "a new person"; no person id is empty. */
const NEW_PERSON = ''

export interface ParentsEditorProps {
  rows: ParentRow[]
  candidates: ParentCandidate[]
  /** A reader still walks the tree from here; they just cannot change it. */
  readOnly: boolean
  /** A null parent means "and add a new person to be them". */
  onAdd: (parentId: string | null) => void
  onRemove: (parentId: string) => void
  onSelect: (personId: string) => void
}

/**
 * The parents clause of a person's entry: "Child of Mai and Hùng", and the two
 * ways to record one — a new person, or someone already on the canvas.
 *
 * The second is why this clause exists. A tree grows outwards from whoever was
 * entered first, so the second parent of a child is usually already there by the
 * time anyone thinks to say so: added as the first parent's partner, or entered
 * from their own side of the family. Until this clause, the only ＋ parent was
 * one that minted a new person, and the two people already on screen could not
 * be joined up — the child ended up with one parent, and the partner's own
 * children stayed unlisted.
 *
 * Removing here unrecords the parentage only. Neither person leaves the canvas,
 * which is what separates this ✕ from the bin that removes a person.
 *
 * With nobody recorded and nothing open it draws nothing: the entry's line of
 * hints is where "add parents" is offered.
 */
export function ParentsEditor({
  rows,
  candidates,
  readOnly,
  open,
  onOpenChange,
  onAdd,
  onRemove,
  onSelect,
}: ParentsEditorProps & ClauseState) {
  const [parentId, setParentId] = useState<string>(NEW_PERSON)

  const close = () => {
    setParentId(NEW_PERSON)
    onOpenChange(false)
  }

  // What the picker shows is what Add submits. A candidate can go while the
  // clause is open — a collaborator records them as a parent, or removes them —
  // and the select falls back to its first option when its value is gone, so
  // reading the id back off state would submit someone the list no longer offers.
  const chosen = candidates.some((candidate) => candidate.id === parentId) ? parentId : NEW_PERSON

  const submit = () => {
    onAdd(chosen || null)
    close()
  }

  if (rows.length === 0 && !open) return null

  const full = rows.length >= MAX_RECORDED_PARENTS

  return (
    <div className={`ft-entry-clause ft-parents${open ? ' ft-entry-clause--open' : ''}`}>
      <div className="ft-entry-line">
        <ClauseLead
          clause="parents"
          open={open}
          readOnly={readOnly}
          title="Change parents"
          onToggle={() => (open ? close() : onOpenChange(true))}
        >
          Child of
        </ClauseLead>{' '}
        {open ? (
          rows.map((row) => (
            <PersonPill
              key={row.id}
              id={row.id}
              name={row.name}
              kin="parent"
              onSelect={onSelect}
              remove={{ label: `Remove ${row.name} as a parent`, act: () => onRemove(row.id) }}
            />
          ))
        ) : (
          <>
            {rows.map((row, index) => (
              <Fragment key={row.id}>
                <PersonLink id={row.id} name={row.name} kin="parent" onSelect={onSelect} />
                {separatorAfter(index, rows.length)}
              </Fragment>
            ))}
            .
          </>
        )}
      </div>

      {open && (
        <div className="ft-entry-edit">
          {full ? (
            <div className="ft-kin-sub">two recorded parents is the most anyone can have</div>
          ) : (
            <>
              <select
                className="ft-input ft-input--mono ft-entry-who"
                value={chosen}
                aria-label="Who the parent is"
                onChange={(e) => setParentId(e.target.value)}
              >
                <option value={NEW_PERSON}>＋ a new person</option>
                {candidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
              </select>
              <div className="ft-kin-btn ft-kin-btn--accent" {...pressable(submit)}>
                Add
              </div>
            </>
          )}
          <ClauseDone onDone={close} />
        </div>
      )}
    </div>
  )
}
