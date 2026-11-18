/**
 * Leaving a tree from the list of trees, one stage at a time.
 *
 * Leaving takes away only this person's own way in: the tree, its people and
 * everyone else's access stay as they were, and a new invite link brings them
 * back. So it asks for less than deleting does: no name typed back, but still
 * never one press, and never a tree the button chose on its own.
 *
 *   idle  ──press──▶  picking  ──press, a tree chosen──▶  leaving
 *                        ▲ │                                 │
 *                        │ └──choose a tree──┘               │
 *                        └──── the leave came back refused ──┘
 *
 * Nothing here takes anyone out of anything: `Dashboard` makes the request and
 * reports back with `leaveFailed`. Backing out is `LEAVE_IDLE`. Every transition
 * refuses from the wrong stage and hands the flow back untouched. Whether this
 * person may leave a tree at all is `./permissions`, not here.
 *
 * Pure, so it can be tested without rendering anything.
 */

export type LeaveFlow =
  | { stage: 'idle' }
  | { stage: 'picking'; treeId: string | null }
  | { stage: 'leaving'; treeId: string }

export const LEAVE_IDLE: LeaveFlow = { stage: 'idle' }

/**
 * The leave button, the same button at every stage. One press arms the picker;
 * a second, once a tree is chosen, leaves it. A press with nothing chosen stays
 * armed rather than leaving whichever tree happens to be first.
 */
export function pressLeave(flow: LeaveFlow): LeaveFlow {
  if (flow.stage === 'idle') return { stage: 'picking', treeId: null }
  if (flow.stage === 'picking' && flow.treeId !== null) return { stage: 'leaving', treeId: flow.treeId }
  return flow
}

/** A tree row, pressed while the picker is armed. Pressing the chosen one again unpicks it. */
export function chooseToLeave(flow: LeaveFlow, treeId: string): LeaveFlow {
  if (flow.stage !== 'picking') return flow
  return { stage: 'picking', treeId: flow.treeId === treeId ? null : treeId }
}

/**
 * The leave came back refused. Back to `picking` with the tree still chosen, so
 * trying again is one press. A reply about any other tree, or one landing after
 * the person walked away, changes nothing.
 */
export function leaveFailed(flow: LeaveFlow, treeId: string): LeaveFlow {
  if (flow.stage !== 'leaving' || flow.treeId !== treeId) return flow
  return { stage: 'picking', treeId }
}

/** The tree the flow is pointed at, or null. */
export function treeToLeave(flow: LeaveFlow): string | null {
  return flow.stage === 'idle' ? null : flow.treeId
}
