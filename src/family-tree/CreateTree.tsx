import { labelOf, type Role } from './permissions'

interface CreateTreeProps {
  treeName: string
  /** The role the invite link grants, not the role the person holds. */
  inviteRole: Role
  shareLink: string
  linkCopied: boolean
  onBack: () => void
  onTreeNameChange: (name: string) => void
  onCycleRole: () => void
  onCopyLink: () => void
  onOpenEditor: () => void
}

export function CreateTree({
  treeName,
  inviteRole,
  shareLink,
  linkCopied,
  onBack,
  onTreeNameChange,
  onCycleRole,
  onCopyLink,
  onOpenEditor,
}: CreateTreeProps) {
  return (
    <div className="ft-screen">
      <div className="ft-card" style={{ maxWidth: 460 }}>
        <div className="ft-back" onClick={onBack}>
          ← back
        </div>
        <h3 style={{ margin: '0 0 4px', fontFamily: 'var(--ft-script)', fontSize: 26, color: '#2b2b2b' }}>New family tree</h3>
        <p style={{ margin: '0 0 20px', fontFamily: 'var(--ft-mono)', fontSize: 11, color: 'var(--ft-ink-soft)' }}>
          name it, then share one link to invite everyone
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
          <div style={{ fontFamily: 'var(--ft-mono)', fontSize: 10, color: 'var(--ft-ink-soft)', marginBottom: 11 }}>
            anyone with the link joins with this role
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
            tap the role to cycle: view · comment · edit · admin
          </div>
        </div>

        <div className="ft-button" style={{ marginTop: 22 }} onClick={onOpenEditor}>
          Open the editor →
        </div>
      </div>
    </div>
  )
}
