import { AccessPanel } from './AccessPanel'
import { labelOf, type Role } from './permissions'
import { QuizChoice } from './QuizChoice'
import { ConfirmToInvite } from './UnconfirmedNote'

interface CreateTreeProps {
  treeId: string
  /** The role this person holds in the tree, or null until it has loaded. */
  myRole: Role | null
  myUserId: string | null
  /** Which link the box below is showing, for the panel to point out. */
  sharedLinkId: string | null
  treeName: string
  /** A tree made a moment ago, rather than one opened to share from the dashboard or the editor. */
  isNew: boolean
  /** The role the invite link grants, not the role the person holds. */
  inviteRole: Role
  /** What tapping the role steps through: what this person may hand out. */
  inviteRoles: Role[]
  /** The link quizzes whoever joins by it. */
  inviteQuiz: boolean
  shareLink: string
  linkCopied: boolean
  /** No invite link while the account is unconfirmed: the box asks it to confirm instead. */
  mustConfirmEmail: boolean
  onBack: () => void
  onTreeNameChange: (name: string) => void
  onCycleRole: () => void
  onToggleQuiz: () => void
  onCopyLink: () => void
  onOpenEditor: () => void
}

export function CreateTree({
  treeId,
  myRole,
  myUserId,
  sharedLinkId,
  treeName,
  isNew,
  inviteRole,
  inviteRoles,
  inviteQuiz,
  shareLink,
  linkCopied,
  mustConfirmEmail,
  onBack,
  onTreeNameChange,
  onCycleRole,
  onToggleQuiz,
  onCopyLink,
  onOpenEditor,
}: CreateTreeProps) {
  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 460 }}>
        <div className="ft-back" onClick={onBack}>
          ← back
        </div>
        <h3 style={{ margin: '0 0 4px', fontFamily: 'var(--ft-script)', fontSize: 26, color: '#2b2b2b' }}>
          {isNew ? 'New family tree' : 'Share this tree'}
        </h3>
        <p style={{ margin: '0 0 20px', fontFamily: 'var(--ft-mono)', fontSize: 11, color: 'var(--ft-ink-soft)' }}>
          {isNew ? 'name it, then share one link to invite everyone' : 'one link invites people in; below, who can still get in'}
        </p>

        <label className="ft-label">TREE NAME</label>
        <input
          className="ft-input ft-input--script"
          style={{ marginTop: 6 }}
          value={treeName}
          onChange={(e) => onTreeNameChange(e.target.value)}
        />

        <div className="ft-share-box">
          <div style={{ fontFamily: 'var(--ft-script)', fontSize: 18, color: '#2b2b2b', marginBottom: 4 }}>Invite by link</div>
          {mustConfirmEmail ? (
            <ConfirmToInvite />
          ) : (
            <>
              <div style={{ fontFamily: 'var(--ft-mono)', fontSize: 10, color: 'var(--ft-ink-soft)', marginBottom: 11 }}>
                anyone with the link joins with this role, for a week or ten joins
              </div>
              <div className="ft-share-row">
                <div className="ft-share-link">{shareLink}</div>
                <div className="ft-share-pill" onClick={onCycleRole}>
                  {labelOf(inviteRole)} ▾
                </div>
                <div className="ft-share-copy" onClick={onCopyLink}>
                  copy
                </div>
              </div>
              {linkCopied && (
                <div style={{ marginTop: 9, fontFamily: 'var(--ft-script)', fontSize: 14, color: '#3f7a4f' }}>
                  ✓ link copied to clipboard
                </div>
              )}
              <div style={{ marginTop: 9, fontFamily: 'var(--ft-mono)', fontSize: 10, color: 'var(--ft-ink-soft)' }}>
                tap the role to cycle: {inviteRoles.map((r) => labelOf(r).toLowerCase()).join(' · ')}
              </div>
              <QuizChoice on={inviteQuiz} inviteRole={inviteRole} onToggle={onToggleQuiz} />
            </>
          )}
        </div>

        {treeId && (
          <AccessPanel treeId={treeId} myRole={myRole} myUserId={myUserId} sharedLinkId={sharedLinkId} />
        )}

        <div className="ft-button" style={{ marginTop: 22 }} onClick={onOpenEditor}>
          Open the editor →
        </div>
      </div>
    </div>
  )
}
