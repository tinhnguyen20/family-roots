import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import { photoAddressFor } from './photoAddress'
import type { PhotoLoader } from './photoLoader'

/**
 * The editor's photo loader, as React reaches it. PhotoLoaderProvider
 * (./PortraitSlot) makes one per open editor; outside one, or before it exists,
 * nobody has a photo and every slot shows its initial.
 */
export const PhotoLoaderContext = createContext<PhotoLoader | null>(null)

const NO_PHOTOS: ReadonlyMap<string, string> = new Map()
const quiet = () => () => {}

/**
 * Every photo the editor has fetched so far, by address, after asking for each of
 * `addresses`. A new map whenever one arrives, so a component can hand resolved
 * photos down to something that does not fetch (the canvas's person boxes).
 */
export function useLoadedPhotos(addresses: readonly string[]): ReadonlyMap<string, string> {
  const loader = useContext(PhotoLoaderContext)
  useEffect(() => {
    if (loader) for (const address of addresses) loader.load(address)
  }, [loader, addresses])
  return useSyncExternalStore(loader ? loader.subscribe : quiet, () => (loader ? loader.loaded() : NO_PHOTOS))
}

/**
 * What an image can show for this raw photo field, or null for the initial: null
 * until the photo has arrived, for good if it never does, and for anything that
 * is not a photo address in this tree.
 */
export function usePhoto(photoUrl: string, treeId: string): string | null {
  const loader = useContext(PhotoLoaderContext)
  const address = photoAddressFor(photoUrl, treeId)
  useEffect(() => {
    if (loader && address) loader.load(address)
  }, [loader, address])
  return useSyncExternalStore(loader ? loader.subscribe : quiet, () =>
    loader && address ? loader.peek(address) : null,
  )
}
