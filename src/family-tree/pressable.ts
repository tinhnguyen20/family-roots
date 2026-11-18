import type { KeyboardEvent } from 'react'

/**
 * What a `div` needs before it is a button to anyone but a mouse.
 *
 * The controls in this app are `div`s wearing a class, which a pointer is happy
 * with and a keyboard cannot reach at all: no tab stop, no Enter, no Space. This
 * is the missing half — spread it onto the element in place of a bare `onClick`.
 *
 * Space is prevented as well as handled, or the page scrolls under the press.
 */
export function pressable(act: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: act,
    onKeyDown: (e: KeyboardEvent) => pressKey(e, act),
  }
}

/**
 * pressable's key half alone, for a control written out in place: one whose
 * action reads a ref, which the React Compiler's lint will not let be handed
 * to a function during render. `onKeyDown={(e) => pressKey(e, act)}`.
 */
export function pressKey(e: KeyboardEvent, act: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    act()
  }
}
