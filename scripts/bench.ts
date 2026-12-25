import { loadavg } from 'node:os'
import { buildModel } from '../src/core/domain.ts'
import { Run } from '../src/core/run.ts'
import { samplePatio, sampleStorm } from '../src/core/sample.ts'
import type { Patio } from '../src/core/types.ts'

const stretched = (patio: Patio, factor: number): Patio => {
  const scale = <T extends { x: number; y: number }>(p: T) => ({ ...p, x: p.x * factor, y: p.y * factor })
  return { ...patio, corners: patio.corners.map(scale), points: patio.points.map(scale), drain: patio.drain && scale(patio.drain) }
}

for (const [label, patio] of [['24 m2 sample', samplePatio()], ['100 m2', stretched(samplePatio(), Math.sqrt(100 / 24))]] as const) {
  const model = buildModel(patio)
  const run = new Run(model, sampleStorm())
  const started = performance.now()
  const cpuBefore = process.cpuUsage()
  run.advance(600)
  const seconds = (performance.now() - started) / 1000
  const cpu = process.cpuUsage(cpuBefore).user / 1e6
  const cells = model.inside.reduce((a, b) => a + b, 0)
  console.log(`${label}: ${cells} cells of ${(model.dx * 100).toFixed(2)} cm, 10 storm minutes in ${seconds.toFixed(1)} s wall (${cpu.toFixed(1)} s of CPU), load average ${loadavg()[0].toFixed(0)}`)
}
