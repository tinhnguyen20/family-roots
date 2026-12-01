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
}

const DAY_MS = 86_400_000

function expiresIn(expiresAt: string, now: number): string {
  const days = Math.ceil((new Date(expiresAt).getTime() - now) / DAY_MS)
  return days <= 1 ? 'expires within a day' : `expires in ${days} days`
}

/**
 * Who can get into this tree, and taking that back: the people in it and the
 * links still working. Each part shows only to someone the server would let use
 * it. Leaving a tree is not here: it is done from the list of trees.
 */
export function AccessPanel({ treeId, myRole, myUserId, sharedLinkId }: AccessPanelProps) {
  const manages = myRole !== null && can(myRole, 'manageMembers')
  const shares = myRole !== null && can(myRole, 'invite')

  const [members, setMembers] = useState<MemberSummary[] | null>(null)
  const [links, setLinks] = useState<InviteSummary[] | null>(null)
  /** When the lists were read, which is what "expires in" counts from. */
  const [readAt, setReadAt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Taking access away is two presses: the first asks, the second does it.
  const [removingId, setRemovingId] = useState<string | null>(null)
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

  if (!manages && !shares) return null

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
                  {l.quiz ? 'quiz · ' : ''}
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

      {error && (
        <p className="ft-error" role="alert" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
    </div>
  )
}
