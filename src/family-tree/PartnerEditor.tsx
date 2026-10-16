import { Fragment, useState } from 'react'
import { ClauseDone, ClauseLead, PersonLink, PersonPill, type ClauseState } from './Clause'
import { pressable } from './pressable'
import { DEFAULT_UNION_KIND, UNION_KINDS, UNION_KIND_LIST, type UnionKind } from './relations'

/** One partnership the selected person is in, ready to render. */
export interface PartnerRow {
  id: string
  partnerId: string
  partnerName: string
  kind: UnionKind
}

/** Someone already on the canvas who could become a partner. */
export interface Candidate {
  id: string
  name: string
}

export interface PartnerEditorProps {
  rows: PartnerRow[]
  candidates: Candidate[]
  /** A reader sees who this person is with, and changes none of it. */
  readOnly: boolean
  onSetKind: (unionId: string, kind: UnionKind) => void
  /** A null partner means "and add a new person to be them". */
  onAdd: (partnerId: string | null, kind: UnionKind) => void
  onRemove: (unionId: string) => void
  /** Walks to the partner, as a parent's or a child's name does. */
  onSelect: (personId: string) => void
}

function KindSelect({
  value,
  label,
  onChange,
}: {
  value: UnionKind
  label: string
  onChange: (kind: UnionKind) => void
}) {
  return (
    <select
      className="ft-input ft-input--mono ft-kin-kind"
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value as UnionKind)}
    >
      {UNION_KIND_LIST.map((kind) => (
        <option key={kind} value={kind}>
          {UNION_KINDS[kind].label}
        </option>
      ))}
    </select>
  )
}

/**
 * The partners clause of a person's entry: "Married to Bob. Previously married
 * to Tyler." — and, opened, the kind of each partnership, the ✕ that unrecords
 * one, and the two ways to record another: with someone already on the canvas,
 * or with a new person.
 *
 * Each partnership is its own sentence, worded by its kind's `phrase` in the
 * registry, so a kind added there reads correctly here without this file
 * hearing about it.
 *
 * Children are not added here. A child belongs to a couple, so the choice of
 * couple is part of adding one, and that whole question lives in
 * DescendantsEditor rather than being split across two clauses.
 */
export function PartnerEditor({
  rows,
  candidates,
  readOnly,
  open,
  onOpenChange,
  onSetKind,
  onAdd,
  onRemove,
  onSelect,
}: PartnerEditorProps & ClauseState) {
  const [partnerId, setPartnerId] = useState('')
  const [kind, setKind] = useState<UnionKind>(DEFAULT_UNION_KIND)

  const close = () => {
    setPartnerId('')
    setKind(DEFAULT_UNION_KIND)
    onOpenChange(false)
  }

  // As in ParentsEditor: what the picker shows is what Add submits, even after
  // a collaborator takes the chosen person out from under it.
  const chosen = candidates.some((candidate) => candidate.id === partnerId) ? partnerId : ''

  const submit = () => {
    onAdd(chosen || null, kind)
    close()
  }

  if (rows.length === 0 && !open) return null

  const toggle = () => (open ? close() : onOpenChange(true))

  return (
    <div className={`ft-entry-clause ft-partners${open ? ' ft-entry-clause--open' : ''}`}>
      {open ? (
        <>
          {/* With partnerships to show, each row's picker says what the words
              that opened the clause said, so they are not repeated above it.
              With none there is nothing to say what the pickers below are for,
              and the hint that opened the clause stays to say it. */}
          {rows.length === 0 && (
            <div className="ft-entry-line">
              <ClauseLead clause="partners" open readOnly={readOnly} title="Change partners" onToggle={toggle}>
                add a partner
              </ClauseLead>
            </div>
          )}
          {rows.map((row) => (
            <div className="ft-entry-line ft-kin-row" key={row.id}>
              <KindSelect
                value={row.kind}
                label={`Partnership with ${row.partnerName}`}
                onChange={(next) => onSetKind(row.id, next)}
              />
              <PersonPill
                id={row.partnerId}
                name={row.partnerName}
                kin="partner"
                onSelect={onSelect}
                remove={{
                  label: `Remove the partnership with ${row.partnerName}`,
                  act: () => onRemove(row.id),
                }}
              />
            </div>
          ))}
        </>
      ) : (
        <div className="ft-entry-line">
          {rows.map((row, index) => (
            <Fragment key={row.id}>
              {index > 0 && ' '}
              <ClauseLead clause="partners" open={false} readOnly={readOnly} title="Change partners" onToggle={toggle}>
                {UNION_KINDS[row.kind].phrase}
              </ClauseLead>{' '}
              <PersonLink id={row.partnerId} name={row.partnerName} kin="partner" onSelect={onSelect} />.
            </Fragment>
          ))}
        </div>
      )}

      {open && (
        <div className={`ft-entry-edit${rows.length > 0 ? ' ft-entry-edit--after-rows' : ''}`}>
          <select
            className="ft-input ft-input--mono ft-entry-who"
            value={chosen}
            aria-label="Who the partnership is with"
            onChange={(e) => setPartnerId(e.target.value)}
          >
            <option value="">＋ a new person</option>
            {candidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
          <KindSelect value={kind} label="Kind of partnership" onChange={setKind} />
          <div className="ft-kin-btn ft-kin-btn--accent" {...pressable(submit)}>
            Add
          </div>
          <ClauseDone onDone={close} />
        </div>
      )}
    </div>
  )
}
