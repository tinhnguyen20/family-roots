/**
 * The people this viewer looked at last, per tree.
 *
 * The search box is on screen the whole time, and most of the time it is empty.
 * Empty, it offers the people you were just looking at — because the thing you
 * most often want from a family tree is the person you had open five minutes
 * ago, and their name is the one thing you should not have to remember.
 *
 * Three judgements live here:
 *
 *  - *Ids, never names.* A name stored today is a name that goes stale the
 *    moment somebody corrects a spelling. The list is resolved against the tree
 *    at the moment it is shown, which is also what silently drops anyone a
 *    collaborator has since removed.
 *  - *Per tree.* A person id means nothing in another tree, so each tree gets
 *    its own key. A shared one would offer you strangers.
 *  - *Storage may simply refuse.* A private window, a site with storage blocked,
 *    a full disk: reading or writing throws, and on some browsers merely naming
 *    `localStorage` throws. This list hangs off the selection — the most-used
 *    path in the editor — so every one of those degrades to no recents. Nothing
 *    here may take the editor down.
 */

/** How many the empty box offers, and how many are kept. */
export const RECENT_LIMIT = 5

/** One tree's list. */
export function recentKey(treeId: string): string {
  return `family-roots.recent.${treeId}`
}

/** What the list becomes when someone is viewed: newest first, deduplicated, capped. */
export function withRecent(ids: readonly string[], personId: string, limit = RECENT_LIMIT): string[] {
  return [personId, ...ids.filter((id) => id !== personId)].slice(0, limit)
}

export interface RecentStore {
  read(treeId: string): string[]
  /** Records a view and hands back the list it produced, so the caller never re-reads. */
  remember(treeId: string, personId: string): string[]
}

/**
 * `storage` is a function rather than a value so that naming `localStorage` is
 * deferred to the first call — importing this module under `node --test`, where
 * there is no such global, must not be what explodes.
 */
export function localRecentStore(storage: () => Storage | null = defaultStorage): RecentStore {
  const read = (treeId: string): string[] => {
    try {
      const raw = storage()?.getItem(recentKey(treeId))
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter((id): id is string => typeof id === 'string').slice(0, RECENT_LIMIT)
    } catch {
      return []
    }
  }

  return {
    read,
    remember(treeId, personId) {
      const before = read(treeId)
      const after = withRecent(before, personId)
      // Nothing to write when the list did not move. A collaborator dragging a
      // node re-renders this editor many times a second; the guard is what keeps
      // that from becoming a write per frame.
      if (after.length === before.length && after.every((id, i) => id === before[i])) return before
      try {
        storage()?.setItem(recentKey(treeId), JSON.stringify(after))
      } catch {
        // Stored or not, the list this viewer sees for the rest of the session
        // is the same one. Only its survival past a reload is lost.
      }
      return after
    },
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
