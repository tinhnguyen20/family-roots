import type { ReactNode } from 'react'
import { pressable } from './pressable'

/**
 * The pieces every clause of a person's entry is written with.
 *
 * A clause is one kind of fact about a person, said as a sentence: who their
 * parents are, who they married, whose parent they are. Three marks carry the
 * whole of how it is used, and they are drawn here so no clause can draw its
 * own:
 *
 *  - a solid rule under words is something to change — press it;
 *  - a dotted one under a name goes to that person;
 *  - a dashed one is something nobody has recorded yet.
 */

/** Which clause of the entry: what the panel keeps open, and where it puts focus back. */
export type ClauseId = 'nicknames' | 'parents' | 'siblings' | 'partners' | 'children'

/** What each clause is told about being open; the panel keeps one open at a time. */
export interface ClauseState {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** A name nobody has typed yet still has to be something a finger can land on. */
const shown = (name: string) => name.trim() || 'someone unnamed'

/**
 * The words a clause opens with — "Child of", "Married to" — which are also
 * how it is changed. Pressing them opens the clause where it stands; pressing
 * them again puts it away.
 *
 * A reader gets the same words with nothing to press.
 */
export function ClauseLead({
  clause,
  open,
  readOnly,
  title,
  onToggle,
  children,
}: {
  clause: ClauseId
  open: boolean
  readOnly: boolean
  /** What pressing it is for, in the words of the thing changed: "Change parents". */
  title: string
  onToggle: () => void
  children: ReactNode
}) {
  if (readOnly) return <span className="ft-entry-lead">{children}</span>

  return (
    <span
      className={`ft-entry-lead ft-entry-handle${open ? ' ft-entry-handle--open' : ''}`}
      data-clause={clause}
      title={title}
      aria-expanded={open}
      {...pressable(onToggle)}
    >
      {children}
    </span>
  )
}

/** A relative's name, which goes to them. */
export function PersonLink({
  id,
  name,
  kin,
  onSelect,
}: {
  id: string
  name: string
  /** What this person is to whoever is open; a spec's handle on the right name. */
  kin: string
  onSelect: (personId: string) => void
}) {
  return (
    <span
      className="ft-kin-name ft-kin-name--link"
      data-kin={kin}
      title={`Open ${shown(name)}`}
      {...pressable(() => onSelect(id))}
    >
      {shown(name)}
    </span>
  )
}

/**
 * A relative inside an open clause: the same name, in a tag, with the ✕ that
 * unrecords them beside it. The ✕ only exists here — never in the sentence a
 * thumb scrolls past — because it takes one press and says nothing afterwards.
 */
export function PersonPill({
  id,
  name,
  kin,
  onSelect,
  remove,
}: {
  id: string
  name: string
  kin: string
  onSelect: (personId: string) => void
  /** Absent where there is nothing to unrecord from here, as with a child. */
  remove?: { label: string; act: () => void }
}) {
  return (
    <span className="ft-entry-pill">
      <PersonLink id={id} name={name} kin={kin} onSelect={onSelect} />
      {remove && <RemoveMark label={remove.label} act={remove.act} />}
    </span>
  )
}

/**
 * The ✕ on a tag in an open clause: unrecords the one thing it sits beside.
 *
 * It hands the focus to the clause's "done" first. The ✕ leaves with its tag,
 * and focus that was on it would fall back to the page — where Backspace, on a
 * wide screen, removes the selected person. "done" is the one control an open
 * clause always has, and it is what comes next anyway.
 */
export function RemoveMark({ label, act }: { label: string; act: () => void }) {
  return (
    <span
      className="ft-kin-x"
      title={label}
      aria-label={label}
      {...pressable(() => {
        document.querySelector<HTMLElement>('.ft-entry-clause--open .ft-entry-done')?.focus()
        act()
      })}
    >
      ✕
    </span>
  )
}

/** Puts an open clause away. A word, not a button: there is nothing to confirm. */
export function ClauseDone({ onDone }: { onDone: () => void }) {
  return (
    <span className="ft-entry-done" {...pressable(onDone)}>
      done
    </span>
  )
}
