import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildModel } from '../src/core/domain.ts'
import { drainCapacity } from '../src/core/drain.ts'
import { Run } from '../src/core/run.ts'
import { samplePatio, sampleStorm } from '../src/core/sample.ts'
import { Flow, type Domain } from '../src/core/solver.ts'
import { rectangle } from '../src/core/store.ts'

const rain = 63 / 3.6e6

const box = (nx: number, ny: number, dx: number, bed: (x: number, y: number) => number = () => 0): Domain => ({
  nx,
  ny,
  dx,
  z: Float64Array.from({ length: nx * ny }, (_, c) => bed(((c % nx) + 0.5) * dx, (Math.floor(c / nx) + 0.5) * dx)),
  inside: new Uint8Array(nx * ny).fill(1),
  outlets: [],
  doorCells: [],
  drainCells: [],
  drainOpen: 1,
})

const imbalance = (flow: Flow) => {
  const v = flow.volumes()
  return Math.abs(v.rain - v.stored - v.drained - v.spilled) / v.rain
}

const lowest = (values: Float64Array) => values.reduce((a, b) => Math.min(a, b), Infinity)

test('sealed level box holds 10.5 mm after 10 minutes at 63 mm/h', () => {
  const flow = new Flow(box(20, 20, 0.1))
  flow.advance(600, rain)
  const meanDepth = flow.stored() / flow.area
  assert.ok(Math.abs(meanDepth - 0.0105) / 0.0105 < 0.01, `mean ${meanDepth}`)
  assert.ok(imbalance(flow) < 0.01)
})

test('a 6 m by 4 m patio receives 25.2 litres per minute', () => {
  const model = buildModel(rectangle(6, 4))
  const flow = new Flow(model)
  flow.advance(60, rain)
  assert.ok(Math.abs(flow.rainVolume * 1000 - 25.2) < 0.01, `${flow.rainVolume * 1000}`)
})

const plane = (dx: number) => {
  const length = 5
  const nx = Math.round(length / dx)
  const domain = box(nx, 1, dx, x => (length - x) * 0.02)
  domain.outlets = [{ cell: nx - 1, axis: 'x', sign: 1, slope: 0.02 }]
  return new Flow(domain, 0.015)
}

test('2 percent plane reaches the Manning steady state', t => {
  for (const dx of [0.25, 0.1, 0.05]) {
    const flow = plane(dx)
    const exact = (seconds: number) => Math.min(8.75e-5, (Math.sqrt(0.02) / 0.015) * (rain * seconds) ** (5 / 3))
    const rise: string[] = []
    for (const at of [20, 35, 55, 80, 120]) {
      flow.advance(at - flow.time, rain)
      rise.push(`t=${at}s ${((flow.outletRate / dx / exact(at) - 1) * 100).toFixed(1)}%`)
    }
    flow.advance(300, rain)
    const perMetre = flow.outletRate / dx
    const depth = flow.h[flow.domain.nx - 1]
    t.diagnostic(`dx ${dx}: q ${perMetre.toExponential(4)} (${((perMetre / 8.75e-5 - 1) * 100).toFixed(2)}%), depth ${(depth * 1000).toFixed(3)} mm; rise vs kinematic wave ${rise.join(', ')}`)
    assert.ok(Math.abs(perMetre - 8.75e-5) / 8.75e-5 < 0.03, `q ${perMetre}`)
    assert.ok(Math.abs(depth - 0.00096) / 0.00096 < 0.1, `depth ${depth}`)
    assert.ok(imbalance(flow) < 0.01)
  }
})

test('a lake at rest over an uneven bed stays still', () => {
  const domain = box(30, 30, 0.1, (x, y) => 0.02 * Math.sin(x * 4) * Math.cos(y * 3) + 0.01 * x)
  const flow = new Flow(domain)
  domain.z.forEach((z, c) => (flow.h[c] = Math.max(0, 0.035 - z)))
  flow.advance(60, 0)
  let fastest = 0
  for (let c = 0; c < flow.h.length; c++) {
    if (flow.h[c] <= 1e-4) continue
    const west = Math.floor(c / 30) * 31 + (c % 30)
    for (const q of [flow.qx[west], flow.qx[west + 1], flow.qy[c], flow.qy[c + 30]]) fastest = Math.max(fastest, Math.abs(q) / flow.h[c])
  }
  assert.ok(fastest < 0.001, `velocity ${fastest}`)
  assert.ok(lowest(flow.h) >= 0)
})

test('drain capacity matches the hand calculation', () => {
  const weirAt10mm = 1.66 * (4 * 0.15) * 0.01 ** 1.5
  const orificeAt100mm = 0.67 * (0.5 * 0.15 * 0.15) * Math.sqrt(2 * 9.81 * 0.1)
  assert.ok(Math.abs(weirAt10mm - 0.000996) < 1e-6)
  assert.ok(Math.abs(drainCapacity(0.01, 1) - weirAt10mm) < 1e-12)
  assert.ok(Math.abs(drainCapacity(0.1, 1) - orificeAt100mm) < 1e-12)
  assert.equal(drainCapacity(0.01, 0), 0)
})

test('a fully clogged drain stores exactly what an open one would have taken', () => {
  const run = (open: number) => {
    const domain = box(20, 20, 0.1)
    domain.drainCells = [210]
    domain.drainOpen = open
    const flow = new Flow(domain)
    flow.advance(300, rain)
    return flow
  }
  const open = run(1)
  const clogged = run(0)
  assert.equal(clogged.drained, 0)
  assert.ok(open.drained > 0)
  assert.ok(Math.abs(clogged.stored() - open.stored() - open.drained) < 1e-9)
})

test('the sample storm conserves water, keeps depth positive and reaches door 1', () => {
  const run = new Run(buildModel(samplePatio()), sampleStorm())
  run.advance(320)
  assert.ok(imbalance(run.flow) < 0.01, `imbalance ${imbalance(run.flow)}`)
  assert.ok(lowest(run.flow.h) >= 0)
  assert.ok(run.doors[0].reachedAt !== null)
  assert.equal(run.doors[1].reachedAt, null)
  const pooled = run.flow.stored()
  run.model.drainOpen = 1
  run.advance(30)
  assert.ok(run.flow.stored() < pooled * 0.75)
})

test('an open edge spills and the books still balance', () => {
  const patio = { ...rectangle(3, 2), edges: ['wall', 'open', 'wall', 'wall'] as const }
  const flow = new Flow(buildModel({ ...patio, edges: [...patio.edges], points: [{ x: 0, y: 0, reading: 100 }, { x: 3, y: 0, reading: 130 }, { x: 0, y: 2, reading: 100 }] }))
  flow.advance(200, rain)
  assert.ok(flow.spilled > 0)
  assert.ok(imbalance(flow) < 0.01)
  assert.ok(lowest(flow.h) >= 0)
})
