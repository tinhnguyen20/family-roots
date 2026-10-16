/**
 * Who is in the Tree right now, as the avatar row shows it.
 *
 * Yjs awareness is keyed by *connection*: every tab, and every reconnect, is its
 * own clientID. The avatar row is about people, so the two have to be reconciled
 * somewhere, and this is that place — one entry per account, carrying how many
 * sessions it has open.
 *
 * Plain TypeScript: no React, no Yjs. It takes the awareness map as y-protocols
 * hands it over, so tests build one from a literal.
 */

/** What a client publishes about itself into awareness. */
export interface AwarenessUser {
  /** The account. Absent from a client older than per-person dedupe. */
  id?: string
  name: string
  color: string
}

export interface AwarenessState {
  user?: AwarenessUser
}

export interface ActiveUser {
  /** The lowest connection id this person holds; stable while they stay. */
  clientId: number
  /** Null when the client published no account, and so cannot be grouped. */
  userId: string | null
  name: string
  color: string
  /** Live connections this person has open. Two tabs is one user, two sessions. */
  sessions: number
}

const FALLBACK_NAME = 'Anonymous'

/**
 * What this client publishes about itself, in one place.
 *
 * Two effects publish it — one on connect, one when the name changes — and a
 * drift between them would show a collaborator under a stale name or drop the
 * account id that groups their windows, so neither builds the object itself.
 *
 * The name stays nullable even though a signed-in AuthUser's is not: this runs
 * while a session is still being restored, and the fallback is the same one the
 * reader above applies to a peer that published nothing.
 */
export function awarenessUserFrom(
  user: { id?: string; name: string | null } | null,
  color: string,
): AwarenessUser {
  return {
    // Spread rather than `id: user?.id`: an explicit undefined survives into the
    // published state as a key, and `'id' in state.user` reads true for it.
    ...(user?.id ? { id: user.id } : {}),
    name: user?.name || FALLBACK_NAME,
    color,
  }
}

/**
 * One entry per person, ordered by the connection that represents them.
 *
 * Grouping is by account id and never by name: two people who share a name are
 * two collaborators, and a client that published no id is left as its own entry
 * rather than guessed at. The representative is the lowest clientID in the
 * group, so a second window opening — or the first one closing — does not
 * reshuffle the row.
 */
export function activeUsersFrom(states: Map<number, AwarenessState>): ActiveUser[] {
  const byPerson = new Map<string, ActiveUser>()

  for (const [clientId, state] of states) {
    // A connection is present before it announces who is on it.
    if (!state?.user) continue

    const userId = state.user.id ?? null
    // Ungrouped clients key on their connection, so each stays its own row.
    const key = userId ?? `client:${clientId}`
    const existing = byPerson.get(key)

    if (!existing) {
      byPerson.set(key, {
        clientId,
        userId,
        name: state.user.name || FALLBACK_NAME,
        color: state.user.color,
        sessions: 1,
      })
      continue
    }

    existing.sessions++
    if (clientId < existing.clientId) {
      existing.clientId = clientId
      existing.color = state.user.color
    }
  }

  return Array.from(byPerson.values()).sort((a, b) => a.clientId - b.clientId)
}
