import { useLayoutEffect, useRef, useState } from 'react'
import { pressable } from './pressable'
import { UNNAMED_CONFIRMATION, confirmsRemoval, looksMistyped } from './removePerson'
import { TrashIcon } from './TrashIcon'

interface RemovePersonDialogProps {
  /** As the tree has it now: a rename by someone else lands here mid-typing. */
  name: string
  /** Parents, partners and children recorded for them — what goes with them. */
  relationships: number
  onConfirm: () => void
  onCancel: () => void
}

/**
 * The question every way of removing a person ends at: are you sure, and say
 * who. The tree's own deletion asks the same way on the dashboard, and in the
 * same red; the difference is that this one stands over the canvas, because
 * the canvas is where somebody is pressing it from.
 *
 * Mounted is open and unmounted is closed — the editor decides, so nothing here
 * keeps an open flag of its own to fall out of step with it.
 */
export function RemovePersonDialog({ name, relationships, onConfirm, onCancel }: RemovePersonDialogProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const field = useRef<HTMLInputElement | null>(null)
  const [typed, setTyped] = useState('')
  // Where the press began. A drag that starts in the box and lets go over the
  // dimmed page arrives as a click on the dialog too, and is not a cancel.
  const pressedOutside = useRef(false)

  const who = name.trim()
  const ready = confirmsRemoval(typed, name)

  // showModal rather than the open attribute: it is what makes the page behind
  // inert, keeps Tab inside, and gives Escape. Inside the press that opened it,
  // so on a phone the keyboard comes up with it. Closed on the way out rather
  // than left to the element's removal, because close() is what hands the focus
  // back to whatever opened it.
  useLayoutEffect(() => {
    const el = dialog.current
    el?.showModal()
    field.current?.focus()
    return () => el?.close()
  }, [])

  const confirm = () => {
    if (ready) onConfirm()
  }

  return (
    <dialog
      ref={dialog}
      className="ft-remove-dialog"
      aria-labelledby="ft-remove-title"
      aria-describedby="ft-remove-warning"
      onCancel={(e) => {
        // Escape. The editor closes it, by unmounting it.
        e.preventDefault()
        onCancel()
      }}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="ft-remove-sheet">
        <div className="ft-remove-title" id="ft-remove-title">
          <TrashIcon />
          <span>{who ? `Remove “${who}”?` : 'Remove this unnamed person?'}</span>
        </div>

        <p className="ft-remove-warning" id="ft-remove-warning">
          <span className="ft-remove-who">{who || 'This person'}</span> comes off the tree for everyone who
          shares it
          {relationships > 0 &&
            `, along with the ${relationships} ${relationships === 1 ? 'relationship' : 'relationships'} recorded for them. The people at the other end stay`}
          . Nothing in the editor brings them back.
        </p>

        <label className="ft-label" htmlFor="ft-remove-name">
          {who ? 'TYPE THEIR FULL NAME TO CONFIRM' : `TYPE “${UNNAMED_CONFIRMATION.toUpperCase()}” TO CONFIRM`}
        </label>
        <input
          ref={field}
          id="ft-remove-name"
          className="ft-input ft-input--script"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              confirm()
            }
          }}
        />
        {/* Said once the box holds as much as the name and still is not it, so
            a locked button reads as a spelling to check, not as a fault. */}
        <div className="ft-remove-miss" role="status">
          {looksMistyped(typed, name) && 'not quite — capitals and accents count'}
        </div>

        <div className="ft-confirm-row">
          <div
            className={`ft-button ft-button--danger${ready ? '' : ' ft-button--locked'}`}
            aria-disabled={!ready}
            {...pressable(confirm)}
          >
            Remove forever
          </div>
          <div className="ft-link-underline" {...pressable(onCancel)}>
            cancel
          </div>
        </div>
      </div>
    </dialog>
  )
}
