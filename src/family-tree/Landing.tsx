import { pressable } from './pressable'

interface LandingProps {
  onCreate: () => void
  onLogin: () => void
  /** The last session ran out its 72 hours, rather than being signed out of. */
  sessionEnded?: boolean
}

export function Landing({ onCreate, onLogin, sessionEnded = false }: LandingProps) {
  return (
    <div className="ft-screen">
      <main className="ft-card" style={{ maxWidth: 420 }}>
        <div className="ft-brand">
          <div className="ft-mark" aria-hidden="true" />
          <h1 className="ft-brand-name">rooted branches</h1>
        </div>
        <p className="ft-sub" style={{ margin: '8px 0 30px' }}>
          build it together, in real time
        </p>
        {sessionEnded && (
          <p className="ft-note" role="status" data-testid="session-ended" style={{ marginBottom: 20 }}>
            Your session ended 72 hours after you signed in. Sign in to carry on.
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="ft-choice ft-choice--primary" {...pressable(onCreate)}>
            <div className="ft-choice-title">
              <span aria-hidden="true">＋ &nbsp;</span>Create a new tree
            </div>
            <div className="ft-choice-sub">start fresh · invite family after</div>
          </div>
          <div className="ft-choice ft-choice--secondary" {...pressable(onLogin)}>
            <div className="ft-choice-title">
              <span aria-hidden="true">↪ &nbsp;</span>Sign in to a tree
            </div>
            <div className="ft-choice-sub">back to the trees you're part of</div>
          </div>
        </div>
      </main>
    </div>
  )
}
