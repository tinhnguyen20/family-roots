import { useEffect, useRef, useState } from 'react'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { activeUsersFrom, awarenessUserFrom, type ActiveUser, type AwarenessState } from './activeUsers'
import { normalizePerson, type RawPerson } from './person'
import { normalizeEdge, type RawEdge } from './relations'
import type { PersonNode, RelationEdge } from './types'

const WS_BASE = import.meta.env.VITE_WS_BASE_URL ?? `${window.location.origin.replace(/^http/, 'ws')}/yjs`

/** The server's "no such tree for you". See CLOSE_TREE_UNAVAILABLE on its side. */
const CLOSE_TREE_UNAVAILABLE = 4003

const COLORS = ['#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777']
function pickColor(n: number) { return COLORS[n % COLORS.length] }

export type { ActiveUser } from './activeUsers'

export interface YjsSyncCallbacks {
  onPersonsChange: (persons: PersonNode[]) => void
  onEdgesChange: (edges: RelationEdge[]) => void
  /** The tree no longer exists. Heard once per connection, and final. */
  onTreeGone: () => void
}

export function useYjsSync(
  treeId: string | null,
  accessToken: string | null,
  // The id is what lets two windows of one account read as one collaborator.
  user: { id?: string; name: string | null } | null,
  callbacks: YjsSyncCallbacks,
): ActiveUser[] {
  const callbacksRef = useRef(callbacks)
  useEffect(() => { callbacksRef.current = callbacks })

  const userRef = useRef(user)
  useEffect(() => { userRef.current = user })

  // The live provider, and the colour it was given. Both are scoped to the
  // connect effect below, and republishing on a rename needs to reach them
  // without rebuilding the connection.
  const providerRef = useRef<WebsocketProvider | null>(null)
  const colorRef = useRef('')

  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([])

  useEffect(() => {
    if (!treeId || !accessToken) return

    const doc = new Y.Doc()
    const color = pickColor(doc.clientID)
    const provider = new WebsocketProvider(WS_BASE, treeId, doc, {
      params: { token: accessToken },
    })
    providerRef.current = provider
    colorRef.current = color

    provider.awareness.setLocalStateField('user', awarenessUserFrom(userRef.current, color))

    // The doc is the other ingress point for both, and it can still hold what a
    // persisted blob was written with: the pre-union spelling for an edge, and a
    // person from before nicknames existed, who has no such key at all.
    // Normalize both on the way out.
    const persons = doc.getMap<RawPerson>('persons')
    const edges = doc.getMap<RawEdge>('edges')

    const pushPersons = () =>
      callbacksRef.current.onPersonsChange(Array.from(persons.values()).map(normalizePerson))
    const pushEdges = () =>
      callbacksRef.current.onEdgesChange(Array.from(edges.values()).map(normalizeEdge))

    /**
     * Nothing leaves this doc until it has finished its first sync.
     *
     * The session takes what arrives here as the whole remote truth and replaces
     * its own state with it, so a doc that has not synced yet is worse than no
     * doc at all: it holds only the updates broadcast since this socket opened,
     * and handing that over erases every person and relationship the REST load
     * knew about. Until `synced`, a change here is a fragment, not the tree.
     */
    const onPersonsChange = () => { if (provider.synced) pushPersons() }
    const onEdgesChange = () => { if (provider.synced) pushEdges() }

    // The update carrying the server's state applies before `synced` flips, so
    // the observers above skip it: this is what delivers that first full view.
    const onSync = (isSynced: boolean) => {
      if (!isSynced) return
      pushPersons()
      pushEdges()
    }

    /**
     * y-websocket reconnects on every close, whatever the code, so without this a
     * deleted tree is retried for as long as the page stays open. The flag and not
     * provider.disconnect(), which would re-enter the close this is being told
     * about. The event is null when the provider closed the socket itself.
     */
    const onClose = (event: CloseEvent | null) => {
      if (event?.code !== CLOSE_TREE_UNAVAILABLE) return
      provider.shouldConnect = false
      callbacksRef.current.onTreeGone()
    }

    persons.observe(onPersonsChange)
    edges.observe(onEdgesChange)
    provider.on('sync', onSync)
    provider.on('connection-close', onClose)

    const syncActiveUsers = () => {
      setActiveUsers(activeUsersFrom(provider.awareness.getStates() as Map<number, AwarenessState>))
    }

    provider.awareness.on('change', syncActiveUsers)
    syncActiveUsers()

    return () => {
      persons.unobserve(onPersonsChange)
      edges.unobserve(onEdgesChange)
      provider.off('sync', onSync)
      provider.off('connection-close', onClose)
      provider.awareness.off('change', syncActiveUsers)
      provider.destroy()
      doc.destroy()
      providerRef.current = null
      setActiveUsers([])
    }
  }, [treeId, accessToken])

  /**
   * Republishes who this is when the account is renamed mid-connection.
   *
   * The connect effect above publishes once and is deliberately not keyed on the
   * user — putting it in those deps would tear down and rebuild the socket on
   * every rename. This is the other half of that: same payload, same colour (the
   * colour comes from the doc's clientID, so re-deriving it here would re-roll
   * it and the avatar would change colour for everyone watching).
   *
   * Declared after the connect effect, so providerRef is populated by the time
   * it first runs; that first publish is byte-identical and harmless.
   *
   * Narrow by design: with the rename control on the dashboard, leaving the
   * editor has usually torn the provider down already, and reopening the tree
   * republishes anyway. What this covers is the second tab — one window sitting
   * in the editor while the rename happens in another.
   */
  const userId = user?.id
  const userName = user?.name ?? null
  useEffect(() => {
    const provider = providerRef.current
    if (!provider) return
    provider.awareness.setLocalStateField(
      'user',
      awarenessUserFrom({ id: userId, name: userName }, colorRef.current),
    )
  }, [userId, userName])

  return activeUsers
}
