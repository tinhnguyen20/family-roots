import { Fragment, useState } from 'react'
import { ClauseDone, ClauseLead, PersonLink, PersonPill, type ClauseState } from './Clause'
import { PersonPicker } from './PersonPicker'
import type { PersonChoices } from './personChoices'
import { childrenByCoParent, separatorAfter } from './personEntry'
import { pressable } from './pressable'

/** One child of the selected person, ready to render. */
export interface ChildRow {
  id: string
  name: string
  /** The child's other parent, when one is recorded. */
  otherParentId: string | null
  otherParentName: string | null
}

/** A partner the selected person could have had this child with. */
export interface CoParentOption {
  unionId: string
  partnerName: string
}

/** The value the picker uses for "no second parent"; no union id can be empty. */
const ALONE = ''

export interface DescendantsEditorProps {
  rows: ChildRow[]
  coParents: CoParentOption[]
  /** Everyone already on the canvas who could be recorded as a child (./candidacy). */
  candidates: PersonChoices
  /** A reader walks down the tree from here, and adds nobody to it. */
  readOnly: boolean
  /** A new child. A null union records them under the selected person alone. */
  onAddChild: (unionId: string | null) => void
  /** Someone already on the canvas, recorded as this person's child. */
  onAddExisting: (childId: string) => void
  onSelect: (personId: string) => void
}

/**
 * The children clause of a person's entry: "Parent of Cara and Eve (with Bob)
 * and Dan", and the one place in the entry a child is added.
 *
 * A child belongs to a couple, not to a person, so adding one asks which couple
 * whenever there is a question — the picker lists every partner plus "no second
 * parent". Someone with no partners is not asked, because there is nothing to
 * ask. Guessing instead would file a child under the wrong couple, and nothing
 * on screen would say so.
 *
 * The child can also be someone already on the canvas, found by name. Then
 * only this person's parentage is recorded and the couple is not asked: the
 * child may already have their other parent, and guessing one would be the
 * same silent mistake.
 *
 * The sentence names the other parent once per couple, and says nothing after a
 * child who has none recorded: an absent "(with …)" is the whole of what is
 * known about them.
 */
export function DescendantsEditor({
  rows,
  coParents,
  candidates,
  readOnly,
  open,
  onOpenChange,
  onAddChild,
  onAddExisting,
  onSelect,
}: DescendantsEditorProps & ClauseState) {
  // Null until somebody picks. The default is worked out when it is drawn, not
  // when the panel mounted: a partner added a moment ago is a valid answer and
  // must be the one offered.
  const [unionId, setUnionId] = useState<string | null>(null)
  const [childId, setChildId] = useState<string | null>(null)

  const close = () => {
    setUnionId(null)
    setChildId(null)
    onOpenChange(false)
  }

  // As below: a chosen child a collaborator took away is not submitted.
  const existing = candidates.people.some((candidate) => candidate.id === childId) ? childId : null

  // As in ParentsEditor: what the picker shows is what Add submits. A partner
  // unrecorded while the clause is open must not be submitted off stale state.
  const offered = unionId !== null && (unionId === ALONE || coParents.some((option) => option.unionId === unionId))
  const chosen = offered ? unionId : (coParents[0]?.unionId ?? ALONE)

  const submit = () => {
    if (existing) onAddExisting(existing)
    else onAddChild(chosen === ALONE ? null : chosen)
    close()
  }

  if (rows.length === 0 && !open) return null

  const groups = childrenByCoParent(rows)

  return (
    <div className={`ft-entry-clause ft-descendants${open ? ' ft-entry-clause--open' : ''}`}>
      <div className="ft-entry-line">
        <ClauseLead
          clause="children"
          open={open}
          readOnly={readOnly}
          title="Add a child"
          onToggle={() => (open ? close() : onOpenChange(true))}
        >
          Parent of
        </ClauseLead>{' '}
        {open ? (
          rows.map((row) => <PersonPill key={row.id} id={row.id} name={row.name} kin="child" onSelect={onSelect} />)
        ) : (
          <>
            {groups.map((group, groupIndex) => (
              <Fragment key={group.otherParentId ?? ALONE}>
                {group.children.map((row, index) => (
                  <Fragment key={row.id}>
                    <PersonLink id={row.id} name={row.name} kin="child" onSelect={onSelect} />
                    {separatorAfter(index, group.children.length)}
                  </Fragment>
                ))}
                {group.otherParentId !== null && (
                  <>
                    {' (with '}
                    <PersonLink
                      id={group.otherParentId}
                      name={group.children[0].otherParentName ?? ''}
                      kin="coparent"
                      onSelect={onSelect}
                    />
                    )
                  </>
                )}
                {separatorAfter(groupIndex, groups.length)}
              </Fragment>
            ))}
            .
          </>
        )}
      </div>

      {open && (
        <div className="ft-entry-edit">
          <PersonPicker
            choices={candidates}
            value={existing}
            onChange={setChildId}
            onSubmit={submit}
            label="Who the child is"
          />
          {coParents.length > 0 && existing === null && (
            <select
              className="ft-input ft-input--mono ft-entry-who"
              value={chosen}
              aria-label="The child’s other parent"
              onChange={(e) => setUnionId(e.target.value)}
            >
              {coParents.map((option) => (
                <option key={option.unionId} value={option.unionId}>
                  with {option.partnerName}
                </option>
              ))}
              <option value={ALONE}>no second parent</option>
            </select>
          )}
          <div className="ft-kin-btn ft-kin-btn--accent" {...pressable(submit)}>
            Add
          </div>
          <ClauseDone onDone={close} />
        </div>
      )}
    </div>
  )
}
