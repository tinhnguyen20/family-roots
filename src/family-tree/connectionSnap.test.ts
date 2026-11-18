/**
 * Connection snap tests: where a dragged person is pulled so the lines drawn to
 * them run straight.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Junction } from './anchors'
import { snapToConnections, type Box } from './connectionSnap'
import { NODE_H, NODE_W, type RelationEdge } from './types'

const T = 24
const box = (id: string, x: number, y: number): Box => ({ id, position: { x, y } })
const parent = (from: string, to: string): RelationEdge => ({ id: `${from}>${to}`, from, to, kind: 'parent' })
const married = (from: string, to: string): RelationEdge => ({
  id: `${from}+${to}`,
  from,
  to,
  kind: 'union',
  unionKind: 'marriage',
})

test('a lone parent snaps straight above their child', () => {
  const boxes = [box('p', 0, 0), box('c', 300, 200)]
  const at = snapToConnections('p', { x: 290, y: 10 }, boxes, [parent('p', 'c')], [], T)
  assert.deepEqual(at, { x: 300, y: 10 })
})

test('a child snaps straight below their lone parent', () => {
  const boxes = [box('p', 100, 0), box('c', 0, 200)]
  const at = snapToConnections('c', { x: 115, y: 200 }, boxes, [parent('p', 'c')], [], T)
  assert.equal(at.x, 100)
})

test('nothing moves when no straight spot is within the threshold', () => {
  const boxes = [box('p', 100, 0), box('c', 0, 200)]
  const at = snapToConnections('c', { x: 100 + T + 1, y: 203 }, boxes, [parent('p', 'c')], [], T)
  assert.deepEqual(at, { x: 100 + T + 1, y: 203 })
})

test('the nearest of several children wins', () => {
  const boxes = [box('p', 0, 0), box('a', 100, 200), box('b', 120, 200)]
  const edges = [parent('p', 'a'), parent('p', 'b')]
  assert.equal(snapToConnections('p', { x: 114, y: 0 }, boxes, edges, [], T).x, 120)
})

test('a child of a couple snaps under their marker, not under either parent', () => {
  // Marker centre x is midway between the two parents' centres.
  const boxes = [box('m', 0, 0), box('f', 200, 0), box('c', 500, 200)]
  const edges = [married('f', 'm'), parent('m', 'c'), parent('f', 'c')]
  const junctions: Junction[] = [{ id: 'j', members: ['f', 'm'], children: ['c'], unionKind: 'marriage' }]
  assert.equal(snapToConnections('c', { x: 110, y: 200 }, boxes, edges, junctions, T).x, 100)
  // Under one parent is no longer a straight line, so it is not a target.
  assert.equal(snapToConnections('c', { x: 5, y: 200 }, boxes, edges, junctions, T).x, 5)
})

test('half of a couple snaps to where their marker sits over a child', () => {
  // Partner centre at 70, child centre at 170: the marker is over the child once
  // the dragged parent's centre reaches 270, i.e. top-left x 200.
  const boxes = [box('m', 0, 0), box('f', 999, 0), box('c', 100, 200)]
  const edges = [married('f', 'm'), parent('m', 'c'), parent('f', 'c')]
  const junctions: Junction[] = [{ id: 'j', members: ['f', 'm'], children: ['c'], unionKind: 'marriage' }]
  assert.equal(snapToConnections('f', { x: 210, y: 0 }, boxes, edges, junctions, T).x, 200)
})

test('a partner snaps level with the other partner', () => {
  const boxes = [box('a', 0, 100), box('b', 300, 0)]
  const at = snapToConnections('b', { x: 300, y: 112 }, boxes, [married('a', 'b')], [], T)
  assert.deepEqual(at, { x: 300, y: 100 })
})

test('a remarried partner does not level up: their line is an elbow either way', () => {
  const boxes = [box('a', 0, 100), box('b', 300, 0), box('c', 600, 100)]
  const edges = [married('a', 'b'), married('b', 'c')]
  const junctions: Junction[] = [
    { id: 'j1', members: ['a', 'b'], children: [], unionKind: 'marriage' },
    { id: 'j2', members: ['b', 'c'], children: [], unionKind: 'marriage' },
  ]
  assert.equal(snapToConnections('b', { x: 300, y: 112 }, boxes, edges, junctions, T).y, 112)
})

test('a partner row and a grid line compete on distance', () => {
  const boxes = [box('a', 0, 100), box('b', 300, 0)]
  const partnerCentre = 100 + NODE_H / 2
  const gridLine = partnerCentre + 20
  // Centre 3 from the grid line, 17 from the partner: the grid wins.
  const at = snapToConnections('b', { x: 300, y: gridLine - 3 - NODE_H / 2 }, boxes, [married('a', 'b')], [], T, [gridLine])
  assert.equal(at.y, gridLine - NODE_H / 2)
})

test('measured sizes are used for centres when React Flow has them', () => {
  const wide: Box = { id: 'p', position: { x: 0, y: 0 }, measured: { width: NODE_W * 2, height: NODE_H } }
  const boxes = [wide, box('c', 0, 200)]
  // Parent centre at NODE_W; child top-left that centres there is NODE_W / 2.
  assert.equal(snapToConnections('c', { x: NODE_W / 2 + 10, y: 200 }, boxes, [parent('p', 'c')], [], T).x, NODE_W / 2)
})
