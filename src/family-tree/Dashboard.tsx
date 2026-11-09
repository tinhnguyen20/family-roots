import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { ApiError } from '../auth/api'
import { MAX_DISPLAY_NAME, validateDisplayName } from '../auth/displayName'
import { deleteTree, listTrees, type TreeSummary } from './treeApi'
import { can, labelOf } from './permissions'
import { pressable } from './pressable'
import { UnconfirmedNote } from './UnconfirmedNote'
import {
  IDLE,
  armedTree,
  choose,
  confirms,
  deleteFailed,
  pressButton,
  startDeleting,
  typeName,
  type DeleteFlow,
} from './deleteTreeFlow'

interface DashboardProps {
  onCreate: () => void
  onOpenTree: (treeId: string) => void
  /** Something to tell the person on arrival: an invite link that did not work. */
  notice?: string | null
}

export function Dashboard({ onCreate, onOpenTree, notice = null }: DashboardProps) {
  const auth = useAuth()
  const [trees, setTrees] = useState<TreeSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Which stage of "delete a whole tree" this person is in. The rules are in
  // ./deleteTreeFlow; what is here is the rendering of them and the one call
  // that actually deletes something.
  const [flow, setFlow] = useState<DeleteFlow>(IDLE)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // The name edit box. `draft === null` is "not editing" — an empty draft is a
  // name someone cleared, which is a different thing and has to be rejectable.
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)

  // Escape removes the focused input, and the browser fires blur on the way out;
  // without this the cancelled draft would be saved by the blur handler.
  const cancelling = useRef(false)
  // Enter commits and then unmounts the input, which can fire blur too. One
  // commit at a time, so the second caller finds the first still running.
  const committing = useRef(false)

  const currentName = auth.user?.name ?? ''

  useEffect(() => {
    listTrees()
      .then(setTrees)
      .catch(() => setError('Could not load your trees'))
  }, [])

  function startEditing() {
    cancelling.current = false
    setNameError(null)
    setDraft(currentName)
  }

  function cancelEditing() {
    cancelling.current = true
    setDraft(null)
    setNameError(null)
  }

  /**
   * Awaited rather than optimistic: the whole point of this name is that other
   * people see it, so showing a value the server may reject is worse than a
   * moment of a disabled box. `auth.user` stays the only copy.
   *
   * Takes the value from the event rather than from state, so a handler bound on
   * an earlier render cannot commit a stale draft.
   */
  async function commit(raw: string) {
    if (committing.current) return
    const result = validateDisplayName(raw)
    if (!result.ok) {
      setNameError(result.error)
      return
    }
    if (result.name === currentName) {
      setDraft(null)
      setNameError(null)
      return
    }

    committing.current = true
    setSaving(true)
    setNameError(null)
    try {
      await auth.updateDisplayName(result.name)
      setDraft(null)
    } catch (err) {
      setNameError(
        err instanceof ApiError && err.status === 400 ? err.message : 'Could not save that name',
      )
    } finally {
      committing.current = false
      setSaving(false)
    }
  }

  // ── deleting a tree ──────────────────────────────────────────────

  const armedId = armedTree(flow)
  const armed = trees?.find((t) => t.id === armedId) ?? null
  const picking = flow.stage === 'picking'
  // The list stops being a list of links once a name is being typed back: the
  // only thing left to do at that point is confirm it or back out.
  const settled = flow.stage === 'confirming' || flow.stage === 'deleting'
  const ready = armed !== null && confirms(flow, armed.name)

  /** The server refuses anyone but the tree's owner, so the picker refuses them first. */
  const deletable = (t: TreeSummary) => can(t.role, 'deleteTree')
  const anyDeletable = trees?.some(deletable) ?? false

  function openOrChoose(t: TreeSummary) {
    if (settled) return
    if (!picking) {
      onOpenTree(t.id)
      return
    }
    if (deletable(t)) setFlow(choose(flow, t.id))
  }

  function abandonDelete() {
    setFlow(IDLE)
    setDeleteError(null)
  }

  /**
   * The one call in the app that destroys a tree.
   *
   * Guarded by `confirms` here as well as by the button's state: the stage is
   * only as safe as the last thing that checked it, and a stale handler or a
   * keyboard Enter must not get through on a name that no longer matches.
   */
  async function confirmDelete() {
    if (!armed || !confirms(flow, armed.name)) return
    const going = startDeleting(flow)
    if (going.stage !== 'deleting') return

    setFlow(going)
    setDeleteError(null)
    try {
      await deleteTree(going.treeId)
      setTrees((current) => (current ?? []).filter((t) => t.id !== going.treeId))
      // Whatever stage this reply finds — the person may have stopped waiting —
      // the tree is gone, and dropping it from the list above is the whole of it.
      setFlow((current) => (current.stage === 'deleting' ? IDLE : current))
    } catch (err) {
      setDeleteError(
        err instanceof ApiError && err.status === 403
          ? "Only that tree's owner can delete it"
          : 'Could not delete that tree',
      )
      // Reported against the *current* stage rather than the one captured when
      // the request went out, so a late reply cannot re-arm a picker the person
      // has already walked away from or pointed at another tree.
      setFlow((current) => deleteFailed(current, going.treeId))
    }
  }

  return (
    <div className="ft-screen">
      <main className="ft-card ft-dash" style={{ maxWidth: 460 }}>
        <div className="ft-dash-head">
          <h1 className="ft-title">Your family trees</h1>
          <div className="ft-link-underline" {...pressable(() => void auth.logout())}>
            log out
          </div>
        </div>

        <div className="ft-dash-who">
          {draft === null ? (
            <div
              className="ft-inline-edit"
              data-testid="display-name"
              title="click to change the name your collaborators see"
              // Spelled out rather than spread from pressable(): startEditing
              // writes a ref, and a function that does may not be handed to
              // another one during render.
              role="button"
              tabIndex={0}
              onClick={startEditing}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  startEditing()
                }
              }}
            >
              {currentName}
            </div>
          ) : (
            <input
              className="ft-input ft-input--script"
              data-testid="display-name-input"
              aria-label="The name your collaborators see"
              autoFocus
              disabled={saving}
              maxLength={MAX_DISPLAY_NAME}
              value={draft}
              style={{ display: 'block', maxWidth: 260, fontSize: 19 }}
              // Selected on focus so the first keystroke replaces a generated name
              // rather than appending to it.
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commit(e.currentTarget.value)
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  cancelEditing()
                }
              }}
              onBlur={(e) => {
                if (cancelling.current) {
                  cancelling.current = false
                  return
                }
                void commit(e.currentTarget.value)
              }}
            />
          )}

          {nameError && (
            <p className="ft-error" role="alert" data-testid="display-name-error" style={{ marginTop: 4 }}>
              {nameError}
            </p>
          )}

          {auth.user?.phone && <p className="ft-sub">{auth.user.phone}</p>}
        </div>

        <UnconfirmedNote />

        {notice && (
          <p className="ft-error" role="alert" data-testid="dashboard-notice" style={{ marginBottom: 20 }}>
            {notice}
          </p>
        )}

        {error && (
          <p className="ft-error" role="alert" style={{ marginBottom: 20 }}>
            {error}
          </p>
        )}

        {!trees && !error && (
          <p className="ft-note" style={{ marginBottom: 20 }}>
            loading…
          </p>
        )}

        {trees && trees.length === 0 && (
          <p className="ft-note" style={{ marginBottom: 20 }}>
            no trees yet — start your first one
          </p>
        )}

        {picking && (
          <p className="ft-dash-hint" data-testid="delete-hint">
            {armedId ? 'press delete again to confirm' : 'pick the tree you want to delete'}
          </p>
        )}

        {trees && trees.length > 0 && (
          <div className="ft-tree-list" data-testid="tree-list">
            {trees.map((t) => {
              const isArmed = t.id === armedId
              // Dimmed either because this person may not delete it, or because
              // the flow has moved past the point where any other row matters.
              const inert = (picking && !deletable(t)) || (settled && !isArmed)
              return (
                <div
                  key={t.id}
                  data-testid={`tree-row-${t.id}`}
                  data-armed={isArmed ? 'true' : undefined}
                  className={`ft-choice ft-choice--secondary ft-tree-row${isArmed ? ' ft-choice--armed' : ''}${
                    inert ? ' ft-choice--undeletable' : ''
                  }`}
                  {...pressable(() => openOrChoose(t))}
                  // A row that will not answer is not a tab stop. Once a name is
                  // being typed back no row answers, the armed one included, so
                  // the keyboard goes straight to the box. Deliberately not
                  // aria-disabled: the row is refusing this one act, not switched
                  // off, and its second line is there to say why.
                  tabIndex={inert || settled ? -1 : 0}
                  aria-pressed={picking ? isArmed : undefined}
                >
                  <div className="ft-tree-row-name">{t.name}</div>
                  <div className="ft-tree-row-role">
                    {picking && !deletable(t) ? `${labelOf(t.role)} · only its owner can delete this` : labelOf(t.role)}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {settled && armed && (
          <div className="ft-confirm-delete" data-testid="delete-confirm">
            <div className="ft-confirm-title">Delete “{armed.name}”?</div>
            <div className="ft-confirm-body">
              this removes every person and every relationship in it, for everyone who shares it
            </div>

            <label className="ft-label" htmlFor="delete-confirm-name">
              TYPE THE TREE&rsquo;S NAME TO CONFIRM
            </label>
            <input
              id="delete-confirm-name"
              className="ft-input ft-input--script"
              data-testid="delete-confirm-input"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              disabled={flow.stage === 'deleting'}
              value={flow.stage === 'confirming' ? flow.typed : armed.name}
              onChange={(e) => setFlow(typeName(flow, e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void confirmDelete()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  abandonDelete()
                }
              }}
            />

            <div className="ft-confirm-row">
              <div
                className={`ft-button ft-button--danger${ready ? '' : ' ft-button--locked'}`}
                data-testid="delete-confirm-btn"
                aria-disabled={!ready}
                {...pressable(() => void confirmDelete())}
              >
                {flow.stage === 'deleting' ? 'Deleting…' : 'Delete forever'}
              </div>
              {/* Offered while the request is in flight too. `fetch` has no
                  timeout, so a dropped connection leaves this stage with the box
                  disabled and the rows inert — without a way out, only a reload
                  gets the screen back. Walking away here abandons the wait, not
                  the request: the delete has already gone, and the reply lands
                  on an idle flow, which every transition ignores. */}
              <div className="ft-link-underline" data-testid="delete-cancel" {...pressable(abandonDelete)}>
                {flow.stage === 'deleting' ? 'stop waiting' : 'cancel'}
              </div>
            </div>
          </div>
        )}

        {deleteError && (
          <p className="ft-error" role="alert" data-testid="delete-error" style={{ marginBottom: 14 }}>
            {deleteError}
          </p>
        )}

        <div className="ft-dash-actions">
          <div className="ft-button" {...pressable(onCreate)}>
            ＋ New family tree
          </div>

          {anyDeletable && !settled && (
            <div className="ft-dash-delete">
              {/* Outlined until there is a tree lined up: the way into deleting
                  should not outshout the way into a tree. */}
              <div
                className={`ft-button ${picking ? 'ft-button--danger' : 'ft-button--danger-quiet'}${
                  picking && !armedId ? ' ft-button--locked' : ''
                }`}
                data-testid="delete-tree-btn"
                aria-disabled={picking && !armedId}
                {...pressable(() => {
                  setDeleteError(null)
                  setFlow(pressButton(flow))
                })}
              >
                {picking ? 'Delete the selected tree' : '⌫ Delete a family tree'}
              </div>
              {picking && (
                <div className="ft-link-underline" data-testid="delete-cancel" {...pressable(abandonDelete)}>
                  cancel
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
