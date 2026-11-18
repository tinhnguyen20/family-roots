import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import Cropper, { type Area, type Point } from 'react-easy-crop'
import { DID_NOT_GO_THROUGH } from '../auth/emailForm'
import { zoomBounds, zoomForKey } from './photoCrop'
import { encodeCrop, type OpenedPicture } from './photoPicture'
import { pressKey, pressable } from './pressable'

interface PhotoCropDialogProps {
  /** Whose photo this is, for the dialog's title. */
  name: string
  picture: OpenedPicture
  /** Saves the cropped square; answers whether it worked. */
  onUse: (photo: Blob) => Promise<boolean>
  /** Why the last save failed, as the session words it. */
  failure: string | null
  /** Closes it, after a save or a cancel. */
  onClose: () => void
}

/**
 * The crop: the chosen picture under a square frame, moved and zoomed until
 * the right face is in it, then "use photo".
 *
 * The gestures (drag, pinch, the wheel, the arrow keys) are react-easy-crop's.
 * Everything else is this app's: the frame, the slider, + and −, the buttons,
 * the sentences and the styling. Nothing outside this file knows the library is
 * there, so it can be replaced here alone.
 *
 * Mounted is open and unmounted is closed, like the remove dialog: the photo
 * control decides. If the person goes, their entry goes, and this with it.
 */
export function PhotoCropDialog({ name, picture, onUse, failure, onClose }: PhotoCropDialogProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const area = useRef<Area | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const pressedOutside = useRef(false)
  const bounds = zoomBounds(picture)
  const who = name.trim()

  // showModal: the page behind is inert, Tab stays inside, Escape cancels.
  useLayoutEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])

  const cancel = () => {
    if (!saving) onClose()
  }

  // A ref as well as the state: two presses inside one frame both see the
  // state from before either, and "use photo" must send one photo.
  const busy = useRef(false)
  const use = async () => {
    if (busy.current || !area.current) return
    busy.current = true
    setSaving(true)
    setFailed(false)
    let saved: boolean
    try {
      saved = await onUse(await encodeCrop(picture.image, area.current))
    } catch {
      saved = false
    }
    busy.current = false
    if (saved) {
      onClose()
      return
    }
    setSaving(false)
    setFailed(true)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const next = zoomForKey(e.key, zoom, bounds)
    if (next === null) return
    e.preventDefault()
    setZoom(next)
  }

  // The frame takes the focus once the picture is under it, so the arrow keys
  // move the picture from the first press. It is drawn a frame after the
  // picture has been measured.
  const focusFrame = () => {
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>('.ft-crop-frame')?.focus({ preventScroll: true }))
  }

  return (
    <dialog
      ref={dialog}
      className="ft-crop-dialog"
      aria-labelledby="ft-crop-title"
      data-testid="photo-crop"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        e.stopPropagation()
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) cancel()
      }}
    >
      <div className="ft-crop-sheet">
        <div className="ft-crop-title" id="ft-crop-title">
          {who ? `A photo of ${who}` : 'A photo for this person'}
        </div>

        <div className="ft-crop-stage">
          <Cropper
            image={picture.url}
            crop={crop}
            zoom={zoom}
            aspect={1}
            minZoom={bounds.min}
            maxZoom={bounds.max}
            objectFit="contain"
            showGrid={false}
            zoomSpeed={0.5}
            keyboardStep={8}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => {
              area.current = pixels
            }}
            onMediaLoaded={focusFrame}
            classes={{ containerClassName: 'ft-crop-area', cropAreaClassName: 'ft-crop-frame' }}
            cropperProps={{
              'aria-label': 'the part that becomes the photo. arrow keys move the picture, plus and minus zoom',
            }}
          />
        </div>

        <label className="ft-crop-zoom">
          <span className="ft-crop-zoom-word">zoom</span>
          <input
            type="range"
            min={bounds.min}
            max={bounds.max}
            step="any"
            value={zoom}
            disabled={bounds.max <= bounds.min}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>

        <div className="ft-crop-failure" role="alert">
          {failed && !saving ? (failure ?? DID_NOT_GO_THROUGH) : ''}
        </div>

        <div className="ft-confirm-row ft-crop-actions">
          <div
            className={`ft-button ft-crop-use${saving ? ' ft-button--locked' : ''}`}
            aria-disabled={saving}
            data-testid="use-photo"
            role="button"
            tabIndex={0}
            onClick={() => void use()}
            onKeyDown={(e) => pressKey(e, () => void use())}
          >
            {saving ? 'saving…' : 'use photo'}
          </div>
          <div className="ft-link-underline" aria-disabled={saving} {...pressable(cancel)}>
            cancel
          </div>
        </div>
      </div>
    </dialog>
  )
}
