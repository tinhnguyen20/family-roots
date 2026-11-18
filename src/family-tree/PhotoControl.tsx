import { useEffect, useRef, useState } from 'react'
import { refusalSentence } from './photoCheck'
import { PhotoCropDialog } from './PhotoCropDialog'
import { openChosenPicture, type OpenedPicture } from './photoPicture'
import { photoAddressFor } from './photoAddress'
import { PortraitSlot } from './PortraitSlot'
import { pressKey } from './pressable'

interface PhotoControlProps {
  personId: string
  name: string
  photoUrl: string
  treeId: string
  /** mayChangePhoto (./permissions): an editor on anyone, anyone else on their own person. */
  mayChange: boolean
  onSetPhoto: (picture: Blob) => Promise<boolean>
  onRemovePhoto: () => void
  /** Why the last save failed, as the session words it (state.error). */
  failure: string | null
  /** Told when the crop opens and closes: the editor's keys stand down while it is open. */
  onCropChange?: (open: boolean) => void
}

/**
 * The photo in a person's entry, which is also where a photo is added, changed
 * and removed (docs/specs/person-photos.md, "The photo control in the entry").
 *
 * For someone who may not change it, the portrait slot and nothing else. For
 * someone who may: empty, it opens the device's own picker, asked for JPEG and
 * PNG only; with a photo, it offers "choose another" and "remove" in place.
 * A chosen file is checked before the crop opens, and refused in a sentence
 * here if it will not do; nothing is recorded either way until "use photo".
 */
export function PhotoControl({
  personId,
  name,
  photoUrl,
  treeId,
  mayChange,
  onSetPhoto,
  onRemovePhoto,
  failure,
  onCropChange,
}: PhotoControlProps) {
  const slot = useRef<HTMLDivElement | null>(null)
  const input = useRef<HTMLInputElement | null>(null)
  const menu = useRef<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [picture, setPicture] = useState<OpenedPicture | null>(null)
  const hasPhoto = photoAddressFor(photoUrl, treeId) !== null
  const who = name.trim() || 'this person'

  // The editor's keys stand down for as long as the crop is open, and come
  // back however it closes: a save, a cancel, or the person going.
  const cropOpen = picture !== null
  useEffect(() => {
    if (!cropOpen) return
    onCropChange?.(true)
    return () => onCropChange?.(false)
  }, [cropOpen, onCropChange])

  // The picture is let go when the crop closes, or the entry with it.
  useEffect(() => {
    if (!picture) return
    return () => URL.revokeObjectURL(picture.url)
  }, [picture])

  // Focus goes back to the slot once the crop has closed: while it is open the
  // page behind it is inert and cannot take it.
  const focusAfterCrop = useRef(false)
  useEffect(() => {
    if (picture || !focusAfterCrop.current) return
    focusAfterCrop.current = false
    slot.current?.focus()
  }, [picture])

  // The two choices take the focus as they appear, and are put away by a
  // press anywhere else, and by Escape.
  useEffect(() => {
    if (!menuOpen) return
    menu.current?.querySelector<HTMLElement>('[role="button"]')?.focus()
    const away = (e: Event) => {
      if (!slot.current?.parentElement?.contains(e.target as Node)) setMenuOpen(false)
    }
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      slot.current?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [menuOpen])

  if (!mayChange) {
    return <PortraitSlot className="ft-edit-photo" photoUrl={photoUrl} treeId={treeId} name={name} named />
  }

  const choose = () => {
    setMenuOpen(false)
    input.current?.click()
  }

  const press = () => {
    if (hasPhoto) setMenuOpen((open) => !open)
    else choose()
  }

  const remove = () => {
    setMenuOpen(false)
    setRefusal(null)
    onRemovePhoto()
    slot.current?.focus()
  }

  const chosen = async (file: File | undefined) => {
    // Cancelling the picker changes nothing.
    if (!file) return
    setMenuOpen(false)
    setRefusal(null)
    const opened = await openChosenPicture(file)
    if (opened.ok) setPicture(opened.picture)
    else setRefusal(refusalSentence(opened.reason))
  }

  const closeCrop = () => {
    focusAfterCrop.current = true
    setPicture(null)
  }

  return (
    <>
      <div className="ft-photo-control">
        <div
          ref={slot}
          className="ft-photo-slot"
          aria-label={hasPhoto ? `change or remove ${who}'s photo` : `add a photo of ${who}`}
          aria-expanded={hasPhoto ? menuOpen : undefined}
          data-testid="photo-control"
          role="button"
          tabIndex={0}
          onClick={press}
          onKeyDown={(e) => pressKey(e, press)}
        >
          <PortraitSlot className="ft-edit-photo" photoUrl={photoUrl} treeId={treeId} name={name} named />
        </div>
        {menuOpen && (
          <div className="ft-photo-menu" ref={menu}>
            <div className="ft-photo-menu-item" role="button" tabIndex={0} onClick={choose} onKeyDown={(e) => pressKey(e, choose)}>
              choose another
            </div>
            <div
              className="ft-photo-menu-item ft-photo-menu-item--remove"
              role="button"
              tabIndex={0}
              onClick={remove}
              onKeyDown={(e) => pressKey(e, remove)}
            >
              remove
            </div>
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          data-testid="photo-file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Emptied so that choosing the same file again is still a change.
            e.target.value = ''
            void chosen(file)
          }}
        />
      </div>
      {/* Said when there is something to say; an alert, so it is announced as it appears. */}
      {refusal && (
        <div className="ft-photo-refusal" role="alert">
          {refusal}
        </div>
      )}
      {picture && (
        <PhotoCropDialog
          key={`${personId}-${picture.url}`}
          name={name}
          picture={picture}
          failure={failure}
          onUse={onSetPhoto}
          onClose={closeCrop}
        />
      )}
    </>
  )
}
