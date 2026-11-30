import { useEffect, useRef, useState } from 'react'
import './family-tree.css'
import { useAuth } from '../auth/useAuth'
import { takeLinkFromFragment } from '../auth/linkFragment'
import { readOnce, startRoute } from '../auth/linkPages'
import { ConfirmEmail } from './ConfirmEmail'
import { CreateTree } from './CreateTree'
import { Dashboard } from './Dashboard'
import { Editor } from './Editor'
import { ForgotPassword } from './ForgotPassword'
import { Landing } from './Landing'
import { Login } from './Login'
import { ResetPassword } from './ResetPassword'
import { useFamilyTree } from './useFamilyTree'
import type { Route } from './types'

/** The screens someone signed out may stand on; any other sends them back to the landing. */
const SIGNED_OUT_ROUTES: readonly Route[] = ['landing', 'login', 'forgot', 'confirm', 'reset']

/**
 * The confirm or reset link the app was opened on (`/#confirm=…`, `/#reset=…`),
 * taken out of the address bar the first time it is asked for. That is the
 * first render, before the session check can send a signed-out visitor to the
 * landing.
 */
const linkAtStart = readOnce(() => (typeof window === 'undefined' ? null : takeLinkFromFragment(window)))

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
  const emailLink = linkAtStart()
  const ft = useFamilyTree(startRoute(emailLink))
  const { state, rootRef } = ft

  const intent = useRef<'dashboard' | 'create' | 'join'>('dashboard')
  const joinToken = useRef<string | null>(readJoinToken())

  // Once we know whether the visitor is signed in: resolve a pending
  // join-by-link, or else take someone signed in past the landing card. One
  // effect, so the two never both act on the same change.
  useEffect(() => {
    if (auth.status === 'loading') return
    if (!joinToken.current) {
      // A reload or a return visit while signed in lands on the list of trees.
      if (auth.status === 'authenticated' && state.route === 'landing') ft.go('dashboard')
      return
    }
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
    if (auth.status === 'unauthenticated' && !SIGNED_OUT_ROUTES.includes(state.route)) {
      ft.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status])

  // The address carried between the email form and the forgot page, both ways,
  // so it is typed once. Null means the sign-in screen opens as usual. The
  // intent and any join token stay put meanwhile, so signing in after a detour
  // to "forgot password?" still lands where it would have.
  const [emailDraft, setEmailDraft] = useState<string | null>(null)

  const goLogin = (nextIntent: 'dashboard' | 'create') => {
    intent.current = nextIntent
    setEmailDraft(null)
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

  // While the session check runs, and for the frame before the effect above
  // moves someone signed in off the landing: the page background and nothing to
  // press. Someone signed in never sees the landing card, even for a frame.
  if (auth.status === 'loading' || (auth.status === 'authenticated' && state.route === 'landing')) {
    return <div ref={rootRef} className="ft-root" data-testid="auth-loading" />
  }

  return (
    <div ref={rootRef} className="ft-root">
      {state.route === 'landing' && (
        <Landing
          onCreate={() => goLogin('create')}
          onLogin={() => goLogin('dashboard')}
          sessionEnded={auth.endReason === 'expired'}
        />
      )}
      {state.route === 'login' && (
        <Login
          onBack={() => ft.go('landing')}
          onLoggedIn={handleLoggedIn}
          returningEmail={emailDraft}
          onForgot={(email) => {
            setEmailDraft(email)
            ft.go('forgot')
          }}
        />
      )}
      {state.route === 'forgot' && (
        <ForgotPassword
          initialEmail={emailDraft ?? ''}
          onBack={(email) => {
            setEmailDraft(email)
            ft.go('login')
          }}
        />
      )}
      {state.route === 'confirm' && emailLink && (
        <ConfirmEmail
          token={emailLink.token}
          onTrees={() => ft.go('dashboard')}
          onSignIn={() => {
            // Whoever just confirmed an email signs in with it: open on that form.
            intent.current = 'dashboard'
            setEmailDraft('')
            ft.go('login')
          }}
        />
      )}
      {state.route === 'reset' && emailLink && (
        <ResetPassword
          token={emailLink.token}
          onSignedIn={handleLoggedIn}
          onForgot={() => {
            setEmailDraft(null)
            ft.go('forgot')
          }}
          onBack={() => ft.go('landing')}
        />
      )}
      {state.route === 'dashboard' && (
        <Dashboard
          onCreate={() => void ft.startCreate()}
          onOpenTree={ft.openTree}
          onShareTree={ft.openSharing}
          notice={ft.joinError}
        />
      )}
      {state.route === 'create' && (
        <CreateTree
          treeId={state.treeId}
          myRole={state.role}
          myUserId={auth.user?.id ?? null}
          sharedLinkId={ft.sharedLinkId}
          treeName={state.treeName}
          isNew={state.newTree}
          inviteRole={state.inviteRole}
          inviteRoles={ft.inviteRoles}
          inviteQuiz={state.inviteQuiz}
          shareLink={ft.treeLink}
          linkCopied={ft.linkCopied}
          mustConfirmEmail={ft.mustConfirmEmail}
          onBack={() => ft.go('dashboard')}
          onTreeNameChange={ft.setTreeName}
          onCycleRole={ft.cycleRole}
          onToggleQuiz={ft.toggleInviteQuiz}
          onCopyLink={ft.copyLink}
          onOpenEditor={() => ft.go('editor')}
        />
      )}
      {state.route === 'editor' && <Editor {...ft} />}
    </div>
  )
}
