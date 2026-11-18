import { useEffect, useState } from 'react'
import { can, grantableBy, labelOf, type Role } from './permissions'
import { pressable } from './pressable'
import {
  clearMemberMark,
  listInvites,
  listMembers,
  removeMember,
  revokeInvite,
  updateMemberRole,
  type InviteSummary,
  type MemberSummary,
} from './treeApi'

interface AccessPanelProps {
  treeId: string
  /** This person's own role in the tree, or null until it has loaded. */
  myRole: Role | null
  myUserId: string | null
  /** The link in the share box above, so a newly made one is listed here too. */
  sharedLinkId: string | null
  onLeave: () => Promise<void>
}

const DAY_MS = 86_400_000

function expiresIn(expiresAt: string, now: number): string {
  const days = Math.ceil((new Date(expiresAt).getTime() - now) / DAY_MS)
  return days <= 1 ? 'expires within a day' : `expires in ${days} days`
}

/**
 * Who can get into this tree, and taking that back: the people in it, the
 * links still working, and leaving it. Each part shows only to someone the
 * server would let use it.
 */
export function AccessPanel({ treeId, myRole, myUserId, sharedLinkId, onLeave }: AccessPanelProps) {
  const manages = myRole !== null && can(myRole, 'manageMembers')
  const shares = myRole !== null && can(myRole, 'invite')
  const mayLeave = myRole !== null && can(myRole, 'leaveTree')

  const [members, setMembers] = useState<MemberSummary[] | null>(null)
  const [links, setLinks] = useState<InviteSummary[] | null>(null)
  /** When the lists were read, which is what "expires in" counts from. */
  const [readAt, setReadAt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Taking access away is two presses: the first asks, the second does it.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [leaveArmed, setLeaveArmed] = useState(false)
  /** Bumped after every change made here, to read the lists again. */
  const [version, setVersion] = useState(0)

  useEffect(() => {
    // A reply for a tree or a version this panel has moved past is dropped.
    let current = true
    Promise.all([manages ? listMembers(treeId) : null, shares ? listInvites(treeId) : null]).then(
      ([nextMembers, nextLinks]) => {
        if (!current) return
        setMembers(nextMembers)
        setLinks(nextLinks)
        setReadAt(Date.now())
      },
      () => {
        if (current) setError('Could not load who has access')
      },
    )
    return () => {
      current = false
    }
  }, [treeId, manages, shares, sharedLinkId, version])

  async function act(attempt: () => Promise<void>, failure: string) {
    setError(null)
    try {
      await attempt()
    } catch {
      setError(failure)
    }
    setRemovingId(null)
    setVersion((v) => v + 1)
  }

  function cycleRole(member: MemberSummary) {
    const roles = grantableBy('admin')
    const next = roles[(roles.indexOf(member.role) + 1) % roles.length]
    void act(() => updateMemberRole(treeId, member.userId, next), 'Could not change their role')
  }

  function pressRemove(member: MemberSummary) {
    if (removingId !== member.userId) {
      setRemovingId(member.userId)
      return
    }
    void act(() => removeMember(treeId, member.userId), 'Could not remove them')
  }

  async function pressLeave() {
    if (!leaveArmed) {
      setLeaveArmed(true)
      return
    }
    setError(null)
    try {
      await onLeave()
    } catch {
      setLeaveArmed(false)
      setError('Could not leave this tree')
    }
  }

  if (!manages && !shares && !mayLeave) return null

  return (
    <div className="ft-access" data-testid="access-panel">
      {manages && members && (
        <section className="ft-share-box" aria-label="People with access">
          <div className="ft-access-title">People with access</div>
          {members.map((m) => {
            const fixed = m.role === 'owner' || m.userId === myUserId
            return (
              <div key={m.userId} className="ft-access-row" data-testid={`member-${m.userId}`}>
                <div className="ft-access-who">
                  {m.name ?? 'Someone'}
                  {m.userId === myUserId ? ' (you)' : ''}
                  {m.phoneLast4 && <span className="ft-access-meta">•••• {m.phoneLast4}</span>}
                  {/* Whom they said they are, so a wrong box can be spotted and cleared. */}
                  {m.person && (
                    <span className="ft-access-meta ft-access-mark" data-testid={`mark-${m.userId}`}>
                      is {m.person.name.trim() || 'someone not named yet'} ·{' '}
                      <span
                        className="ft-access-clear"
                        aria-label={`clear the person ${m.name ?? 'they'} marked as themselves`}
                        {...pressable(() => void act(() => clearMemberMark(treeId, m.userId), 'Could not clear their mark'))}
                      >
                        clear
                      </span>
                    </span>
                  )}
                </div>
                {fixed ? (
                  <span className="ft-access-fixed">{labelOf(m.role)}</span>
                ) : (
                  <>
                    <div className="ft-share-pill" aria-label={`Change role, now ${labelOf(m.role)}`} {...pressable(() => cycleRole(m))}>
                      {labelOf(m.role)} ▾
                    </div>
                    <div className="ft-access-remove" {...pressable(() => pressRemove(m))}>
                      {removingId === m.userId ? 'remove them?' : 'remove'}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </section>
      )}

      {shares && links && (
        <section className="ft-share-box" aria-label="Links that still work">
          <div className="ft-access-title">Links that still work</div>
          {links.length === 0 && <div className="ft-access-meta">none: every link has expired, been used up or been revoked</div>}
          {links.map((l) => (
            <div key={l.id} className="ft-access-row" data-testid={`link-${l.id}`}>
              <div className="ft-access-who">
                {labelOf(l.role)}
                {l.id === sharedLinkId ? ' (the link above)' : ''}
                <span className="ft-access-meta">
                  {expiresIn(l.expiresAt, readAt)} · {l.useCount} of {l.maxUses} joins used
                  {l.createdBy?.name ? ` · made by ${l.createdBy.name}` : ''}
                </span>
              </div>
              <div
                className="ft-access-remove"
                {...pressable(() => void act(() => revokeInvite(treeId, l.id), 'Could not revoke that link'))}
              >
                revoke
              </div>
            </div>
          ))}
        </section>
      )}

      {mayLeave && (
        <div className="ft-access-leave" data-testid="leave-tree" {...pressable(() => void pressLeave())}>
          {leaveArmed ? 'Leave this tree? Press again to leave.' : 'Leave this tree'}
        </div>
      )}

      {error && (
        <p className="ft-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Where Share would be, for someone who may not share: a viewer's only way out
 * of a tree, since the share screen and its panel are not theirs to open.
 */
export function LeaveTreeButton({ onLeave }: { onLeave: () => Promise<void> }) {
  const [armed, setArmed] = useState(false)
  const press = () => {
    if (!armed) {
      setArmed(true)
      return
    }
    onLeave().catch(() => setArmed(false))
  }
  return (
    <div className="ft-share-btn" data-testid="leave-tree" {...pressable(press)}>
      {armed ? 'Leave? Tap again' : 'Leave tree'}
    </div>
  )
}
