/**
 * Deleting a whole tree, one stage at a time.
 *
 * Every person in a tree, every relationship between them and every collaborator's
 * access goes with it, so the flow is deliberately three deliberate acts rather
 * than one button:
 *
 *   idle  ──press──▶  picking  ──press──▶  confirming  ──type the name──▶  deleting
 *                        ▲ │                    │                             │
 *                        │ └──choose a tree─────┘                             │
 *                        └──────────── the delete came back refused ──────────┘
 *
 * Nothing here deletes anything or knows how to: it answers which stage the
 * dashboard is in and whether the name typed back authorises the request. The
 * `deleting` stage is the flow's own, not the network's — `Dashboard` is what
 * calls `deleteTree`, and reports back with `deleteFailed`.
 *
 * Backing out is `IDLE` — there is no `cancel`, because nothing is carried out
 * of a stage that is abandoned.
 *
 * Every transition refuses from the wrong stage and hands the flow back
 * untouched, so an out-of-order call is a no-op rather than a stage pointed at a
 * tree nobody chose. Whether this person may delete the tree at all is
 * `./permissions`, not here.
 *
 * Pure, so it can be tested without rendering anything.
 */

export type DeleteFlow =
  | { stage: 'idle' }
  | { stage: 'picking'; treeId: string | null }
  | { stage: 'confirming'; treeId: string; typed: string }
  | { stage: 'deleting'; treeId: string }

export const IDLE: DeleteFlow = { stage: 'idle' }

/**
 * The delete button, which is the same button at every stage.
 *
 * One press arms the picker; a second press, once a tree is chosen, asks for the
 * name. A press with nothing chosen stays armed — the button never picks a tree
 * on the person's behalf, because the tree it would pick is whichever happened
 * to be first.
 */
export function pressButton(flow: DeleteFlow): DeleteFlow {
  if (flow.stage === 'idle') return { stage: 'picking', treeId: null }
  if (flow.stage === 'picking' && flow.treeId !== null) {
    return { stage: 'confirming', treeId: flow.treeId, typed: '' }
  }
  return flow
}

/**
 * A tree row, clicked while the picker is armed. Clicking the chosen tree again
 * unpicks it rather than being a no-op: the same click that armed a row is how
 * you disarm it, so nothing here is a one-way door.
 */
export function choose(flow: DeleteFlow, treeId: string): DeleteFlow {
  if (flow.stage !== 'picking') return flow
  return { stage: 'picking', treeId: flow.treeId === treeId ? null : treeId }
}

/** The confirmation box, keystroke by keystroke. */
export function typeName(flow: DeleteFlow, typed: string): DeleteFlow {
  if (flow.stage !== 'confirming') return flow
  return { ...flow, typed }
}

/**
 * Does what has been typed authorise deleting a tree called `name`?
 *
 * Trimmed on both sides — a space off a paste or a phone keyboard is not a
 * different answer — but otherwise exact, case included. The typing is the
 * friction this stage exists for, so a match that is easier to hit by accident
 * than the name itself would defeat it.
 *
 * A tree named only whitespace still cannot be confirmed by an empty box: both
 * sides trim to nothing, and the box opens empty, so that would authorise a
 * delete nobody typed anything for.
 */
export function confirms(flow: DeleteFlow, name: string): boolean {
  if (flow.stage !== 'confirming') return false
  const typed = flow.typed.trim()
  if (typed.length === 0) return false
  return typed === name.trim()
}

/**
 * The confirmed delete, going out. A stage of its own so the button can be held
 * shut while the request is in flight rather than sending a second one.
 *
 * Refuses to start from anywhere but `confirming`, so the caller cannot skip the
 * typing by calling this directly.
 */
export function startDeleting(flow: DeleteFlow): DeleteFlow {
  if (flow.stage !== 'confirming') return flow
  return { stage: 'deleting', treeId: flow.treeId }
}

/**
 * The delete came back refused — a role the server would not accept, a tree
 * already gone, a dropped connection.
 *
 * Drops back to `picking` with the tree still chosen: retrying is one press
 * away, but the typed name goes with the stage, so the destructive press is
 * never repeated on the strength of a confirmation that already failed.
 *
 * Names the tree it is reporting on, and speaks for no other. A reply can land
 * after the person stopped waiting for it, or after they lined a different tree
 * up; against anything but a flow still deleting `treeId` it is a no-op rather
 * than a picker re-armed behind them.
 */
export function deleteFailed(flow: DeleteFlow, treeId: string): DeleteFlow {
  if (flow.stage !== 'deleting' || flow.treeId !== treeId) return flow
  return { stage: 'picking', treeId: flow.treeId }
}

/**
 * Which tree the flow is pointed at, or null if it is pointed at none. One
 * question for every stage, so nothing outside this module branches on `stage`
 * just to find out which row to mark.
 */
export function armedTree(flow: DeleteFlow): string | null {
  return flow.stage === 'idle' ? null : flow.treeId
}
