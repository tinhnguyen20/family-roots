import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { DID_NOT_GO_THROUGH } from '../auth/emailForm'
import type { FamilyGraph } from './familyGraph'
import type { Role } from './permissions'
import { PersonPicker } from './PersonPicker'
import { localDay } from './personDates'
import { MARK_TAKEN } from './photoCheck'
import { PortraitSlot } from './PortraitSlot'
import { pressable } from './pressable'
import {
  answer,
  nameChoices,
  settle,
  startQuiz,
  toggleCousin,
  toggleDied,
  typeInBlank,
  type Answer,
  type DateRow,
  type QuizPerson,
  type QuizSetting,
  type QuizWrite,
  type Step,
} from './quiz'
import { QuizDateRow } from './QuizDateRow'
import type { Marks } from './types'

interface QuizScreenProps {
  /** The tree being viewed, which a photo must belong to for a slot to show it. */
  treeId: string
  graph: FamilyGraph
  /** The member's own mark and the people other accounts have marked. */
  marks: Marks
  /** The member's role in this tree. */
  role: Role
  /** The phone's shell: a sheet over the whole screen rather than a card over the tree. */
  phone: boolean
  /** The session's "This is me": a person, or null to take the mark back. */
  markSelf: (personId: string | null) => Promise<'ok' | 'taken' | 'failed'>
  /** Why the last thing the session tried did not go through (state.error). */
  failure: string | null
  /** One person's changed dates, sent the way an entry's date edit is. */
  onWrite: (personId: string, patch: QuizWrite['patch']) => void
  /** The quiz is over: frame this person (or nobody), and open their entry or not. */
  onEnd: (personId: string | null, openEntry: boolean) => void
}

/**
 * The quiz a quiz link asks (docs/specs/quiz-link.md, "The quiz screen"): a
 * card over the tree on a wide screen, a sheet over the whole screen on a
 * phone, one step at a time. It holds the quiz and the name being chosen on
 * page 1, and nothing else; what each step asks, offers and writes, and how
 * the quiz ends, is ./quiz's.
 *
 * A real modal, like the app's dialogs: the tree behind is inert, Tab stays
 * inside, and Escape does nothing, because a quiz left is not asked again.
 * "Skip to the tree" is the way out, on every step.
 */
export function QuizScreen({ treeId, graph, marks, role, phone, markSelf, failure, onWrite, onEnd }: QuizScreenProps) {
  // Read once, for drawing; anything that checks a date against today reads
  // it again when it is asked (see `now`).
  const [today] = useState(() => localDay(new Date()))
  const setting: QuizSetting = { graph, marks, role, today }
  const now = (): QuizSetting => ({ graph, marks, role, today: localDay(new Date()) })

  const [asked, setAsked] = useState(() => startQuiz(setting))
  // The quiz against this render's tree: nobody gone is shown or written to.
  const quiz = settle(asked, setting)
  if (quiz !== asked) setAsked(quiz)
  const { step } = quiz

  // Page 1's draft: who has been picked, before "That's me" is pressed.
  const [picked, setPicked] = useState<string | null>(null)
  const [marking, setMarking] = useState(false)
  const [refused, setRefused] = useState<'taken' | 'failed' | null>(null)

  const give = (given: Answer) => {
    const move = answer(quiz, now(), given)
    for (const write of move.writes) onWrite(write.personId, write.patch)
    setAsked(move.quiz)
    setRefused(null)
  }

  /** "That's me": marked through the session first, then answered with how that went. */
  const thatsMe = async () => {
    if (picked === null || marking) return
    const personId = picked
    setMarking(true)
    setRefused(null)
    const result = await markSelf(personId)
    setMarking(false)
    if (result === 'failed') {
      setRefused('failed')
      return
    }
    // From the quiz as it stands when the mark comes back, not as it stood
    // when it was pressed.
    const given: Answer = result === 'ok' ? { kind: 'me', personId } : { kind: 'taken', personId }
    setAsked((current) => answer(current, now(), given).quiz)
    setPicked(null)
    setRefused(result === 'ok' ? null : 'taken')
  }

  // The end: the mark taken back if the member disowned it and chose nobody,
  // then the tree, framed as the quiz says. Once.
  const ending = step.kind === 'end' ? step : null
  const ended = useRef(false)
  const finish = useEffectEvent(async (end: Extract<Step, { kind: 'end' }>) => {
    if (end.unmark) await markSelf(null)
    onEnd(end.personId, end.openEntry)
  })
  useEffect(() => {
    if (!ending || ended.current) return
    ended.current = true
    void finish(ending)
  }, [ending])

  /** What a step shows under its question, and the buttons that answer it. */
  const contentOf = (step: Asking): { body: ReactNode; actions: ReactNode } => {
    const typeIn =
      (personId: string) => (which: 'birth' | 'death', field: 'year' | 'month' | 'day', typed: string, left: boolean) =>
        setAsked(typeInBlank(quiz, now(), { personId, which, field, typed, left }))
    const rows = (list: DateRow[]) =>
      list.map((row) => (
        <QuizDateRow
          key={row.person.id}
          row={row}
          treeId={treeId}
          onType={typeIn(row.person.id)}
          onToggleDied={() => setAsked(toggleDied(quiz, now(), row.person.id))}
        />
      ))
    const confirm = <Primary onPress={() => give({ kind: 'yes' })}>Yes, that's right</Primary>

    switch (step.kind) {
      case 'name': {
        const { yours } = step
        if (yours) {
          return {
            body: <Person person={yours} treeId={treeId} line={nameChoices(quiz, setting).describe(yours.id)} />,
            actions: (
              <>
                <Primary onPress={() => give({ kind: 'me', personId: yours.id })}>That's right</Primary>
                <Secondary onPress={() => give({ kind: 'notMe' })}>Not me</Secondary>
              </>
            ),
          }
        }
        const said = refused === 'taken' ? MARK_TAKEN : refused === 'failed' ? (failure ?? DID_NOT_GO_THROUGH) : null
        return {
          body: (
            <>
              <PersonPicker
                choices={{ treeId, ...nameChoices(quiz, setting) }}
                value={picked}
                onChange={(personId) => {
                  setPicked(personId)
                  setRefused(null)
                }}
                onSubmit={() => void thatsMe()}
                label="Your name"
                placeholder="type your name"
                newPerson={false}
              />
              {/* An alert, so it is said as it appears. */}
              <div className="ft-quiz-said ft-quiz-said--refused" role="alert">
                {said}
              </div>
            </>
          ),
          actions: (
            <>
              <Primary locked={picked === null || marking} onPress={() => void thatsMe()}>
                That's me
              </Primary>
              <Secondary onPress={() => give({ kind: 'notInTree' })}>I'm not in the tree yet</Secondary>
            </>
          ),
        }
      }
      case 'parents':
        return {
          body: (
            <div className="ft-quiz-people">
              {step.parents.map((parent) => (
                <Person key={parent.id} person={parent} treeId={treeId} />
              ))}
            </div>
          ),
          actions: (
            <>
              <Primary onPress={() => give({ kind: 'yes' })}>Yes</Primary>
              <Secondary onPress={() => give({ kind: 'notQuite' })}>Not quite</Secondary>
            </>
          ),
        }
      case 'grandparents':
        return {
          body: step.groups.map((group) => (
            <section key={group.heading} className="ft-quiz-group">
              <h3 className="ft-quiz-group-heading">{group.heading}</h3>
              {rows(group.rows)}
            </section>
          )),
          actions: confirm,
        }
      case 'children':
        return { body: <div className="ft-quiz-group">{rows(step.rows)}</div>, actions: confirm }
      case 'cousins': {
        const chosen = new Set(step.chosen)
        return {
          body: step.groups.map((group) => (
            <section key={group.heading} className="ft-quiz-group">
              <h3 className="ft-quiz-group-heading">{group.heading}</h3>
              {group.cousins.map((cousin) => (
                <div
                  key={cousin.id}
                  className="ft-quiz-cousin"
                  aria-pressed={chosen.has(cousin.id)}
                  {...pressable(() => setAsked(toggleCousin(quiz, now(), cousin.id)))}
                >
                  <span className="ft-quiz-box" aria-hidden="true">
                    {chosen.has(cousin.id) ? '✓' : ''}
                  </span>
                  <PortraitSlot className="ft-quiz-portrait" photoUrl={cousin.photoUrl} treeId={treeId} name={cousin.name} />
                  <span className="ft-quiz-name">{cousin.name.trim() || 'someone unnamed'}</span>
                </div>
              ))}
            </section>
          )),
          actions: (
            <>
              <Primary locked={step.chosen.length === 0} onPress={() => give({ kind: 'yes' })}>
                Next
              </Primary>
              <Secondary onPress={() => give({ kind: 'noneOfThem' })}>None of them</Secondary>
            </>
          ),
        }
      }
      case 'cousin':
        return {
          body: (
            <>
              <p className="ft-quiz-place">
                {step.place} of {step.of}
              </p>
              <div className="ft-quiz-group">{rows([step.row])}</div>
            </>
          ),
          actions: confirm,
        }
    }
  }

  if (step.kind === 'end') return null
  return (
    <QuizSheet step={step} phone={phone} onAnswer={give}>
      {contentOf(step)}
    </QuizSheet>
  )
}

/** Every step but the end: what the sheet is drawn for. */
type Asking = Exclude<Step, { kind: 'end' }>

/**
 * The frame every step stands in: "2 of 3" and the way out at the top, the
 * question, what it asks about, its answers, then Back and Skip.
 */
function QuizSheet({
  step,
  phone,
  onAnswer,
  children,
}: {
  step: Asking
  phone: boolean
  onAnswer: (given: Answer) => void
  children: { body: ReactNode; actions: ReactNode }
}) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const question = useRef<HTMLHeadingElement | null>(null)
  const questionId = useId()

  useLayoutEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])

  // Each new step is read from its question, and the keyboard starts there.
  // Keyed on what is asked, so typing in a blank never takes the caret away.
  const asking = `${step.kind}:${step.question}:${step.kind === 'cousin' ? step.place : ''}`
  useLayoutEffect(() => {
    question.current?.focus()
    question.current?.closest('.ft-quiz-sheet')?.scrollTo({ top: 0 })
    dialog.current?.querySelector('.ft-quiz-body')?.scrollTo({ top: 0 })
  }, [asking])

  return (
    <dialog
      ref={dialog}
      className={phone ? 'ft-quiz ft-quiz--phone' : 'ft-quiz'}
      aria-labelledby={questionId}
      data-testid="quiz"
      onCancel={(e) => e.preventDefault()}
    >
      <div className="ft-quiz-sheet">
        <div className="ft-quiz-top">
          <span className="ft-quiz-count">
            {step.page} of {step.pages}
          </span>
          <span className="ft-quiz-link ft-quiz-leave" {...pressable(() => onAnswer({ kind: 'skipToTree' }))}>
            Skip to the tree
          </span>
        </div>
        <h2 className="ft-quiz-question" id={questionId} ref={question} tabIndex={-1}>
          {step.question}
        </h2>
        <div className="ft-quiz-body">{children.body}</div>
        <div className="ft-quiz-actions">{children.actions}</div>
        <div className="ft-quiz-foot">
          {step.kind !== 'name' && (
            <span className="ft-quiz-link" {...pressable(() => onAnswer({ kind: 'back' }))}>
              ‹ Back
            </span>
          )}
          <span className="ft-quiz-link ft-quiz-skip" {...pressable(() => onAnswer({ kind: 'skip' }))}>
            Skip
          </span>
        </div>
      </div>
    </dialog>
  )
}

/** Someone shown as they are on the canvas: their portrait slot, and their name as the tree writes it. */
function Person({ person, treeId, line }: { person: QuizPerson; treeId: string; line?: string }) {
  const name = person.name.trim()
  return (
    <div className="ft-quiz-person">
      <PortraitSlot className="ft-quiz-portrait" photoUrl={person.photoUrl} treeId={treeId} name={person.name} />
      <span className="ft-quiz-person-lines">
        <span className={name ? 'ft-quiz-name' : 'ft-quiz-name ft-quiz-name--unnamed'}>{name || 'someone unnamed'}</span>
        {line && <span className="ft-quiz-person-line">{line}</span>}
      </span>
    </div>
  )
}

/** The step's one gold answer. */
function Primary({ locked = false, onPress, children }: { locked?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <div
      className={locked ? 'ft-button ft-button--locked' : 'ft-button'}
      aria-disabled={locked || undefined}
      {...pressable(() => {
        if (!locked) onPress()
      })}
    >
      {children}
    </div>
  )
}

/** The other answer the step offers, in white. */
function Secondary({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <div className="ft-button ft-button--plain" {...pressable(onPress)}>
      {children}
    </div>
  )
}
