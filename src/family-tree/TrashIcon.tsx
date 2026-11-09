/**
 * A bin, drawn: the one icon in the app that is not a glyph in the text.
 *
 * Everything else here is a character (＋ ✕ ‹ ›), but the only character for a
 * bin is an emoji, and an emoji arrives in the platform's own colours rather
 * than in ink. So it is a pen line instead — a lid that does not quite sit
 * level, a can a little narrower at the foot — stroked in currentColor, so it
 * takes the red of whatever control it is drawn on. Sized in em, like the
 * glyphs it stands among.
 */
export function TrashIcon() {
  return (
    <svg
      className="ft-trash-icon"
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.9 6.7c3.4-.4 12.6-.5 16.3-.1" />
      <path d="M9.3 6.4c-.2-1.2-.1-2.3.4-2.6.9-.4 3.8-.5 4.7-.1.5.3.6 1.4.4 2.5" />
      <path d="M5.8 7.2l1.2 12c.1.9.8 1.5 1.7 1.5h6.6c.9 0 1.6-.6 1.7-1.5l1.2-12.1" />
      <path d="M10 10.5l.3 6.8M14.1 10.4l-.3 6.9" />
    </svg>
  )
}
