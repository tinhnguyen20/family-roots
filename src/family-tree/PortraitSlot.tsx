import { useEffect, useState, type ReactNode } from 'react'
import { apiFetchBlob } from '../auth/api'
import { createPhotoLoader, type PhotoLoader } from './photoLoader'
import { PhotoLoaderContext, usePhoto } from './usePhotos'

/**
 * A person's portrait slot, and the photo loader every slot in an editor shares.
 *
 * The slot is the hatched square holding the person's initial, as it has always
 * been, until their photo has arrived and been decoded; then the photo, cropped
 * to fill it. If the photo never comes the initial stays. Either way it is the
 * same size, so nothing on the canvas moves when a face arrives.
 *
 * Nothing but the loader's own object URL is ever put in an image's source: the
 * person's photo field is asked of photoAddressFor first, and anything it does not
 * recognise (a full URL out of the shared document, another tree's photo) is no
 * photo at all.
 */

/**
 * The editor's one photo loader, for as long as the editor is open. Closing the
 * editor lets go of every photo it fetched.
 *
 * Made in an effect rather than during render so that each mount owns the one it
 * closes; until it exists every slot simply shows its initial.
 */
export function PhotoLoaderProvider({ children }: { children: ReactNode }) {
  const [loader, setLoader] = useState<PhotoLoader | null>(null)
  useEffect(() => {
    const made = createPhotoLoader({ fetchBlob: (address) => apiFetchBlob(address) })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the loader is made here so this mount owns what cleanup closes
    setLoader(made)
    return () => made.close()
  }, [])
  return <PhotoLoaderContext.Provider value={loader}>{children}</PhotoLoaderContext.Provider>
}

function initialOf(name: string) {
  return (name || '?').trim()[0] || '?'
}

interface PortraitProps {
  name: string
  /** The box's own class: its size, shape and outline. */
  className: string
  /**
   * In the entry the photo is the person, so it is named; beside a name already
   * written out it is decorative.
   */
  named?: boolean
  /** Whether the initial is drawn while there is no photo. The rows of names leave it out, as they always have. */
  initial?: boolean
}

/**
 * A portrait slot handed a photo that has already been fetched, or nothing. For
 * a component that must not fetch, such as a person's box on the canvas.
 */
export function Portrait({
  src,
  name,
  className,
  named = false,
  initial = true,
}: PortraitProps & { src: string | null }) {
  // Which source has finished decoding. A source that has not, or never will,
  // leaves the initial showing.
  const [decoded, setDecoded] = useState<string | null>(null)
  const shown = src !== null && decoded === src

  return (
    // A span, not a div: it sits inside buttons (a box on the canvas, a row of
    // search answers), which may hold only phrasing content. Beside a name
    // already written out it says nothing at all, its initial included.
    <span
      className={`${className} ft-portrait${shown ? ' ft-portrait--photo' : ''}`}
      data-portrait={shown ? 'photo' : 'initial'}
      aria-hidden={named ? undefined : true}
    >
      {!shown && initial && initialOf(name)}
      {src !== null && (
        <img
          className="ft-portrait-img"
          src={src}
          alt={named ? name : ''}
          draggable={false}
          hidden={!shown}
          onLoad={() => setDecoded(src)}
        />
      )}
    </span>
  )
}

/**
 * A portrait slot for a person's raw photo field in the tree being viewed: it
 * asks the editor's loader for the photo, and shows the initial until it comes.
 */
export function PortraitSlot({ photoUrl, treeId, ...rest }: PortraitProps & { photoUrl: string; treeId: string }) {
  return <Portrait src={usePhoto(photoUrl, treeId)} {...rest} />
}
