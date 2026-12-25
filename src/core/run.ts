import type { Model } from './domain.ts'
import { Flow } from './solver.ts'
import type { DoorState, Storm, Volumes } from './types.ts'

export const settleSeconds = 90
export const pondDepth = 0.002

export class Run {
  model: Model
  storm: Storm
  flow: Flow
  peak: Float64Array
  doors: DoorState[]
  rainStoppedAt: number | null = null
  private sinceSample = 0

  constructor(model: Model, storm: Storm) {
    this.model = model
    this.storm = storm
    this.flow = new Flow(model)
    this.peak = new Float64Array(model.nx * model.ny)
    this.doors = model.sillLevels.map(() => ({ depth: 0, peak: 0, reachedAt: null }))
  }

  get raining() {
    return this.rainStoppedAt === null && this.flow.time < this.storm.minutes * 60 - 1e-6
  }

  get settled() {
    return !this.raining && this.flow.time >= (this.rainStoppedAt ?? this.storm.minutes * 60) + settleSeconds - 1e-6
  }

  stopRain() {
    if (this.raining) this.rainStoppedAt = this.flow.time
  }

  advance(seconds: number) {
    let left = seconds
    while (left > 1e-9) {
      const rate = this.raining ? this.storm.rate / 3.6e6 : 0
      const toRainEnd = this.raining ? this.storm.minutes * 60 - this.flow.time : Infinity
      const dt = Math.min(left, this.flow.stableStep(), toRainEnd)
      this.flow.step(dt, rate)
      left -= dt
      this.sinceSample += dt
      if (this.sinceSample >= 1 || left <= 1e-9) this.sample()
    }
  }

  sample() {
    this.sinceSample = 0
    const { h } = this.flow
    for (let cell = 0; cell < h.length; cell++) if (h[cell] > this.peak[cell]) this.peak[cell] = h[cell]
    const depths = this.doors.map(() => 0)
    for (const { cell, door } of this.model.doorCells) depths[door] = Math.max(depths[door], h[cell])
    this.doors.forEach((state, index) => {
      state.depth = depths[index]
      state.peak = Math.max(state.peak, depths[index])
      if (state.reachedAt === null && state.depth > 0.0005 && this.margin(index, state.depth) <= 0) state.reachedAt = this.flow.time
    })
  }

  margin(door: number, depth: number) {
    const cells = this.model.doorCells.filter(c => c.door === door)
    if (!cells.length) return Infinity
    const lowest = Math.min(...cells.map(c => this.model.z[c.cell]))
    return this.model.sillLevels[door] - (lowest + depth)
  }

  volumes(): Volumes {
    return this.flow.volumes()
  }

  pondedArea() {
    const { h } = this.flow
    let cells = 0
    for (let cell = 0; cell < h.length; cell++) if (h[cell] >= pondDepth) cells++
    return cells * this.flow.cellArea
  }
}
