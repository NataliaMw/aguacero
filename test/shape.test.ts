import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contours } from '../src/core/contour.ts'
import { area, clampInside, crossesItself, inPolygon, outwardNormal } from '../src/core/geometry.ts'
import { propose, sillLifts, usualFall } from '../src/core/proposal.ts'
import { samplePatio, sampleStorm } from '../src/core/sample.ts'
import { calibrate, missing, parseSaved, rectangle } from '../src/core/store.ts'
import { surfaceThrough } from '../src/core/surface.ts'
import { drainOpening, leafMat, sweep, drift } from '../src/render/leaves.ts'

const lShape = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 4 }, { x: 0, y: 4 }]

test('polygon helpers handle an L shape', () => {
  assert.equal(area(lShape), 16)
  assert.ok(inPolygon({ x: 1, y: 3 }, lShape))
  assert.ok(!inPolygon({ x: 4, y: 3 }, lShape))
  assert.ok(inPolygon(clampInside({ x: 4, y: 3 }, lShape), lShape))
  const normal = outwardNormal(lShape, 0)
  assert.ok(Math.abs(normal.x) < 1e-12 && normal.y === -1)
})

test('the surface passes through measured points and keeps a plane flat', () => {
  const points = [[0, 0], [4, 0], [0, 3], [4, 3], [2, 1]].map(([x, y]) => ({ x, y, reading: 100 + 10 * x + 4 * y }))
  const surface = surfaceThrough(points)
  assert.ok(Math.abs(surface(1.3, 2.2) + (100 + 13 + 8.8) / 1000) < 1e-5)
  for (const p of samplePatio().points) assert.ok(Math.abs(surfaceThrough(samplePatio().points)(p.x, p.y) + p.reading / 1000) < 1e-4)
})

test('calibration rescales the whole drawing from one side', () => {
  const patio = calibrate({ ...rectangle(2, 1), drain: { x: 1, y: 0.5 } }, 0, 6)
  assert.equal(patio.corners[2].x, 6)
  assert.equal(patio.corners[2].y, 3)
  assert.deepEqual(patio.drain, { x: 3, y: 1.5 })
})

test('saved patios survive a round trip and junk is refused', () => {
  const saved = { patio: samplePatio(), storm: sampleStorm() }
  assert.deepEqual(parseSaved(JSON.stringify(saved)), saved)
  assert.equal(parseSaved('{"patio":{"corners":1}}'), null)
  assert.equal(parseSaved('nonsense'), null)
  assert.equal(parseSaved(null), null)
})

test('the app says what is still missing before pouring', () => {
  assert.equal(missing({ ...rectangle(2, 2), corners: [] }), 'needOutline')
  assert.equal(missing(rectangle(2, 2)), 'needDrain')
  assert.equal(missing({ ...rectangle(2, 2), drain: { x: 1, y: 1 } }), 'needHeights')
  assert.equal(missing(samplePatio()), null)
})

test('the proposed floor falls to the drain and flags a sill it cannot fit under', () => {
  const patio = samplePatio()
  const proposal = propose(patio, 0.015)!
  assert.equal(proposal.limitedBy, 0)
  assert.ok(proposal.fall < 0.015 && proposal.fall >= 0.005)
  assert.equal(proposal.tightDoors.length, 0)
  const drainPoint = proposal.points[0]
  assert.equal(drainPoint.change, 0)
  for (const p of proposal.points) assert.ok(Math.abs(p.proposedReading - (130 - p.run * proposal.fall * 1000)) <= 1)
  const low = { ...patio, doors: [{ ...patio.doors[0], sill: 2 }] }
  assert.ok(propose(low, 0.015)!.tightDoors.some(d => d.door === 0))
})

test('contours close around a puddle', () => {
  const field = { nx: 20, ny: 20, dx: 0.1, originX: 0, originY: 0, inside: new Uint8Array(400).fill(1) }
  const values = Float32Array.from({ length: 400 }, (_, c) => Math.max(0, 0.01 - Math.hypot((c % 20) - 10, Math.floor(c / 20) - 10) * 0.001))
  const lines = contours(field, values, 0.005)
  assert.equal(lines.length, 1)
  assert.deepEqual(lines[0][0], lines[0][lines[0].length - 1])
})

test('one sweep clears the leaf mat off the drain and it stays off', () => {
  const drain = { x: 3, y: 2 }
  const corners = rectangle(6, 4).corners
  const leaves = leafMat(drain)
  assert.ok(drainOpening(leaves, drain) < 0.1)
  sweep(leaves, { x: 2.2, y: 1.9 }, { x: 3.8, y: 2.2 }, drain)
  for (let i = 0; i < 90; i++) drift(leaves, 1 / 30, corners, p => ({ u: (drain.x - p.x) / 5, v: (drain.y - p.y) / 5, h: 0.02 }), drain)
  assert.equal(drainOpening(leaves, drain), 1)
})

test('crossed sides are caught and an L shape is not', () => {
  assert.ok(!crossesItself(lShape))
  assert.ok(crossesItself([{ x: 0, y: 0 }, { x: 4, y: 3 }, { x: 4, y: 0 }, { x: 0, y: 3 }]))
})

test('the sill lift makes room for the usual fall', () => {
  const patio = samplePatio()
  const lifts = sillLifts(patio)
  assert.ok(lifts.length > 0)
  const raised = { ...patio, doors: patio.doors.map((door, i) => ({ ...door, sill: door.sill + (lifts.find(l => l.door === i)?.lift ?? 0) })) }
  assert.deepEqual(sillLifts(raised), [])
  assert.equal(propose(raised, usualFall)!.tightDoors.length, 0)
})
