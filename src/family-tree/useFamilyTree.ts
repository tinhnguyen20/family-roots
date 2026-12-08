import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Route, TreeState, Viewport } from './types'
import { FamilyGraph } from './familyGraph'
import { createInvite, createTree, joinTree, revokeInvite } from './treeApi'
import { TreeSession, type PersonPatch, type Position, type RelativeKind } from './TreeSession'
import { DEFAULT_ROLE, can as roleCan, grantableBy, type Permission, type Role } from './permissions'
import type { UnionKind } from './relations'
import { httpTreeTransport } from './treeTransport'
import { useYjsSync } from './useYjsSync'
import { ApiError } from '../auth/api'
import { isUnconfirmed } from '../auth/unconfirmedNote'
import { useAuth } from '../auth/useAuth'

/**
 * React adapter over TreeSession, plus the state that is genuinely the
 * editor's rather than the Tree's: routing, chrome, and sharing.
 * Splitting those two apart is candidate #6.
 */
interface UiState {
  route: Route
  treeId: string
  /** The role a new invite link grants; the person's own role comes off the tree. */
  inviteRole: Role
  /** A new invite link is a quiz link. Plain until someone chooses otherwise. */
  inviteQuiz: boolean
  /** Opened by joining through a quiz link, and the quiz has not ended yet. */
  quizPending: boolean
  selectedId: string | null
  viewport?: Viewport
  /** The share screen is showing a tree made a moment ago, not one that was already there. */
  newTree: boolean
  /** The share dialog is open over the editor. */
  sharing: boolean
}

/** What a new invite link grants until someone taps the role: every sharer may hand it out. */
const DEFAULT_INVITE_ROLE: Role = 'editor'

function initialUi(route: Route = 'landing'): UiState {
  return {
    route,
    treeId: '',
    inviteRole: DEFAULT_INVITE_ROLE,
    inviteQuiz: false,
    quizPending: false,
    selectedId: null,
    newTree: false,
    sharing: false,
  }
}

/** The link on the share screen, and which tree it lets people into. */
interface SharedLink {
  id: string
  token: string
  role: Role
  quiz: boolean
  treeId: string
  /** Copied out with the button, so it may be in someone's messages by now. */
  copied: boolean
}

/** `startRoute` is the screen it opens on: the landing, or the page an emailed link opens. */
export function useFamilyTree(startRoute: Route = 'landing') {
  const { user, status } = useAuth()
  const [ui, setUi] = useState<UiState>(() => initialUi(startRoute))
  const [linkCopied, setLinkCopied] = useState(false)
  const [link, setLink] = useState<SharedLink | null>(null)
  /** The last attempt to make a link for the tree on show failed, so nothing is coming. */
  const [inviteFailed, setInviteFailed] = useState(false)
  // The same link, for callbacks that must see the latest one without being
  // rebuilt for it: the role picker revokes whatever it is replacing.
  const linkRef = useRef<SharedLink | null>(null)
  /** Why the last ?join= link did not get this person in, for the dashboard to say. */
  const [joinError, setJoinError] = useState<string | null>(null)
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200)

  const rootRef = useRef<HTMLDivElement | null>(null)

  const session = useMemo(() => new TreeSession(httpTreeTransport(ui.treeId), { treeId: ui.treeId }), [ui.treeId])
  const snap = useSyncExternalStore(session.subscribe, session.snapshot)

  /**
   * The structural view of *this* render's snapshot.
   *
   * Built here rather than asked of the session, which would answer for whatever
   * state it is in now: a mutation landing between the store read and this line
   * would hand back a graph a generation ahead of the nodes and edges being
   * rendered. Everything derived from it — the markers between parents most of
   * all — would then describe a tree the canvas is not drawing, and a marker the
   * node list has no node for takes every line that touches it off the canvas.
   */
  const graph = useMemo(() => new FamilyGraph(snap.nodes, snap.edges), [snap])

  const isMobile = vw < 780

  useEffect(() => () => session.dispose(), [session])

  // The tree is read whenever we land somewhere that shows it
  useEffect(() => {
    if (!ui.treeId) return
    if (ui.route !== 'editor' && ui.route !== 'create') return
    void session.load()
  }, [session, ui.treeId, ui.route])

  // The live connection asks for a ticket before each connect, which takes a
  // signed-in session; the access token itself never goes near the socket.
  const inEditor = ui.route === 'editor' && Boolean(ui.treeId)

  const activeUsers = useYjsSync(inEditor ? ui.treeId : null, status === 'authenticated', user, {
    onPersonsChange: useCallback((nodes) => session.reconcile({ nodes }), [session]),
    onEdgesChange: useCallback((edges) => session.reconcile({ edges }), [session]),
    onTreeGone: useCallback(() => session.treeGone('deleted'), [session]),
    onAccessRevoked: useCallback(() => session.treeGone('removed'), [session]),
  })

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const state = useMemo<TreeState>(
    () => ({
      ...ui,
      treeName: snap.treeName,
      role: snap.role,
      nodes: snap.nodes,
      edges: snap.edges,
      // Idle too: a tree just opened renders once before its read starts, and
      // nothing in that render is the tree yet (see TreeState.loading).
      loading: snap.status === 'idle' || snap.status === 'loading',
      error: snap.error,
      treeGone: snap.goneReason,
      marks: snap.marks,
    }),
    [ui, snap],
  )

  /**
   * What this person may do to this tree — the one question the UI asks before
   * offering any control. Unknown reads as no: while the tree is loading nothing
   * is offered, rather than being offered and taken away a moment later. Once the
   * tree has gone, reading what is on screen is all that is left to anyone.
   */
  const can = useCallback(
    (permission: Permission) => {
      if (snap.gone && permission !== 'viewTree') return false
      return snap.role !== null && roleCan(snap.role, permission)
    },
    [snap.role, snap.gone],
  )

  // ── Selection & chrome ──────────────────────────────────────────

  const selectNode = useCallback(
    (id: string | null) => {
      setUi((s) => ({ ...s, selectedId: id }))
    },
    [],
  )

  const go = useCallback(
    (route: Route) => {
      // Nothing to come back to: a deleted tree's id is not left lying here for
      // the share screen or the editor to pick up again.
      const left = session.snapshot().gone ? { treeId: '' } : {}
      setJoinError(null)
      // A quiz is only ever asked over the tree it was joined to: leaving drops it.
      setUi((s) => ({
        ...s,
        ...left,
        route,
        selectedId: null,
        sharing: false,
        quizPending: route === 'editor' && s.quizPending,
      }))
    },
    [session],
  )

  const reset = useCallback(() => {
    linkRef.current = null
    setLink(null)
    setJoinError(null)
    setUi(initialUi())
  }, [])

  const setViewport = useCallback((viewport: Viewport) => setUi((s) => ({ ...s, viewport })), [])

  // ── Commands: every one of these is session.apply ───────────────

  const focusNew = useCallback(
    (id: string | null) => {
      if (!id) return
      setUi((s) => ({ ...s, selectedId: id }))
    },
    [],
  )

  const addPerson = useCallback(
    async (at: Position) => focusNew(await session.apply({ kind: 'addPerson', at })),
    [session, focusNew],
  )

  const addRelative = useCallback(
    async (relative: RelativeKind, unionKind?: UnionKind) => {
      if (!ui.selectedId) return
      focusNew(
        await session.apply({ kind: 'addRelative', personId: ui.selectedId, relative, unionKind }),
      )
    },
    [session, ui.selectedId, focusNew],
  )

  const updateNode = useCallback(
    (personId: string, patch: PersonPatch) => {
      void session.apply({ kind: 'updatePersonField', personId, patch })
    },
    [session],
  )

  const moveNode = useCallback(
    (personId: string, x: number, y: number) => {
      void session.apply({ kind: 'updatePerson', personId, patch: { x, y } })
    },
    [session],
  )

  const removeNode = useCallback(
    (personId: string) => {
      setUi((s) =>
        s.selectedId === personId ? { ...s, selectedId: null } : s,
      )
      return session.apply({ kind: 'removePerson', personId })
    },
    [session],
  )

  const setUnionKind = useCallback(
    (unionId: string, unionKind: UnionKind) => {
      void session.apply({ kind: 'setUnionKind', unionId, unionKind })
    },
    [session],
  )

  /** Link the selected person to someone already on the canvas. */
  const addUnionWith = useCallback(
    (partnerId: string, unionKind: UnionKind) => {
      if (!ui.selectedId) return
      void session.apply({ kind: 'addUnion', a: ui.selectedId, b: partnerId, unionKind })
    },
    [session, ui.selectedId],
  )

  const removeUnion = useCallback(
    (unionId: string) => {
      void session.apply({ kind: 'removeUnion', unionId })
    },
    [session],
  )

  /**
   * Record someone already on the canvas as a parent of the selected person —
   * the other half of addRelative('parent'), which mints a new one. The session
   * declines a pair it cannot record, so nothing here needs to check.
   */
  const addParent = useCallback(
    (parentId: string) => {
      if (!ui.selectedId) return
      void session.apply({ kind: 'addParent', childId: ui.selectedId, parentId })
    },
    [session, ui.selectedId],
  )

  /**
   * Record the selected person as a parent of someone already on the canvas —
   * addParent with the two the other way round. Only that one parentage: no
   * partner of the selected person is added alongside, because whoever was
   * picked may already have a parent of their own.
   */
  const addExistingChild = useCallback(
    (childId: string) => {
      if (!ui.selectedId) return
      void session.apply({ kind: 'addParent', childId, parentId: ui.selectedId })
    },
    [session, ui.selectedId],
  )

  /** Unrecord a parentage. Both people stay on the canvas. */
  const removeParent = useCallback(
    (parentId: string) => {
      if (!ui.selectedId) return
      void session.apply({ kind: 'removeParent', childId: ui.selectedId, parentId })
    },
    [session, ui.selectedId],
  )

  /** A child of a particular couple, which is not the same as a child of whoever is selected. */
  const addChildToUnion = useCallback(
    async (unionId: string) => focusNew(await session.apply({ kind: 'addChildToUnion', unionId })),
    [session, focusNew],
  )

  /** A child with one recorded parent: no second one is inferred. */
  const addChildToPerson = useCallback(
    async (personId: string) => focusNew(await session.apply({ kind: 'addChildToPerson', personId })),
    [session, focusNew],
  )

  const layoutNodes = useCallback(() => session.apply({ kind: 'autoLayout' }), [session])
  const setTreeName = useCallback(
    (name: string) => void session.apply({ kind: 'rename', name }),
    [session],
  )
  const undo = useCallback(() => void session.undo(), [session])

  /**
   * Upload a cropped picture and make it this person's photo. Answers whether it
   * worked, so the crop can stay open on a failure; `state.error` says why.
   */
  const setPhotoFromPicture = useCallback(
    (personId: string, picture: Blob) => session.setPhotoFromPicture(personId, picture),
    [session],
  )
  /** At once, with no confirmation: undo puts it back. */
  const removePhoto = useCallback((personId: string) => session.removePhoto(personId), [session])
  /** "This is me" on a person, or "This isn't me" with null. Not a step undo takes back. */
  const markSelf = useCallback((personId: string | null) => session.markSelf(personId), [session])

  // ── Tree lifecycle & sharing ────────────────────────────────────

  /**
   * Mints the link the share screen shows. A link nobody copied has not been
   * sent anywhere, so the one it replaces is revoked rather than left working
   * for a week: stepping through the roles, or turning the quiz on and off,
   * leaves one live link, not four.
   */
  const ensureInvite = useCallback(async (treeId: string, role: Role, quiz: boolean) => {
    const made = await createInvite(treeId, role, quiz)
    const previous = linkRef.current
    const next: SharedLink = { ...made, treeId, copied: false }
    linkRef.current = next
    setLink(next)
    setInviteFailed(false)
    if (previous && !previous.copied) void revokeInvite(previous.treeId, previous.id).catch(() => {})
  }, [])

  /**
   * An account that has not confirmed its email is refused invite links (403),
   * so none is asked for: the share screen asks it to confirm instead. Read off
   * the signed-in account, so it lifts the moment that account reloads confirmed.
   */
  const mustConfirmEmail = isUnconfirmed(user)

  /** The tree a link is being made for, so a second look meanwhile does not make another. */
  const minting = useRef<string | null>(null)

  /** Bumped by "try again" in the share dialog, to ask for a link once more. */
  const [inviteAttempt, setInviteAttempt] = useState(0)

  // The share screen, and the share dialog over the editor, hold a link to the
  // tree they show whenever this account may invite: on arriving there, and on
  // confirming while it is open. A link held for some other tree would invite
  // people into that one. The dialog and the screen hold the same link, so
  // going from one to the other makes no second one.
  const showsLink = ui.route === 'create' || (ui.route === 'editor' && ui.sharing)
  useEffect(() => {
    if (!showsLink || !ui.treeId || mustConfirmEmail) return
    const treeId = ui.treeId
    if (linkRef.current?.treeId === treeId || minting.current === treeId) return
    minting.current = treeId
    setInviteFailed(false)
    ensureInvite(treeId, ui.inviteRole, ui.inviteQuiz)
      // The box stays empty and says so; tapping the role or "try again" asks again.
      .catch(() => {
        if (minting.current === treeId) setInviteFailed(true)
      })
      .finally(() => {
        if (minting.current === treeId) minting.current = null
      })
  }, [showsLink, ui.treeId, ui.inviteRole, ui.inviteQuiz, mustConfirmEmail, ensureInvite, inviteAttempt])

  const retryInvite = useCallback(() => {
    setInviteFailed(false)
    setInviteAttempt((n) => n + 1)
  }, [])

  /**
   * Makes a new tree and shows its share screen. Always a new one: the tree
   * last opened is still in `ui.treeId`, and "New family tree" must not hand
   * back its links. The id is cleared at once so the screen never shows that
   * tree's link or its people while the new one is being made.
   */
  const startCreate = useCallback(async () => {
    setUi((s) => ({
      ...s,
      route: 'create',
      treeId: '',
      inviteRole: DEFAULT_INVITE_ROLE,
      inviteQuiz: false,
      quizPending: false,
      newTree: true,
    }))
    const created = await createTree('New family tree')
    setUi((s) => ({ ...s, treeId: created.id }))
  }, [])

  /**
   * The share screen for a tree that already exists: its invite link and who
   * has access. Opened from the editor's Share and from a row on the dashboard.
   * Arriving from another tree, the link's role starts again from the default,
   * since the role picked there may be more than this person may grant here,
   * and the link is plain again. It leaves the editor, so a quiz there ends.
   */
  const openSharing = useCallback((treeId: string) => {
    setJoinError(null)
    setUi((s) => ({
      ...s,
      treeId,
      route: 'create',
      selectedId: null,
      newTree: false,
      sharing: false,
      inviteRole: s.treeId === treeId ? s.inviteRole : DEFAULT_INVITE_ROLE,
      inviteQuiz: s.treeId === treeId && s.inviteQuiz,
      quizPending: false,
    }))
  }, [])

  /**
   * The share dialog over the editor: the tree's invite link and nothing else,
   * so a link can be sent without leaving the canvas. A link already held for
   * this tree is shown again; one held for another tree is not, and the role
   * and the quiz start again from the defaults, as on the share screen.
   */
  const openShareDialog = useCallback(() => {
    setUi((s) => {
      const held = linkRef.current?.treeId === s.treeId ? linkRef.current : null
      return {
        ...s,
        sharing: true,
        inviteRole: held ? held.role : DEFAULT_INVITE_ROLE,
        inviteQuiz: held ? held.quiz : false,
      }
    })
  }, [])

  const closeShareDialog = useCallback(() => setUi((s) => ({ ...s, sharing: false })), [])

  const openTree = useCallback((treeId: string) => {
    setJoinError(null)
    setUi((s) => ({
      ...s,
      treeId,
      route: 'editor',
      selectedId: null,
      sharing: false,
      quizPending: false,
      // Where the canvas stood is kept for the tree it stood on, and no other.
      viewport: s.treeId === treeId ? s.viewport : undefined,
    }))
  }, [])

  const joinAndOpen = useCallback(async (token: string) => {
    let tree
    try {
      tree = await joinTree(token)
    } catch (err) {
      // Links expire, run out and get revoked now, so this is ordinary.
      setJoinError(
        err instanceof ApiError && err.status === 404
          ? 'That invite link has expired or been used up. Ask whoever sent it for a new one.'
          : 'Could not join that tree. Try the link again.',
      )
      setUi((s) => ({ ...s, route: 'dashboard', selectedId: null, quizPending: false }))
      return
    }
    setJoinError(null)
    // A quiz link quizzes whoever opens it, a member re-using it included.
    setUi((s) => ({
      ...s,
      treeId: tree.id,
      route: 'editor',
      selectedId: null,
      quizPending: tree.quiz,
      viewport: s.treeId === tree.id ? s.viewport : undefined,
    }))
  }, [])

  /** The quiz is over, answered or skipped: the tree is the tree from here on. */
  const endQuiz = useCallback(() => setUi((s) => ({ ...s, quizPending: false })), [])

  const treeLink = link && link.treeId === ui.treeId ? `${window.location.origin}/?join=${link.token}` : ''

  /**
   * Answers whether the link reached the clipboard. Only a link that did is
   * counted as copied: one the browser refused has gone nowhere, so stepping
   * through the roles may still revoke it.
   */
  const copyLink = useCallback(async (): Promise<boolean> => {
    if (!treeLink) return false
    try {
      if (!navigator.clipboard) return false
      await navigator.clipboard.writeText(treeLink)
    } catch {
      return false
    }
    if (linkRef.current) linkRef.current.copied = true
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 1800)
    return true
  }, [treeLink])

  /**
   * Hands the link to the device's own share sheet (Messages, WhatsApp, Mail…).
   * A sheet put away without sending is not an error and says nothing; only one
   * that went counts the link as sent.
   */
  const sendLink = useCallback(async (): Promise<void> => {
    if (!treeLink || typeof navigator.share !== 'function') return
    try {
      await navigator.share({ title: snap.treeName, url: treeLink })
    } catch {
      return
    }
    if (linkRef.current) linkRef.current.copied = true
  }, [treeLink, snap.treeName])

  /** The roles this person may put on a link: up to their own, never owner. */
  const inviteRoles = useMemo(() => grantableBy(snap.role ?? DEFAULT_ROLE), [snap.role])

  const cycleRole = useCallback(() => {
    const next = inviteRoles[(inviteRoles.indexOf(ui.inviteRole) + 1) % inviteRoles.length]
    setUi((s) => ({ ...s, inviteRole: next }))
    if (!ui.treeId || mustConfirmEmail) return
    ensureInvite(ui.treeId, next, ui.inviteQuiz).catch(() => {
      // The pill goes back to what the link on screen actually grants.
      setUi((s) => ({ ...s, inviteRole: linkRef.current?.role ?? s.inviteRole }))
    })
  }, [inviteRoles, ui.inviteRole, ui.inviteQuiz, ui.treeId, mustConfirmEmail, ensureInvite])

  /**
   * "Quiz them when they join", on or off. A new link either way, the way a new
   * role is, so the link in the box always does what the box says; the uncopied
   * one it replaces is revoked.
   */
  const toggleInviteQuiz = useCallback(() => {
    const next = !ui.inviteQuiz
    setUi((s) => ({ ...s, inviteQuiz: next }))
    if (!ui.treeId || mustConfirmEmail) return
    ensureInvite(ui.treeId, ui.inviteRole, next).catch(() => {
      // The choice goes back to what the link on screen actually is.
      setUi((s) => ({ ...s, inviteQuiz: linkRef.current?.quiz ?? s.inviteQuiz }))
    })
  }, [ui.inviteQuiz, ui.inviteRole, ui.treeId, mustConfirmEmail, ensureInvite])

  return {
    state,
    graph,
    can,
    isMobile,
    activeUsers,
    linkCopied,
    treeLink,
    inviteFailed,
    mustConfirmEmail,
    rootRef,
    go,
    reset,
    undo,
    selectNode,
    addRelative,
    addPerson,
    removeNode,
    moveNode,
    updateNode,
    setPhotoFromPicture,
    removePhoto,
    markSelf,
    setUnionKind,
    addUnionWith,
    removeUnion,
    addParent,
    addExistingChild,
    removeParent,
    addChildToUnion,
    addChildToPerson,
    layoutNodes,
    setViewport,
    copyLink,
    sendLink,
    retryInvite,
    cycleRole,
    toggleInviteQuiz,
    inviteRoles,
    sharedLinkId: link?.treeId === ui.treeId ? link.id : null,
    joinError,
    setTreeName,
    startCreate,
    openSharing,
    openShareDialog,
    closeShareDialog,
    openTree,
    joinAndOpen,
    endQuiz,
  }
}

export type UseFamilyTree = ReturnType<typeof useFamilyTree>
