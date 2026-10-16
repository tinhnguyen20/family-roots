/** One line of text, as measured against the room it has. */
export interface Fit {
  /** How wide the text wants to be at `base`, in px. */
  content: number
  /** How much room the line has, in px. */
  available: number
  /** The size the line is designed at, in px. */
  base: number
  /** The size below which shrinking stops buying anything, in px. */
  min: number
}

/**
 * The size to set a line at so its text fits the room it has.
 *
 * A person's node is a fixed width, and a name that overruns it used to trail
 * off into an ellipsis — which is the one thing a family tree must not do to a
 * name. So a long name is set smaller instead, in proportion to how far over it
 * ran: the node stays the size the canvas was laid out for, and the name stays
 * whole.
 *
 * Not below `min`, though. Past that the name is unreadable rather than merely
 * small, and the ellipsis is the better failure — with the full name still on
 * the node's tooltip and in the panel.
 *
 * An unmeasured line (`available` 0, before the node has been laid out) keeps
 * its designed size rather than collapsing to the floor for a frame.
 */
export function fittedFontSize({ content, available, base, min }: Fit): number {
  if (available <= 0 || content <= available) return base
  return Math.max(min, Math.floor((base * available) / content))
}
