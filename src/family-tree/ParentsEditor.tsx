import { Fragment, useState } from 'react'
import { ClauseDone, ClauseLead, PersonLink, PersonPill, type ClauseState } from './Clause'
import { PersonPicker } from './PersonPicker'
import type { PersonChoices } from './personChoices'
import { separatorAfter } from './personEntry'
import { pressable } from './pressable'
import { MAX_RECORDED_PARENTS } from './relations'

/** One recorded parent of the selected person, ready to render. */
export interface ParentRow {
  id: string
  name: string
}

export interface ParentsEditorProps {
  rows: ParentRow[]
  /** Everyone already on the canvas who could be recorded as a parent. */
  candidates: PersonChoices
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
  const [parentId, setParentId] = useState<string | null>(null)

  const close = () => {
    setParentId(null)
    onOpenChange(false)
  }

  // What the picker shows is what Add submits. A candidate can go while the
  // clause is open — a collaborator records them as a parent, or removes them —
  // and the picker goes back to "a new person" when its choice is gone, so
  // reading the id back off state would submit someone it no longer shows.
  const chosen = candidates.people.some((candidate) => candidate.id === parentId) ? parentId : null

  const submit = () => {
    onAdd(chosen)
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
              <PersonPicker
                choices={candidates}
                value={chosen}
                onChange={setParentId}
                onSubmit={submit}
                label="Who the parent is"
              />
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
