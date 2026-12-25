import { buildModel, type Model } from '../core/domain.ts'
import { drainCapacity } from '../core/drain.ts'
import { Run } from '../core/run.ts'
import type { DoorState, Patio, Storm, Volumes } from '../core/types.ts'

export type Frame = {
  time: number
  h: Float32Array
  u: Float32Array
  v: Float32Array
  peak: Float32Array
  volumes: Volumes
  doors: (DoorState & { margin: number })[]
  raining: boolean
  settled: boolean
  ponded: number
  draining: number
}

export function frameOf(run: Run): Frame {
  const { nx, ny, dx } = run.model
  const { h, qx, qy } = run.flow
  const size = nx * ny
  const depth = Float32Array.from(h)
  const u = new Float32Array(size)
  const v = new Float32Array(size)
  for (let cell = 0; cell < size; cell++) {
    if (h[cell] < 2e-4) continue
    const i = cell % nx
    const j = (cell - i) / nx
    const west = j * (nx + 1) + i
    u[cell] = Math.max(-0.6, Math.min(0.6, (qx[west] + qx[west + 1]) / 2 / h[cell]))
    v[cell] = Math.max(-0.6, Math.min(0.6, (qy[cell] + qy[cell + nx]) / 2 / h[cell]))
  }
  const drainCells = run.model.drainCells.length
  return {
    time: run.flow.time,
    h: depth,
    u,
    v,
    peak: Float32Array.from(run.peak),
    volumes: run.volumes(),
    doors: run.doors.map((door, index) => ({ ...door, margin: run.margin(index, door.depth) })),
    raining: run.raining,
    settled: run.settled,
    ponded: run.pondedArea(),
    draining: drainCells ? Math.min(drainCapacity(run.flow.drainHead(), run.model.drainOpen), (run.flow.drainHead() * drainCells * dx * dx) / 0.1) : 0,
  }
}

export function startRun(patio: Patio, storm: Storm, preroll = 0) {
  const run = new Run(buildModel(patio), storm)
  if (preroll > 0) run.advance(preroll)
  return run
}

export function retune(run: Run, patio: Patio) {
  const next: Model = buildModel(patio, run.model.dx)
  const sills = run.model.sillLevels
  run.model = next
  run.flow.domain = next
  run.doors.forEach((door, index) => {
    if (sills[index] === next.sillLevels[index]) return
    door.peak = door.depth
    door.reachedAt = null
  })
  run.sample()
}

export function record(patio: Patio, storm: Storm, every = 20) {
  const run = startRun(patio, storm)
  const frames = [frameOf(run)]
  while (!run.settled) {
    run.advance(every)
    frames.push(frameOf(run))
  }
  return frames
}
