import { useLayoutEffect, useRef, useState } from 'react'
import { labelOf, type Role } from './permissions'
import { pressKey, pressable } from './pressable'
import { QuizChoice } from './QuizChoice'
import { ConfirmToInvite } from './UnconfirmedNote'

interface ShareDialogProps {
  treeName: string
  /** The invite link, or '' while it is being made. */
  link: string
  /** The role the link grants, not the role the person holds. */
  inviteRole: Role
  /** What tapping the role steps through: what this person may hand out. */
  inviteRoles: Role[]
  /** The link quizzes whoever joins by it. */
  inviteQuiz: boolean
  linkCopied: boolean
  /** The link could not be made; nothing is coming until it is asked for again. */
  inviteFailed: boolean
  /** No invite link while the account is unconfirmed: the dialog asks it to confirm instead. */
  mustConfirmEmail: boolean
  /** The device has its own share sheet worth offering (a phone). */
  canSend: boolean
  onCycleRole: () => void
  onToggleQuiz: () => void
  /** Answers whether the link reached the clipboard. */
  onCopy: () => Promise<boolean>
  onSend: () => void
  onRetry: () => void
  /** To the share screen: everyone with access, and every link still working. */
  onManageAccess: () => void
  onClose: () => void
}

/**
 * Share, from inside the tree: the invite link, the role it grants, whether it
 * quizzes whoever joins, and copy.
 * Everything else about who gets in (the people already in, the links still
 * working, taking them back) is on the share screen, one link away, so sending
 * a link never costs anyone their place on the canvas.
 *
 * Drawn like the crop, in ink: nothing is lost here. Mounted is open and
 * unmounted is closed; the editor decides.
 */
export function ShareDialog({
  treeName,
  link,
  inviteRole,
  inviteRoles,
  inviteQuiz,
  linkCopied,
  inviteFailed,
  mustConfirmEmail,
  canSend,
  onCycleRole,
  onToggleQuiz,
  onCopy,
  onSend,
  onRetry,
  onManageAccess,
  onClose,
}: ShareDialogProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const copyButton = useRef<HTMLDivElement | null>(null)
  const linkBox = useRef<HTMLDivElement | null>(null)
  // A drag that starts on the sheet and lets go over the dimmed page is not a close.
  const pressedOutside = useRef(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const name = treeName.trim()
  const ready = link !== ''
  const role = labelOf(inviteRole)

  // showModal: the page behind is inert, Tab stays inside, Escape closes it.
  // close() on the way out is what hands the focus back to Share. Copy has the
  // focus as it opens, so Enter sends the link to the clipboard at once.
  useLayoutEffect(() => {
    const el = dialog.current
    el?.showModal()
    copyButton.current?.focus()
    return () => el?.close()
  }, [])

  /** The whole link, selected, for a clipboard that said no. */
  const selectLink = () => {
    const box = linkBox.current
    const selection = window.getSelection()
    if (box && selection) selection.selectAllChildren(box)
  }

  const copy = async () => {
    if (!ready) return
    setCopyFailed(false)
    const copied = await onCopy()
    if (!copied) {
      setCopyFailed(true)
      selectLink()
    }
  }

  const cycleRole = () => {
    setCopyFailed(false)
    onCycleRole()
  }

  const toggleQuiz = () => {
    setCopyFailed(false)
    onToggleQuiz()
  }

  return (
    <dialog
      ref={dialog}
      className="ft-share-dialog"
      aria-labelledby="ft-share-title"
      data-testid="share-dialog"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) onClose()
      }}
    >
      <div className="ft-share-sheet">
        <div className="ft-share-head">
          <h2 className="ft-share-title" id="ft-share-title">
            {name ? `Share “${name}”` : 'Share this tree'}
          </h2>
          {/* The entry's ✕, in the same corner: the app's one way of saying close. */}
          <div className="ft-share-close" aria-label="Close" title="Close" {...pressable(onClose)}>
            ✕
          </div>
        </div>

        {mustConfirmEmail ? (
          <ConfirmToInvite />
        ) : (
          <>
            <p className="ft-share-words">
              Anyone with this link joins as <span className="ft-share-fact">{role}</span>. It works for a week, or
              for ten people.
            </p>

            <div className="ft-share-dialog-row">
              <div
                ref={linkBox}
                className={`ft-share-dialog-link${ready ? '' : ' ft-share-dialog-link--waiting'}`}
                data-testid="share-dialog-link"
                aria-label="Invite link"
                tabIndex={ready ? 0 : -1}
                // Selected from the keyboard only: showModal hands the focus to
                // the first thing it can before copy takes it, and a link lit
                // up on opening reads as something already done to it.
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'a') {
                    e.preventDefault()
                    selectLink()
                  }
                }}
              >
                {ready ? link : inviteFailed ? 'no link yet' : 'making a link…'}
              </div>
              <div
                className="ft-share-pill"
                aria-label={`Role for whoever joins: ${role}. Press to change; the choices are ${inviteRoles
                  .map((r) => labelOf(r))
                  .join(', ')}.`}
                {...pressable(cycleRole)}
              >
                {role} ▾
              </div>
            </div>

            <QuizChoice on={inviteQuiz} inviteRole={inviteRole} onToggle={toggleQuiz} />

            <div className="ft-share-dialog-actions">
              <div
                ref={copyButton}
                className={`ft-button${ready ? '' : ' ft-button--locked'}`}
                aria-disabled={!ready}
                role="button"
                tabIndex={0}
                onClick={() => void copy()}
                onKeyDown={(e) => pressKey(e, () => void copy())}
              >
                {linkCopied ? 'copied ✓' : 'copy link'}
              </div>
              {canSend && (
                <div
                  className={`ft-button ft-button--plain${ready ? '' : ' ft-button--locked'}`}
                  aria-disabled={!ready}
                  {...pressable(() => {
                    if (ready) onSend()
                  })}
                >
                  send…
                </div>
              )}
            </div>

            {/* Kept a line high when there is nothing to say, so nothing jumps. */}
            <div className="ft-share-said" role="status">
              {inviteFailed ? (
                <span className="ft-share-said--failed">
                  Could not make a link.{' '}
                  <span className="ft-share-retry" {...pressable(onRetry)}>
                    try again
                  </span>
                </span>
              ) : copyFailed ? (
                <span className="ft-share-said--failed">Couldn’t copy. The link is selected: copy it from there.</span>
              ) : linkCopied ? (
                <span className="ft-share-said--done">✓ Copied. Paste it in a message to the family.</span>
              ) : null}
            </div>
          </>
        )}

        <div className="ft-share-foot">
          <div className="ft-link-underline" data-testid="manage-access" {...pressable(onManageAccess)}>
            Manage tree’s access
          </div>
        </div>
      </div>
    </dialog>
  )
}
