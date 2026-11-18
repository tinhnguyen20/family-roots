/**
 * The photo loader: one per open editor, asked by every portrait slot in it.
 *
 * Sign-in is a bearer header, which an image tag cannot send, so a photo is
 * fetched as bytes with the member's credentials and shown from an object URL
 * (docs/specs/person-photos.md, "Loading photos in the client"). This module
 * owns that, so a slot only ever asks "is it here yet?":
 *
 *  - each address is fetched once however many slots ask for it, and the result
 *    is kept for the life of the editor;
 *  - no more than MAX_PHOTO_FETCHES run at once, so opening a tree of hundreds
 *    of people never queues hundreds of requests ahead of everything else;
 *  - a photo that will not load is not asked for again, and its slot keeps the
 *    initial;
 *  - closing it lets every object URL go.
 *
 * It is handed addresses that photoAddressFor has already let through; it does
 * not check them again. The fetch it is given must use the browser's HTTP cache
 * (apiFetchBlob does), which is what makes a photo seen yesterday free today.
 *
 * Plain TypeScript: no React. The editor provides it through context
 * (./PortraitSlot).
 */

/** How many photo reads may be in flight at once. */
export const MAX_PHOTO_FETCHES = 6

export interface PhotoLoaderDeps {
  /** The bytes at a photo address, read with the member's credentials. */
  fetchBlob: (address: string) => Promise<Blob>
  createObjectURL?: (blob: Blob) => string
  revokeObjectURL?: (url: string) => void
}

export interface PhotoLoader {
  /** Start fetching this address if nothing has asked for it before. */
  load(address: string): void
  /** What an image can show for this address, or null until it has arrived (and for good if it failed). */
  peek(address: string): string | null
  /** Every photo that has arrived, by address. A new map each time one does, so it can be a snapshot. */
  loaded(): ReadonlyMap<string, string>
  /** Called whenever a photo arrives. Answers the function that stops it. */
  subscribe(listener: () => void): () => void
  /** The editor has closed: let every object URL go, and drop whatever arrives after. */
  close(): void
}

export function createPhotoLoader(deps: PhotoLoaderDeps): PhotoLoader {
  const createObjectURL = deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob))
  const revokeObjectURL = deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url))
  const asked = new Set<string>()
  const waiting: string[] = []
  let running = 0
  let shown = new Map<string, string>()
  const listeners = new Set<() => void>()
  let closed = false

  const next = () => {
    while (!closed && running < MAX_PHOTO_FETCHES && waiting.length > 0) {
      const address = waiting.shift()!
      running++
      deps
        .fetchBlob(address)
        .then((blob) => {
          // The editor closed while this was on its way: nobody is left to show it.
          if (closed) return
          shown = new Map(shown).set(address, createObjectURL(blob))
          for (const listener of [...listeners]) listener()
        })
        // A photo that will not load is simply not there: its slot keeps the initial.
        .catch(() => {})
        .finally(() => {
          running--
          next()
        })
    }
  }

  return {
    load(address) {
      if (closed || asked.has(address)) return
      asked.add(address)
      waiting.push(address)
      next()
    },
    peek: (address) => shown.get(address) ?? null,
    loaded: () => shown,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    close() {
      closed = true
      waiting.length = 0
      listeners.clear()
      for (const url of shown.values()) revokeObjectURL(url)
      shown = new Map()
    },
  }
}
