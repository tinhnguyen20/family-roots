import { Fragment, useEffect, useRef, useState } from 'react'
import { ClauseDone, ClauseLead, RemoveMark, type ClauseId, type ClauseState } from './Clause'
import { DescendantsEditor, type DescendantsEditorProps } from './DescendantsEditor'
import { Blank } from './InlineField'
import { ParentsEditor, type ParentsEditorProps } from './ParentsEditor'
import { PartnerEditor, type PartnerEditorProps } from './PartnerEditor'
import { separatorAfter } from './personEntry'
import { pressable } from './pressable'
import { SEXES, SEX_LIST, sexOf } from './sex'
import { SiblingsEditor, type SiblingsEditorProps } from './SiblingsEditor'
import { TrashIcon } from './TrashIcon'
import type { PersonNode } from './types'

function initialOf(name: string) {
  return (name || '?').trim()[0] || '?'
}

type PersonPatch = Partial<Pick<PersonNode, 'name' | 'nicknames' | 'birth' | 'death' | 'notes' | 'photoUrl' | 'sex'>>

/**
 * The sign beside the name, which is also how the sex is recorded: a real
 * <select> laid over it, unseen, the way the login's country picker is — so a
 * phone brings up its own wheel and nothing here draws a menu.
 *
 * Unrecorded is a real answer, and it is drawn as what it is: nothing for a
 * reader, and for someone who may change it an empty dashed ring, the mark this
 * app uses for a thing nobody has filled in.
 */
function SexMark({
  sex,
  readOnly,
  onChange,
}: {
  sex: PersonNode['sex']
  readOnly: boolean
  onChange: (sex: PersonNode['sex']) => void
}) {
  const { mark, label } = SEXES[sex]

  if (readOnly) {
    if (!mark) return null
    return (
      <span className="ft-entry-sex" role="img" aria-label={label}>
        {mark}
      </span>
    )
  }

  return (
    <span className={`ft-entry-sex ft-entry-sex--pick${mark ? '' : ' ft-entry-sex--unset'}`}>
      <span aria-hidden="true">{mark}</span>
      <select
        className="ft-entry-sex-select"
        aria-label="Sex"
        title={`Sex: ${label}`}
        value={sex}
        onChange={(e) => onChange(sexOf(e.target.value))}
      >
        {SEX_LIST.map((value) => (
          <option key={value} value={value}>
            {SEXES[value].label}
          </option>
        ))}
      </select>
    </span>
  )
}

/**
 * Nicknames, under the name they stand in for: "also known as “Rose” and
 * “Little Bear”".
 *
 * What is typed is not itself a nickname until Enter says so, so the blank
 * keeps its own draft rather than reporting every keystroke — a half-typed word
 * is not a name anyone gave this person. Keyed by the person, like the clauses
 * below, so switching people does not carry over a half-typed draft.
 *
 * Someone with no nicknames gets the blank straight away; there is nothing to
 * open. Once there is one, the words in front are what open the list, and the
 * ✕ on each name only exists while it is open.
 */
function Nicknames({
  nicknames,
  readOnly,
  open,
  onOpenChange,
  onChange,
}: {
  nicknames: string[]
  readOnly: boolean
  onChange: (nicknames: string[]) => void
} & ClauseState) {
  const [draft, setDraft] = useState('')

  if (readOnly) {
    if (nicknames.length === 0) return null
    return (
      <div className="ft-entry-aka">
        also known as{' '}
        {nicknames.map((nickname, index) => (
          <Fragment key={index}>
            <span className="ft-entry-nickname">“{nickname}”</span>
            {separatorAfter(index, nicknames.length)}
          </Fragment>
        ))}
      </div>
    )
  }

  const close = () => {
    setDraft('')
    onOpenChange(false)
  }

  const commitDraft = () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    onChange([...nicknames, trimmed])
    setDraft('')
    // The first one opens the list rather than closing the blank behind it: a
    // second nickname is usually typed straight after the first.
    if (!open) onOpenChange(true)
  }

  return (
    <div className={`ft-entry-aka${open ? ' ft-entry-clause--open' : ''}`}>
      {nicknames.length > 0 && (
        <>
          <ClauseLead
            clause="nicknames"
            open={open}
            readOnly={false}
            title="Change nicknames"
            onToggle={() => (open ? close() : onOpenChange(true))}
          >
            also known as
          </ClauseLead>{' '}
        </>
      )}
      {open
        ? nicknames.map((nickname, index) => (
            <span className="ft-nickname-chip" key={index}>
              {nickname}
              <RemoveMark
                label={`Remove the nickname ${nickname}`}
                act={() => onChange(nicknames.filter((_, i) => i !== index))}
              />
            </span>
          ))
        : nicknames.map((nickname, index) => (
            <Fragment key={index}>
              <span className="ft-entry-nickname">“{nickname}”</span>
              {separatorAfter(index, nicknames.length)}
            </Fragment>
          ))}
      {/* One blank, in one place, for both of its jobs: it must survive the
          first nickname landing, or the caret is lost between it and the next. */}
      {(open || nicknames.length === 0) && (
        <Blank
          face="script"
          value={draft}
          placeholder={nicknames.length === 0 ? 'also known as...' : 'another...'}
          label="Add a nickname"
          entry="nickname"
          onChange={setDraft}
          onEnter={commitDraft}
        />
      )}
      {open && <ClauseDone onDone={close} />}
    </div>
  )
}

/**
 * When they lived. Each date is a blank in the sentence, and the word in front
 * of it is part of what a finger can land on.
 *
 * Dates are passed through as the family wrote them — "circa 1952" is a date a
 * family keeps on purpose — so these are plain text and nothing here parses one.
 *
 * A reader is told only what is recorded: no "died" for someone with no date of
 * death, and no line at all for someone with neither.
 */
function LifeLine({
  sel,
  readOnly,
  onChange,
}: {
  sel: PersonNode
  readOnly: boolean
  onChange: (patch: PersonPatch) => void
}) {
  if (readOnly) {
    if (!sel.birth && !sel.death) return null
    return (
      <div className="ft-entry-line">
        {sel.birth && (
          <>
            Born <span className="ft-blank-text ft-blank--mono">{sel.birth}</span>
          </>
        )}
        {sel.death && (
          <>
            {sel.birth ? ', died ' : 'Died '}
            <span className="ft-blank-text ft-blank--mono">{sel.death}</span>
          </>
        )}
        .
      </div>
    )
  }

  return (
    <div className="ft-entry-line">
      <label className="ft-entry-field">
        Born{' '}
        <Blank
          face="mono"
          value={sel.birth}
          placeholder="when?"
          label="Date of birth"
          entry="birth"
          onChange={(birth) => onChange({ birth })}
        />
      </label>
      {/* Most people in a tree are alive, so this blank mostly stands empty:
          a dashed rule and an ellipsis, a space left for a date rather than a
          statement about them. */}
      <label className="ft-entry-field">
        , died{' '}
        <Blank
          face="mono"
          value={sel.death}
          placeholder="…"
          label="Date of death"
          entry="death"
          onChange={(death) => onChange({ death })}
        />
      </label>
    </div>
  )
}

interface EditPanelProps {
  sel: PersonNode
  /**
   * A reader gets the same entry as plain sentences: nothing to press but the
   * names, and nothing said about what nobody recorded. The kin clauses below
   * answer this for themselves — the permission to change a person's own
   * details is not the one that links them to others.
   */
  readOnly: boolean
  /** Everything the parents clause needs; it owns that whole concern. */
  parents: ParentsEditorProps
  /** Likewise the siblings clause. */
  siblings: SiblingsEditorProps
  /** Likewise the partners clause. */
  partners: PartnerEditorProps
  /** Likewise for children, which is the only place in the entry one is added. */
  descendants: DescendantsEditorProps
  onChange: (patch: PersonPatch) => void
  /** Asks, and only asks: the editor answers with the dialog that wants their name. */
  onRemove: () => void
  onClose: () => void
}

/**
 * A person, written up the way a family notebook would: who they are, when
 * they lived, whose child, sibling, partner and parent they are — a few
 * sentences rather than a form, changed where they stand.
 *
 * Three marks are all there is to learn (see Clause.tsx): a solid rule is
 * something to change, a dotted one goes to that person, a dashed one is
 * something nobody has recorded yet. Typed values are blanks in the sentence.
 * A list of relatives opens in place when the words in front of it are pressed,
 * and only one is open at a time, so the entry never grows by more than the
 * one thing being changed.
 *
 * Whatever is not recorded does not get a line of its own: the clauses with
 * nobody in them are gathered into one line of hints at the end.
 */
export function EditPanel({
  sel,
  readOnly,
  parents,
  siblings,
  partners,
  descendants,
  onChange,
  onRemove,
  onClose,
}: EditPanelProps) {
  const [open, setOpen] = useState<ClauseId | null>(null)

  // Put away at render rather than in an effect, the way the editor answers a
  // new selection: a clause opened on one person is not open on the next.
  const [openFor, setOpenFor] = useState(sel.id)
  if (openFor !== sel.id) {
    setOpenFor(sel.id)
    setOpen(null)
  }

  // Opening or closing a clause usually removes whatever was pressed to do it —
  // a hint becomes a clause, "done" goes with the clause it closed — and focus
  // on something removed falls back to the page, where a keyboard has lost its
  // place and Backspace, on a wide screen, removes the selected person. So it
  // is handed to the words that now stand for the clause.
  const panel = useRef<HTMLDivElement | null>(null)
  const was = useRef({ open, person: sel.id })
  useEffect(() => {
    // The clause that just opened, or the one that just closed.
    const clause = open ?? was.current.open
    const samePerson = was.current.person === sel.id
    was.current = { open, person: sel.id }
    // A clause put away by opening somebody else was not closed by anyone:
    // the focus is wherever they pressed to do that, and stays there.
    if (!clause || !samePerson) return
    const root = panel.current
    // Still inside the entry means nothing was lost: the words that were
    // pressed are still there, or the caret is in the blank it was typing in.
    if (!root || root.contains(document.activeElement)) return
    const target =
      root.querySelector<HTMLElement>(`[data-clause="${clause}"]`) ??
      root.querySelector<HTMLElement>('.ft-entry-clause--open :is(select, input)')
    target?.focus()
  }, [open, sel.id])

  // On a phone the entry stops short of half the screen and scrolls, so a
  // clause opened near its foot would put its picker and Add below the edge,
  // and the press would look like it did nothing. Brought up only as far as it
  // takes; a clause already in view does not move.
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector('.ft-entry-clause--open')?.scrollIntoView({ block: 'nearest' })
  }, [open])

  const toggle = (clause: ClauseId) => (next: boolean) => setOpen(next ? clause : null)
  const state = (clause: ClauseId): ClauseState => ({ open: open === clause, onOpenChange: toggle(clause) })

  // A hint stands in for a clause with nobody in it. Two of them act at once,
  // because there is nothing to ask: a child of someone with no partners has
  // one possible couple, and a sibling is a new person under the same parents.
  const hints: { clause: ClauseId; text: string; act: () => void }[] = []
  if (!parents.readOnly && parents.rows.length === 0 && open !== 'parents') {
    hints.push({ clause: 'parents', text: 'add parents', act: () => toggle('parents')(true) })
  }
  if (!siblings.readOnly && siblings.rows.length === 0 && open !== 'siblings') {
    hints.push({
      clause: 'siblings',
      text: 'add a sibling',
      act: siblings.canAdd ? siblings.onAdd : () => toggle('siblings')(true),
    })
  }
  if (!partners.readOnly && partners.rows.length === 0 && open !== 'partners') {
    hints.push({ clause: 'partners', text: 'add a partner', act: () => toggle('partners')(true) })
  }
  if (!descendants.readOnly && descendants.rows.length === 0 && open !== 'children') {
    hints.push({
      clause: 'children',
      text: 'add a child',
      act:
        descendants.coParents.length === 0 ? () => descendants.onAddChild(null) : () => toggle('children')(true),
    })
  }

  // Said to a reader and nobody else: someone who may fill the entry in is
  // looking at the blanks and the hints, which say the same thing better.
  const kin = parents.rows.length + siblings.rows.length + partners.rows.length + descendants.rows.length
  const bare = readOnly && hints.length === 0 && kin === 0 && !sel.birth && !sel.death && !sel.notes

  return (
    <div className="ft-edit-panel" ref={panel}>
      <div className="ft-edit-header">
        <div className="ft-edit-photo">
          {sel.photoUrl ? <img src={sel.photoUrl} alt={sel.name} /> : initialOf(sel.name)}
        </div>
        <div className="ft-entry-title">
          <div className="ft-entry-nameline">
            {readOnly && !sel.name.trim() ? (
              <span className="ft-entry-name ft-entry-quiet" data-entry="name">
                not named yet
              </span>
            ) : (
              <Blank
                multiline
                face="script"
                className="ft-entry-name"
                value={sel.name}
                placeholder="their name"
                label="Name"
                entry="name"
                readOnly={readOnly}
                // A name is one line of text however many it wraps to.
                onChange={(name) => onChange({ name: name.replace(/\n/g, ' ') })}
                onEnter={(field) => field.blur()}
              />
            )}
            {/* Asked because their children's canvas needs it: it is what names
                one side of a family Mom's and the other Dad's. Through sexOf
                for the same reason the side labels are: a value off the shared
                Y.Doc that this bundle does not know would select nothing. */}
            <SexMark sex={sexOf(sel.sex)} readOnly={readOnly} onChange={(sex) => onChange({ sex })} />
          </div>
          <Nicknames
            key={`nicknames-${sel.id}`}
            nicknames={sel.nicknames}
            readOnly={readOnly}
            onChange={(nicknames) => onChange({ nicknames })}
            {...state('nicknames')}
          />
        </div>
        {/* Up here with ✕ rather than in a row of its own at the foot: in the
            phone's sheet the header stays pinned, so it is in reach however
            far the entry has scrolled. Beside ✕ is safe because a press only
            asks — nobody comes off the tree until their name is typed back. */}
        {!readOnly && (
          <div className="ft-edit-trash" title="Remove person" aria-label="Remove person" {...pressable(onRemove)}>
            <TrashIcon />
          </div>
        )}
        <div className="ft-edit-close" aria-label="Close" {...pressable(onClose)}>
          ✕
        </div>
      </div>

      <div className="ft-entry-body">
        <LifeLine sel={sel} readOnly={readOnly} onChange={onChange} />

        {/* Keyed on the person: a half-chosen relative must not carry what was
            picked for the last person onto this one. */}
        <ParentsEditor key={`parents-${sel.id}`} {...parents} {...state('parents')} />
        <SiblingsEditor key={`siblings-${sel.id}`} {...siblings} {...state('siblings')} />
        <PartnerEditor key={`partners-${sel.id}`} {...partners} {...state('partners')} />
        <DescendantsEditor key={`descendants-${sel.id}`} {...descendants} {...state('children')} />

        {hints.length > 0 && (
          <div className="ft-entry-line ft-entry-hints">
            {hints.map((hint, index) => (
              <Fragment key={hint.clause}>
                {index > 0 && <span aria-hidden="true"> · </span>}
                <span className="ft-entry-hint" data-clause={hint.clause} {...pressable(hint.act)}>
                  {hint.text}
                </span>
              </Fragment>
            ))}
          </div>
        )}

        {bare && <div className="ft-entry-line ft-entry-quiet">nothing else is recorded yet</div>}
      </div>

      <Blank
        multiline
        face="mono"
        className="ft-entry-notes"
        value={sel.notes}
        placeholder="add a note..."
        label="Notes"
        entry="notes"
        readOnly={readOnly}
        onChange={(notes) => onChange({ notes })}
      />
    </div>
  )
}
