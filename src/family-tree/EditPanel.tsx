import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { ClauseDone, ClauseLead, RemoveMark, type ClauseId, type ClauseState } from './Clause'
import { DescendantsEditor, type DescendantsEditorProps } from './DescendantsEditor'
import { Blank, PickBlank } from './InlineField'
import { ParentsEditor, type ParentsEditorProps } from './ParentsEditor'
import { PartnerEditor, type PartnerEditorProps } from './PartnerEditor'
import {
  MONTH_NAMES,
  blankDigits,
  dateInWords,
  daysInMonth,
  editDate,
  localDay,
  readDate,
  typedChange,
  type DateChange,
  type DateParts,
} from './personDates'
import { separatorAfter } from './personEntry'
import { PhotoControl } from './PhotoControl'
import { pressable } from './pressable'
import type { SelfMarkOffer } from './selfMark'
import { SelfMarkLine } from './SelfMarkLine'
import { SEXES, SEX_LIST, sexOf } from './sex'
import { SiblingsEditor, type SiblingsEditorProps } from './SiblingsEditor'
import { TrashIcon } from './TrashIcon'
import type { PersonNode } from './types'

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

type Which = 'birth' | 'death'
type Part = DateChange['field']

const OF: Record<Which, string> = { birth: 'of birth', death: 'of death' }

const MONTH_OPTIONS = MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))

const NOTHING: DateParts = { year: null, month: null, day: null }

/** A picked value back as a part: the empty choice is the part cleared. */
const partOf = (value: string) => (value === '' ? null : Number(value))

/**
 * When they lived: "Born March 14, 1952, died June 3, 2011."
 *
 * A reader is told only what is recorded, in words: no "died" for someone with
 * no date of death, and no line at all for someone with neither. A date written
 * before dates had fields is said as it was written.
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
  if (!readOnly) return <LifeFields sel={sel} onChange={onChange} />

  const born = dateInWords(sel.birth)
  const died = dateInWords(sel.death)
  if (!born && !died) return null
  return (
    <div className="ft-entry-line">
      {born && (
        <>
          Born <span className="ft-blank-text ft-blank--mono">{born}</span>
        </>
      )}
      {died && (
        <>
          {born ? ', died ' : 'Died '}
          <span className="ft-blank-text ft-blank--mono">{died}</span>
        </>
      )}
      .
    </div>
  )
}

/** What the line under the dates says, and which blank it is about. */
interface Said {
  which: Which
  part: Part
  words: string
  /** A refusal marks its blank invalid. A note that the day was cleared does not. */
  refused: boolean
}

/**
 * The dates as an editor sees them: "Born [month] [day], [year], died [month]
 * [day], [year]", each date three blanks standing in the sentence.
 *
 * The month and the day are picked from lists, so a month can never be taken
 * for a day, and the day list offers only the days its month has. The year is
 * typed, since nobody wants to scroll through a thousand of them. Each choice is
 * saved as it is made, like every other blank in the entry. Whether it may be,
 * and what it leaves behind, is personDates' to answer (`editDate`). This lays
 * the blanks out and says what it answered on the line under them, which is
 * announced politely.
 *
 * Nothing here writes a date except in answer to a choice somebody made, and
 * then only when the choice changes what is stored. Opening a person writes
 * nothing, and neither does a choice that leaves a date as it was: clearing a
 * field that was already empty would otherwise erase a date written before the
 * fields existed. Such a date's fields stand empty, with its text beside them,
 * and the text goes only when something is entered over it.
 *
 * The date of death is optional and looks it: three empty blanks with the same
 * hints as the date of birth, and nothing made of them.
 *
 * Keyed by the person where it is used, so what was said about one person's
 * dates, and a year half-typed into them, are not carried onto the next.
 */
function LifeFields({ sel, onChange }: { sel: PersonNode; onChange: (patch: PersonPatch) => void }) {
  const [said, setSaid] = useState<Said | null>(null)
  const ids = useId()

  const choose = (which: Which, change: DateChange) => {
    // Today is read when the choice is made: the entry may have stood open
    // since yesterday.
    const outcome = editDate(sel, which, change, localDay(new Date()))
    if (outcome.kind === 'refused') {
      setSaid({ which, part: change.field, words: outcome.words, refused: true })
      return
    }
    setSaid(outcome.note === null ? null : { which, part: 'day', words: outcome.note, refused: false })
    if (outcome.stored === sel[which]) return
    onChange(which === 'birth' ? { birth: outcome.stored } : { death: outcome.stored })
  }

  // A year stands refused only while its draft does: typed over, or put back
  // on leaving, there is nothing refused any more.
  const forgetYear = (which: Which) =>
    setSaid((s) => (s?.refused && s.which === which && s.part === 'year' ? null : s))

  const refused = (which: Which, part: Part) => said?.refused === true && said.which === which && said.part === part

  const date = (which: Which) => {
    const read = readDate(sel[which])
    const { year, month, day } = read.kind === 'parts' ? read.parts : NOTHING
    const legacyId = read.kind === 'legacy' ? `${ids}-${which}-legacy` : undefined
    const days =
      month === null
        ? []
        : Array.from({ length: daysInMonth(month, year) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))
    return (
      <>
        <span className="ft-entry-date">
          {which === 'birth' ? 'Born ' : 'died '}
          <PickBlank
            value={month === null ? '' : String(month)}
            options={MONTH_OPTIONS}
            placeholder="month"
            label={`Month ${OF[which]}`}
            entry={`${which}-month`}
            invalid={refused(which, 'month')}
            describedBy={legacyId}
            onPick={(value) => choose(which, { field: 'month', value: partOf(value) })}
          />{' '}
          <PickBlank
            value={day === null ? '' : String(day)}
            options={days}
            placeholder="day"
            label={`Day ${OF[which]}`}
            entry={`${which}-day`}
            disabled={month === null}
            invalid={refused(which, 'day')}
            describedBy={legacyId}
            onPick={(value) => choose(which, { field: 'day', value: partOf(value) })}
          />
          ,{' '}
          <YearBlank
            year={year}
            label={`Year ${OF[which]}`}
            entry={`${which}-year`}
            invalid={refused(which, 'year')}
            describedBy={legacyId}
            onYear={(value) => choose(which, { field: 'year', value })}
            onDraft={() => forgetYear(which)}
          />
        </span>
        {read.kind === 'legacy' && (
          <span className="ft-entry-legacy" id={legacyId}>
            {' '}
            (written <span className="ft-blank-text ft-blank--mono">{read.text}</span> before dates had fields)
          </span>
        )}
      </>
    )
  }

  return (
    <div className="ft-entry-line">
      {/* The comma between them is outside either date, so the line can
          break after it and nowhere inside a date. */}
      {date('birth')}, {date('death')}
      <div className={`ft-entry-said${said?.refused ? ' ft-entry-said--refused' : ''}`} role="status">
        {said?.words}
      </div>
    </div>
  )
}

/**
 * A year, typed: digits only, four at most, and the number pad on a phone.
 *
 * It keeps its own draft, the way the nickname blank does, because a year is
 * not one until it is whole: "19" half-typed is not a year anybody was born in.
 * The draft is handed on once it is four digits, or empty, which clears the
 * year. Leaving the blank with anything else in it, half-typed or refused, puts
 * the saved year back, so the entry never shows a year that is not recorded.
 */
function YearBlank({
  year,
  label,
  entry,
  invalid,
  describedBy,
  onYear,
  onDraft,
}: {
  year: number | null
  label: string
  entry: string
  invalid: boolean
  describedBy: string | undefined
  /** A whole four-digit year, or null for an emptied blank. */
  onYear: (year: number | null) => void
  /** The draft has become something that is not a year yet, or was put back. */
  onDraft: () => void
}) {
  const saved = year === null ? '' : String(year)
  const [draft, setDraft] = useState(saved)

  // A year saved, from here or by somebody else, is what the blank shows from
  // then on. Answered at render, the way the panel answers a new person.
  const [showing, setShowing] = useState(saved)
  if (showing !== saved) {
    setShowing(saved)
    setDraft(saved)
  }

  const type = (typed: string) => {
    const next = blankDigits('year', typed)
    setDraft(next)
    const change = typedChange('year', next)
    if (change) onYear(change.value)
    else onDraft()
  }

  const leave = () => {
    if (draft === saved) return
    setDraft(saved)
    onDraft()
  }

  return (
    <Blank
      face="mono"
      value={draft}
      placeholder="year"
      label={label}
      entry={entry}
      inputMode="numeric"
      maxLength={4}
      invalid={invalid}
      describedBy={describedBy}
      onChange={type}
      onBlur={leave}
    />
  )
}

export interface EntryPhoto {
  mayChange: boolean
  onSet: (picture: Blob) => Promise<boolean>
  onRemove: () => void
  /** Told when the crop opens and closes. */
  onCropChange: (open: boolean) => void
}

interface EditPanelProps {
  sel: PersonNode
  /** The tree being viewed, which their photo must belong to for the entry to show it. */
  treeId: string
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
  /**
   * Their photo, and whether this member may change it — which is not the same
   * question as readOnly: a viewer may change the photo on their own person.
   */
  photo: EntryPhoto
  /** "This is me" for this person and this member (./selfMark). */
  selfMark: { offer: SelfMarkOffer; onMark: (mine: boolean) => Promise<'ok' | 'taken' | 'failed'> }
  /** Why the last photo save or mark failed, as the session words it. */
  failure: string | null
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
  treeId,
  readOnly,
  parents,
  siblings,
  partners,
  descendants,
  photo,
  selfMark,
  failure,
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
        {/* The photo field is never an image's source as it stands: the slot
            asks whether it is a photo in this tree, and shows the initial if not.
            Keyed on the person, so a refusal or a crop for one is not left
            standing for the next. */}
        <PhotoControl
          key={`photo-${sel.id}`}
          personId={sel.id}
          name={sel.name}
          photoUrl={sel.photoUrl}
          treeId={treeId}
          mayChange={photo.mayChange}
          onSetPhoto={photo.onSet}
          onRemovePhoto={photo.onRemove}
          failure={failure}
          onCropChange={photo.onCropChange}
        />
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
          <SelfMarkLine key={`self-${sel.id}`} offer={selfMark.offer} onMark={selfMark.onMark} failure={failure} />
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
        <LifeLine key={`dates-${sel.id}`} sel={sel} readOnly={readOnly} onChange={onChange} />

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
