/**
 * Whether this viewer has the generation guide lines turned on.
 *
 * A personal display preference, not tree data: it is never applied, never sent, and
 * nobody sharing the tree sees it. One key for every tree, unlike ./recentPeople's
 * per-tree list — which person is remembered matters per tree, but whether the grid is
 * on is the same choice wherever this viewer looks.
 *
 * Storage may simply refuse (a private window, a site with storage blocked, a full
 * disk), the same as ./recentPeople: reading or writing throws, and on some browsers
 * merely naming `localStorage` throws. Every read/write is guarded, and a refusal
 * degrades to "hidden" rather than taking the editor down.
 */

const KEY = 'family-roots.showGenerationGuides'

export interface GuidesVisibilityStore {
  read(): boolean
  write(visible: boolean): void
}

/**
 * `storage` is a function rather than a value so that naming `localStorage` is
 * deferred to the first call — importing this module under `node --test`, where there
 * is no such global, must not be what explodes.
 */
export function localGuidesVisibilityStore(storage: () => Storage | null = defaultStorage): GuidesVisibilityStore {
  return {
    read() {
      try {
        return storage()?.getItem(KEY) === 'true'
      } catch {
        return false
      }
    },
    write(visible) {
      try {
        storage()?.setItem(KEY, String(visible))
      } catch {
        // Not remembered past this session, but the toggle this viewer just made still holds.
      }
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
