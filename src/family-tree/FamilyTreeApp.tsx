import { useEffect, useRef } from 'react'
import './family-tree.css'
import { useAuth } from '../auth/useAuth'
import { CreateTree } from './CreateTree'
import { Dashboard } from './Dashboard'
import { Editor } from './Editor'
import { Landing } from './Landing'
import { Login } from './Login'
import { useFamilyTree } from './useFamilyTree'

function readJoinToken(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('join')
}

function clearJoinTokenFromUrl() {
  const url = new URL(window.location.href)
  url.searchParams.delete('join')
  window.history.replaceState({}, '', url)
}

export function FamilyTreeApp() {
  const auth = useAuth()
  const ft = useFamilyTree()
  const { state, rootRef } = ft

  const intent = useRef<'dashboard' | 'create' | 'join'>('dashboard')
  const joinToken = useRef<string | null>(readJoinToken())

  // resolve a pending join-by-link once we know whether the visitor is signed in
  useEffect(() => {
    if (auth.status === 'loading' || !joinToken.current) return
    const token = joinToken.current
    joinToken.current = null
    clearJoinTokenFromUrl()
    if (auth.status === 'authenticated') {
      void ft.joinAndOpen(token)
    } else {
      intent.current = 'join'
      joinToken.current = token
      ft.go('login')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status])

  useEffect(() => {
    if (auth.status === 'unauthenticated' && state.route !== 'landing' && state.route !== 'login') {
      ft.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status])

  const goLogin = (nextIntent: 'dashboard' | 'create') => {
    intent.current = nextIntent
    ft.go('login')
  }

  const handleLoggedIn = () => {
    if (intent.current === 'join' && joinToken.current) {
      const token = joinToken.current
      joinToken.current = null
      void ft.joinAndOpen(token)
      return
    }
    if (intent.current === 'create') {
      void ft.startCreate()
      return
    }
    ft.go('dashboard')
  }

  return (
    <div ref={rootRef} className="ft-root">
      {state.route === 'landing' && <Landing onCreate={() => goLogin('create')} onLogin={() => goLogin('dashboard')} />}
      {state.route === 'login' && <Login onBack={() => ft.go('landing')} onLoggedIn={handleLoggedIn} />}
      {state.route === 'dashboard' && (
        <Dashboard onCreate={() => void ft.startCreate()} onOpenTree={ft.openTree} notice={ft.joinError} />
      )}
      {state.route === 'create' && (
        <CreateTree
          treeId={state.treeId}
          myRole={state.role}
          myUserId={auth.user?.id ?? null}
          sharedLinkId={ft.sharedLinkId}
          treeName={state.treeName}
          inviteRole={state.inviteRole}
          inviteRoles={ft.inviteRoles}
          shareLink={ft.treeLink}
          linkCopied={ft.linkCopied}
          onBack={() => ft.go('dashboard')}
          onTreeNameChange={ft.setTreeName}
          onCycleRole={ft.cycleRole}
          onCopyLink={ft.copyLink}
          onOpenEditor={() => ft.go('editor')}
          onLeave={ft.leaveTree}
        />
      )}
      {state.route === 'editor' && <Editor {...ft} />}
    </div>
  )
}
