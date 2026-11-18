import { SWITCHES_OFF, type ViewSwitches } from './familyView'

/**
 * Whether this viewer has the family view's Grandparents and Partners switches on.
 *
 * A personal display preference, not tree data, kept the way ./guidesVisibility
 * keeps the grid: never applied, never sent, one key for every tree, and a
 * storage that refuses (a private window, blocked site data) reads as both off
 * rather than taking the editor down.
 */

const KEY = 'family-roots.familyViewSwitches'

export interface FamilyViewSwitchesStore {
  read(): ViewSwitches
  write(switches: ViewSwitches): void
}

/**
 * `storage` is a function so that naming `localStorage` waits for the first call:
 * importing this under `node --test`, where there is no such global, must not throw.
 */
export function localFamilyViewSwitchesStore(storage: () => Storage | null = defaultStorage): FamilyViewSwitchesStore {
  return {
    read() {
      try {
        const raw: unknown = JSON.parse(storage()?.getItem(KEY) ?? 'null')
        if (!raw || typeof raw !== 'object') return SWITCHES_OFF
        const saved = raw as Partial<Record<keyof ViewSwitches, unknown>>
        return { grandparents: saved.grandparents === true, partners: saved.partners === true }
      } catch {
        return SWITCHES_OFF
      }
    },
    write(switches) {
      try {
        storage()?.setItem(KEY, JSON.stringify(switches))
      } catch {
        // Not remembered past this page, but the switch this viewer just pressed still holds.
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
