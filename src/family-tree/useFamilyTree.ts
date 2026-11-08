import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Route, TreeState, Viewport } from './types'
import { FamilyGraph } from './familyGraph'
import type { HighlightChoice } from './highlight'
import { createInvite, createTree, joinTree, removeMember, revokeInvite } from './treeApi'
import { TreeSession, type PersonPatch, type Position, type RelativeKind } from './TreeSession'
import { DEFAULT_ROLE, can as roleCan, grantableBy, type Permission, type Role } from './permissions'
import type { UnionKind } from './relations'
import { httpTreeTransport } from './treeTransport'
import { useYjsSync } from './useYjsSync'
import { ApiError } from '../auth/api'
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
  selectedId: string | null
  viewport?: Viewport
  sheetOpen: boolean
  membersOpen: boolean
  /**
   * Which of the selected person's relatives the canvas is lighting up.
   *
   * Purely this viewer's way of reading the tree for a moment: it is never
   * applied, never sent, and nobody sharing the tree sees it. It belongs to
   * whoever is selected, so selecting someone else clears it.
   */
  highlight: HighlightChoice | null
}

function initialUi(): UiState {
  return {
    route: 'landing',
    treeId: '',
    inviteRole: 'editor',
    selectedId: null,
    sheetOpen: false,
    membersOpen: false,
    highlight: null,
  }
}

const CLOSED = { membersOpen: false } as const

/**
 * A highlight belongs to the person it was chosen for, so moving the selection
 * drops it. Deliberately not part of CLOSED: opening the members list or the
 * mobile sheet leaves the selection alone, and should leave the reading over the
 * canvas alone with it.
 */
const UNLIT = { highlight: null } as const

/** The link on the share screen, and which tree it lets people into. */
interface SharedLink {
  id: string
  token: string
  role: Role
  treeId: string
  /** Copied out with the button, so it may be in someone's messages by now. */
  copied: boolean
}

export function useFamilyTree() {
  const { user, status } = useAuth()
  const [ui, setUi] = useState<UiState>(initialUi)
  const [linkCopied, setLinkCopied] = useState(false)
  const [link, setLink] = useState<SharedLink | null>(null)
  // The same link, for callbacks that must see the latest one without being
  // rebuilt for it: the role picker revokes whatever it is replacing.
  const linkRef = useRef<SharedLink | null>(null)
  /** Why the last ?join= link did not get this person in, for the dashboard to say. */
  const [joinError, setJoinError] = useState<string | null>(null)
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200)

  const rootRef = useRef<HTMLDivElement | null>(null)

  const session = useMemo(() => new TreeSession(httpTreeTransport(ui.treeId)), [ui.treeId])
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
      loading: snap.status === 'loading',
      error: snap.error,
      treeGone: snap.goneReason,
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
      setUi((s) => ({ ...s, ...CLOSED, ...UNLIT, selectedId: id, sheetOpen: id && isMobile ? true : s.sheetOpen }))
    },
    [isMobile],
  )

  const setHighlight = useCallback(
    (highlight: HighlightChoice | null) => setUi((s) => ({ ...s, highlight })),
    [],
  )

  const go = useCallback(
    (route: Route) => {
      // Nothing to come back to. startCreate reuses treeId, so a deleted one left
      // here would have the next "new tree" invite people into the old one.
      const left = session.snapshot().gone ? { treeId: '' } : {}
      setJoinError(null)
      setUi((s) => ({ ...s, ...CLOSED, ...UNLIT, ...left, route, selectedId: null, sheetOpen: false }))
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
  const toggleSheet = useCallback(
    () => setUi((s) => ({ ...s, ...CLOSED, sheetOpen: !s.sheetOpen })),
    [],
  )
  const openSheetMenu = useCallback(
    () => setUi((s) => ({ ...s, ...CLOSED, sheetOpen: true, selectedId: null })),
    [],
  )
  const toggleMembers = useCallback(() => setUi((s) => ({ ...s, membersOpen: !s.membersOpen })), [])

  // ── Commands: every one of these is session.apply ───────────────

  const focusNew = useCallback(
    (id: string | null) => {
      if (!id) return
      setUi((s) => ({ ...s, ...CLOSED, ...UNLIT, selectedId: id, sheetOpen: isMobile ? true : s.sheetOpen }))
    },
    [isMobile],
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
        s.selectedId === personId ? { ...s, selectedId: null, sheetOpen: false } : s,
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

  // ── Tree lifecycle & sharing ────────────────────────────────────

  /**
   * Mints the link the share screen shows. A link nobody copied has not been
   * sent anywhere, so the one it replaces is revoked rather than left working
   * for a week: stepping through the roles leaves one live link, not four.
   */
  const ensureInvite = useCallback(async (treeId: string, role: Role) => {
    const made = await createInvite(treeId, role)
    const previous = linkRef.current
    const next: SharedLink = { ...made, treeId, copied: false }
    linkRef.current = next
    setLink(next)
    if (previous && !previous.copied) void revokeInvite(previous.treeId, previous.id).catch(() => {})
  }, [])

  const startCreate = useCallback(async () => {
    setUi((s) => ({ ...s, route: 'create' }))
    if (!ui.treeId) {
      const created = await createTree('New family tree')
      setUi((s) => ({ ...s, treeId: created.id }))
      await ensureInvite(created.id, ui.inviteRole)
    } else if (linkRef.current?.treeId !== ui.treeId) {
      // A link held for some other tree would invite people into that one.
      await ensureInvite(ui.treeId, ui.inviteRole)
    }
  }, [ui.treeId, ui.inviteRole, ensureInvite])

  const openTree = useCallback((treeId: string) => {
    setJoinError(null)
    setUi((s) => ({ ...s, ...CLOSED, treeId, route: 'editor', selectedId: null, sheetOpen: false }))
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
      setUi((s) => ({ ...s, ...CLOSED, route: 'dashboard', selectedId: null, sheetOpen: false }))
      return
    }
    setJoinError(null)
    setUi((s) => ({
      ...s,
      ...CLOSED,
      treeId: tree.id,
      route: 'editor',
      selectedId: null,
      sheetOpen: false,
    }))
  }, [])

  const treeLink = link && link.treeId === ui.treeId ? `${window.location.origin}/?join=${link.token}` : ''

  const copyLink = useCallback(() => {
    try {
      navigator.clipboard?.writeText(treeLink)
    } catch {
      // clipboard may be unavailable
    }
    if (linkRef.current) linkRef.current.copied = true
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 1500)
  }, [treeLink])

  /** The roles this person may put on a link: up to their own, never owner. */
  const inviteRoles = useMemo(() => grantableBy(snap.role ?? DEFAULT_ROLE), [snap.role])

  const cycleRole = useCallback(() => {
    const next = inviteRoles[(inviteRoles.indexOf(ui.inviteRole) + 1) % inviteRoles.length]
    setUi((s) => ({ ...s, inviteRole: next }))
    if (!ui.treeId) return
    ensureInvite(ui.treeId, next).catch(() => {
      // The pill goes back to what the link on screen actually grants.
      setUi((s) => ({ ...s, inviteRole: linkRef.current?.role ?? s.inviteRole }))
    })
  }, [inviteRoles, ui.inviteRole, ui.treeId, ensureInvite])

  /** Takes this person out of the tree. Afterwards it is gone for them, like a deleted one. */
  const myId = user?.id
  const leaveTree = useCallback(async () => {
    if (!myId || !ui.treeId) return
    await removeMember(ui.treeId, myId)
    session.treeGone('removed')
    go('dashboard')
  }, [myId, ui.treeId, session, go])

  return {
    state,
    graph,
    can,
    isMobile,
    activeUsers,
    linkCopied,
    treeLink,
    rootRef,
    go,
    reset,
    undo,
    selectNode,
    setHighlight,
    addRelative,
    addPerson,
    removeNode,
    moveNode,
    updateNode,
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
    cycleRole,
    inviteRoles,
    sharedLinkId: link?.treeId === ui.treeId ? link.id : null,
    joinError,
    leaveTree,
    setTreeName,
    toggleSheet,
    openSheetMenu,
    toggleMembers,
    startCreate,
    openTree,
    joinAndOpen,
  }
}

export type UseFamilyTree = ReturnType<typeof useFamilyTree>
