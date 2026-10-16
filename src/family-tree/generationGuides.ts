import type { FamilyGraph } from './familyGraph'
import { RANK_SEP, autoLayout } from './layout'
import { NODE_H } from './types'
import type { PersonNode } from './types'

/**
 * Horizontal background lines that mark each generation of a tree, with a fixed pixel
 * gap between them — a grid to align and snap to, not a reading of where people
 * currently happen to sit (see ./layout, which is the latter: it lays a tree out fresh
 * every time it runs, and never holds a line still for a drag to land on).
 */

/**
 * How far apart two generations' lines sit, in flow-space pixels. The one setting to
 * edit for a wider or narrower grid.
 *
 * Only every line but the first is spaced by this — see `guideLinesOf` — so a value
 * that doesn't match how far apart a tree's generations actually are drifts further
 * from the real rows with every generation, and can miss the deepest one by a wide
 * margin. `NODE_H + 2 * RANK_SEP + 1` is not arbitrary: it is the exact gap
 * `autoLayout`'s dagre pass produces between one generation's row and the next (a
 * rank-separation either side of the union-anchor rank between them, the anchor
 * rank's own 1px, and a full person row) — matching it means the grid's lines land
 * on every row of a freshly auto-laid-out tree with zero drift, leaves included.
 * Widening it beyond that trades that alignment for an airier-looking grid: a tree
 * that has since been dragged around by hand has no single "correct" value to match
 * anyway.
 */
export const GENERATION_GAP = NODE_H + 2 * RANK_SEP + 1

/** How close a dragged node's center has to get to a line before it snaps onto it. */
export const SNAP_THRESHOLD = 24

export interface GuideLine {
  generation: number
  /** The line's y in flow space — where a node centered on it would have its middle. */
  y: number
}

/**
 * Every person's generation, as a row index counted down from the shallowest person
 * in the tree (0).
 *
 * This walks `autoLayout`'s actual dagre ranks rather than re-deriving generation from
 * `parentsOf` alone: a person with no recorded parents who co-parents with someone
 * deeper in the tree is pulled onto that partner's row by dagre (it minimises total
 * rank slack, so a node with nothing constraining it from above is pushed as deep as
 * its tightest edge allows) — and that pull propagates to the rest of their family
 * through every other union they're in. An ancestor-chain-only walk misses that pull
 * entirely, undercounts the true row for everyone downstream of it, and — when that
 * undercount lands on what would otherwise be the deepest generation — leaves the
 * bottom of the tree with no line at all, since nothing is left labelled with the
 * generation number the grid needs. Reading dagre's own ranks instead means this can
 * never drift from what `autoLayout` actually draws.
 *
 * Purely structural, like the rows `autoLayout` assigns: nobody's current x/y decides a
 * row, so a person dragged away from theirs doesn't change anyone's generation. (Where
 * people stand does decide the order of siblings along a row — see ./layout — but only
 * `y` is read here.)
 */
export function generationsOf(graph: FamilyGraph): Map<string, number> {
  const placed = autoLayout(graph)
  const generations = new Map<string, number>()

  const ys = Object.values(placed).map((point) => point.y)
  if (ys.length === 0) return generations

  const topY = Math.min(...ys)
  for (const [id, point] of Object.entries(placed)) {
    generations.set(id, Math.round((point.y - topY) / GENERATION_GAP))
  }
  return generations
}

/**
 * One line per generation that has at least one person in it, spaced by a fixed
 * `GENERATION_GAP` rather than averaged per generation — every line but the first is
 * pure arithmetic off it, so the grid stays a grid however people have been dragged
 * around within their row.
 *
 * The anchor is the topmost (min-y) generation-0 person's vertical center. Computed
 * from the tree's committed positions, not a live drag frame — see Editor.tsx's
 * `onNodesChange`, which only ever calls this with `personNodes`, and that only
 * changes on commit.
 */
export function guideLinesOf(people: PersonNode[], generations: Map<string, number>): GuideLine[] {
  const anchor = gridAnchorOf(people, generations)
  if (anchor === null) return []

  const present = new Set<number>()
  for (const person of people) {
    const generation = generations.get(person.id)
    if (generation !== undefined) present.add(generation)
  }

  return [...present].sort((a, b) => a - b).map((generation) => ({
    generation,
    y: anchor + generation * GENERATION_GAP,
  }))
}

/**
 * The grid line `step` rows from the one nearest to `centerY` — the row above (-1) or
 * below (1) wherever somebody is standing. ./TreeSession asks this for the row a new
 * parent or child belongs on.
 *
 * The grid is carried past either end of the tree, so there is always an answer: a parent
 * for someone on the first line lands one gap above it, which is where that generation's
 * line will be drawn once they exist.
 *
 * The row is read off where the person stands, not off `generations`. Someone left a
 * little off their line is nearest to it still, so a stray drag changes nothing; someone
 * moved further than half a gap is taken to be in the row they were moved to. Reading it
 * off the tree's shape instead puts a child *above* a parent who is free-standing (dagre
 * ranks them 0 wherever they were put) or who was dragged down the canvas.
 *
 * Null for a tree with nobody in generation 0, which is a tree with nobody in it.
 */
export function neighbouringLineY(
  people: PersonNode[],
  generations: Map<string, number>,
  centerY: number,
  step: number,
): number | null {
  const anchor = gridAnchorOf(people, generations)
  if (anchor === null) return null
  const row = Math.round((centerY - anchor) / GENERATION_GAP)
  return anchor + (row + step) * GENERATION_GAP
}

/** The first line's y: the topmost (min-y) generation-0 person's vertical center. */
function gridAnchorOf(people: PersonNode[], generations: Map<string, number>): number | null {
  let topGenerationZeroY: number | null = null
  for (const person of people) {
    if (generations.get(person.id) !== 0) continue
    if (topGenerationZeroY === null || person.y < topGenerationZeroY) topGenerationZeroY = person.y
  }
  return topGenerationZeroY === null ? null : topGenerationZeroY + NODE_H / 2
}

/**
 * A dragged node's candidate top-left `y`, pulled onto the nearest line's center once
 * it gets within `threshold` of it. Unchanged when no line is close enough, or there
 * are no lines at all.
 */
export function snapY(y: number, lines: GuideLine[], threshold: number): number {
  const center = y + NODE_H / 2
  let nearest: GuideLine | null = null
  let nearestDistance = Infinity

  for (const line of lines) {
    const distance = Math.abs(center - line.y)
    if (distance < nearestDistance) {
      nearest = line
      nearestDistance = distance
    }
  }

  if (!nearest || nearestDistance > threshold) return y
  return nearest.y - NODE_H / 2
}
