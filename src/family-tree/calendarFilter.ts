import type { CalendarFilter } from './calendar'

/**
 * Which of Living and Everyone this viewer last chose in a tree's Calendar
 * view, kept on this device.
 *
 * Like ./recentPeople and ./guidesVisibility, it is a personal way of looking
 * and not tree data: never applied, never sent, and nobody sharing the tree
 * sees it. Per tree, like the recent people and unlike the guides: a family
 * that keeps its anniversaries may want Everyone in one tree and only the
 * birthdays to celebrate in another.
 *
 * Living is the choice the first time a tree's view is opened here, and
 * whenever what was stored cannot be read. Storage may simply refuse (a private
 * window, a site with storage blocked, a full disk): reading or writing throws,
 * and on some browsers merely naming `localStorage` throws. Every read and
 * write is guarded, and a refusal costs only the choice surviving a reload.
 */

export interface CalendarFilterStore {
  read(treeId: string): CalendarFilter
  write(treeId: string, filter: CalendarFilter): void
}

/** One tree's choice. */
export function calendarFilterKey(treeId: string): string {
  return `family-roots.calendarFilter.${treeId}`
}

/**
 * `storage` is a function rather than a value so that naming `localStorage` is
 * deferred to the first call — importing this module under `node --test`, where
 * there is no such global, must not be what explodes.
 */
export function localCalendarFilterStore(storage: () => Storage | null = defaultStorage): CalendarFilterStore {
  return {
    read(treeId) {
      try {
        // Anything but the one other choice is Living, a value from some later
        // or earlier version of this file included.
        return storage()?.getItem(calendarFilterKey(treeId)) === 'everyone' ? 'everyone' : 'living'
      } catch {
        return 'living'
      }
    },
    write(treeId, filter) {
      try {
        storage()?.setItem(calendarFilterKey(treeId), filter)
      } catch {
        // Not remembered past this visit, but the choice just made still holds.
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
