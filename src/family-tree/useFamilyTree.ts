import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Route, TreeState, Viewport } from './types'
import { FamilyGraph } from './familyGraph'
import type { HighlightChoice } from './highlight'
import { createInvite, createTree, joinTree } from './treeApi'
import { TreeSession, type PersonPatch, type Position, type RelativeKind } from './TreeSession'
import { ROLE_LIST, can as roleCan, type Permission, type Role } from './permissions'
import type { UnionKind } from './relations'
import { httpTreeTransport } from './treeTransport'
import { useYjsSync } from './useYjsSync'
import { getAccessToken } from '../auth/api'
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

export function useFamilyTree() {
  const { user, status } = useAuth()
  const [ui, setUi] = useState<UiState>(initialUi)
  const [linkCopied, setLinkCopied] = useState(false)
  const [inviteToken, setInviteToken] = useState<string | null>(null)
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

  // The WS connection authenticates with the access token, which exists once
  // the session is authenticated — read it on the render that makes it true.
  const inEditor = ui.route === 'editor' && Boolean(ui.treeId)
  const yjsToken = inEditor && status === 'authenticated' ? getAccessToken() : null

  const activeUsers = useYjsSync(inEditor ? ui.treeId : null, yjsToken, user, {
    onPersonsChange: useCallback((nodes) => session.reconcile({ nodes }), [session]),
    onEdgesChange: useCallback((edges) => session.reconcile({ edges }), [session]),
    onTreeGone: useCallback(() => session.treeGone(), [session]),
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
      treeGone: snap.gone,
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
      setUi((s) => ({ ...s, ...CLOSED, ...UNLIT, ...left, route, selectedId: null, sheetOpen: false }))
    },
    [session],
  )

  const reset = useCallback(() => {
    setInviteToken(null)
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

  const ensureInvite = useCallback(async (treeId: string, role: Role) => {
    const invite = await createInvite(treeId, role)
    setInviteToken(invite.token)
  }, [])

  const startCreate = useCallback(async () => {
    setUi((s) => ({ ...s, route: 'create' }))
    if (!ui.treeId) {
      const created = await createTree('New family tree')
      setUi((s) => ({ ...s, treeId: created.id }))
      await ensureInvite(created.id, ui.inviteRole)
    } else if (!inviteToken) {
      await ensureInvite(ui.treeId, ui.inviteRole)
    }
  }, [ui.treeId, ui.inviteRole, inviteToken, ensureInvite])

  const openTree = useCallback((treeId: string) => {
    setUi((s) => ({ ...s, ...CLOSED, treeId, route: 'editor', selectedId: null, sheetOpen: false }))
  }, [])

  const joinAndOpen = useCallback(async (token: string) => {
    const tree = await joinTree(token)
    setUi((s) => ({
      ...s,
      ...CLOSED,
      treeId: tree.id,
      route: 'editor',
      selectedId: null,
      sheetOpen: false,
    }))
  }, [])

  const treeLink = inviteToken ? `${window.location.origin}/?join=${inviteToken}` : ''

  const copyLink = useCallback(() => {
    try {
      navigator.clipboard?.writeText(treeLink)
    } catch {
      // clipboard may be unavailable
    }
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 1500)
  }, [treeLink])

  const cycleRole = useCallback(() => {
    setUi((s) => {
      const next = ROLE_LIST[(ROLE_LIST.indexOf(s.inviteRole) + 1) % ROLE_LIST.length]
      if (s.treeId) void ensureInvite(s.treeId, next)
      return { ...s, inviteRole: next }
    })
  }, [ensureInvite])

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
