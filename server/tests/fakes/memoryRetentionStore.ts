import type { RetentionStore } from '../../src/workers/retention.js'

export interface MemoryEvent {
  id: string
  status: 'PENDING' | 'PROCESSED' | 'FAILED'
  createdAt: Date
  /** Photo ids its payload or snapshot names. */
  names?: string[]
}

export interface MemoryPhoto {
  id: string
  createdAt: Date
  /** Whether a person shows it now. */
  shown?: boolean
}

export interface MemoryRetentionStore extends RetentionStore {
  events: MemoryEvent[]
  photos: MemoryPhoto[]
  /** Store calls in order, by name. */
  calls: string[]
  /** Make the named call throw. */
  failing: Set<string>
}

/** Retention's store over two arrays, applying the same rules as the SQL. */
export function createMemoryRetentionStore(
  events: MemoryEvent[] = [],
  photos: MemoryPhoto[] = [],
): MemoryRetentionStore {
  const prunableEvent = (e: MemoryEvent, cutoff: Date) => e.status === 'PROCESSED' && e.createdAt < cutoff
  const prunablePhoto = (p: MemoryPhoto, cutoff: Date) =>
    p.createdAt < cutoff &&
    !p.shown &&
    !store.events.some((e) => !prunableEvent(e, cutoff) && e.names?.includes(p.id))

  const track = (name: string) => {
    store.calls.push(name)
    if (store.failing.has(name)) throw new Error(`${name} failed`)
  }

  const store: MemoryRetentionStore = {
    events,
    photos,
    calls: [],
    failing: new Set(),
    async pruneEvents(cutoff) {
      track('pruneEvents')
      const before = store.events.length
      store.events = store.events.filter((e) => !prunableEvent(e, cutoff))
      return before - store.events.length
    },
    async prunePhotos(cutoff) {
      track('prunePhotos')
      const before = store.photos.length
      store.photos = store.photos.filter((p) => !prunablePhoto(p, cutoff))
      return before - store.photos.length
    },
    async countEvents(cutoff) {
      track('countEvents')
      return store.events.filter((e) => prunableEvent(e, cutoff)).length
    },
    async countPhotos(cutoff) {
      track('countPhotos')
      return store.photos.filter((p) => prunablePhoto(p, cutoff)).length
    },
  }
  return store
}
