import { drainCapacity, grate } from './drain.ts'
import type { Volumes } from './types.ts'

export type Outlet = { cell: number; axis: 'x' | 'y'; sign: 1 | -1; slope: number }
export type DoorCell = { cell: number; door: number; level: number }

export type Domain = {
  nx: number
  ny: number
  dx: number
  z: Float64Array
  inside: Uint8Array
  outlets: Outlet[]
  doorCells: DoorCell[]
  drainCells: number[]
  drainOpen: number
}

const g = 9.81
const hMin = 1e-5
const theta = 0.9
const doorWeir = 1.7

export class Flow {
  domain: Domain
  manning: number
  h: Float64Array
  qx: Float64Array
  qy: Float64Array
  private nextX: Float64Array
  private nextY: Float64Array
  private out: Float64Array
  private active: Int32Array
  time = 0
  rainVolume = 0
  drained = 0
  spilled = 0
  indoors = 0
  outletRate = 0

  constructor(domain: Domain, manning = 0.015) {
    const { nx, ny } = domain
    this.domain = domain
    this.manning = manning
    this.h = new Float64Array(nx * ny)
    this.qx = new Float64Array((nx + 1) * ny)
    this.qy = new Float64Array(nx * (ny + 1))
    this.nextX = new Float64Array(this.qx.length)
    this.nextY = new Float64Array(this.qy.length)
    this.out = new Float64Array(nx * ny)
    this.active = Int32Array.from([...domain.inside.keys()].filter(cell => domain.inside[cell]))
  }

  get cellArea() {
    return this.domain.dx ** 2
  }

  get area() {
    return this.active.length * this.cellArea
  }

  stored() {
    let sum = 0
    for (const cell of this.active) sum += this.h[cell]
    return sum * this.cellArea
  }

  volumes(): Volumes {
    return { rain: this.rainVolume, stored: this.stored(), drained: this.drained, spilled: this.spilled, indoors: this.indoors }
  }

  stableStep() {
    let deepest = 0.002
    for (const cell of this.active) if (this.h[cell] > deepest) deepest = this.h[cell]
    return Math.min(0.1, (0.7 * this.domain.dx) / Math.sqrt(g * deepest))
  }

  advance(seconds: number, rain: number) {
    let left = seconds
    while (left > 1e-9) {
      const dt = Math.min(left, this.stableStep())
      this.step(dt, rain)
      left -= dt
    }
  }

  step(dt: number, rain: number) {
    this.openEdges(dt)
    this.addRain(dt, rain)
    this.faceFluxes(dt)
    this.keepDepthPositive(dt)
    this.applyFluxes(dt)
    this.doorSpill(dt)
    this.drain(dt)
    this.time += dt
  }

  private addRain(dt: number, rain: number) {
    const depth = rain * dt
    if (depth <= 0) return
    for (const cell of this.active) this.h[cell] += depth
    this.rainVolume += depth * this.area
  }

  private faceFlux(a: number, b: number, q: number, neighbours: number, dt: number) {
    const { z, dx } = this.domain
    const levelA = z[a] + this.h[a]
    const levelB = z[b] + this.h[b]
    const depth = Math.max(levelA, levelB) - Math.max(z[a], z[b])
    if (depth <= hMin) return 0
    const inertia = theta * q + ((1 - theta) / 2) * neighbours
    const pushed = inertia - (g * depth * dt * (levelB - levelA)) / dx
    const drag = (g * dt * this.manning ** 2) / (depth * depth * Math.cbrt(depth))
    const size = (2 * Math.abs(pushed)) / (1 + Math.sqrt(1 + 4 * drag * Math.abs(pushed)))
    return Math.sign(pushed) * size
  }

  private faceFluxes(dt: number) {
    const { nx, ny, inside } = this.domain
    for (const cell of this.active) {
      const i = cell % nx
      const j = (cell - i) / nx
      if (i + 1 < nx && inside[cell + 1]) {
        const f = j * (nx + 1) + i + 1
        this.nextX[f] = this.faceFlux(cell, cell + 1, this.qx[f], this.qx[f - 1] + this.qx[f + 1], dt)
      }
      if (j + 1 < ny && inside[cell + nx]) {
        const f = (j + 1) * nx + i
        this.nextY[f] = this.faceFlux(cell, cell + nx, this.qy[f], this.qy[f - nx] + this.qy[f + nx], dt)
      }
    }
    ;[this.qx, this.nextX] = [this.nextX, this.qx]
    ;[this.qy, this.nextY] = [this.nextY, this.qy]
  }

  private keepDepthPositive(dt: number) {
    const { nx, dx } = this.domain
    const { qx, qy, out, h } = this
    const ratio = dt / dx
    for (const cell of this.active) {
      const i = cell % nx
      const j = (cell - i) / nx
      const west = j * (nx + 1) + i
      const leaving =
        ratio *
        (Math.max(0, qx[west + 1]) + Math.max(0, -qx[west]) + Math.max(0, qy[cell + nx]) + Math.max(0, -qy[cell]))
      out[cell] = leaving > h[cell] ? h[cell] / leaving : 1
    }
    for (const cell of this.active) {
      const factor = out[cell]
      if (factor === 1) continue
      const i = cell % nx
      const j = (cell - i) / nx
      const west = j * (nx + 1) + i
      if (qx[west + 1] > 0) qx[west + 1] *= factor
      if (qx[west] < 0) qx[west] *= factor
      if (qy[cell + nx] > 0) qy[cell + nx] *= factor
      if (qy[cell] < 0) qy[cell] *= factor
    }
  }

  private applyFluxes(dt: number) {
    const { nx, dx } = this.domain
    const { qx, qy, h } = this
    const ratio = dt / dx
    for (const cell of this.active) {
      const i = cell % nx
      const j = (cell - i) / nx
      const west = j * (nx + 1) + i
      h[cell] = Math.max(0, h[cell] + ratio * (qx[west] - qx[west + 1] + qy[cell] - qy[cell + nx]))
    }
  }

  private take(cell: number, volume: number) {
    const taken = Math.min(volume, this.h[cell] * this.cellArea)
    this.h[cell] = Math.max(0, this.h[cell] - taken / this.cellArea)
    return taken
  }

  private openEdges(dt: number) {
    let total = 0
    for (const { cell, slope } of this.domain.outlets) {
      const depth = this.h[cell]
      if (depth <= hMin) continue
      const q = slope > 0.002 ? (depth ** (5 / 3) * Math.sqrt(slope)) / this.manning : Math.sqrt(g) * depth ** 1.5
      total += this.take(cell, q * this.domain.dx * dt)
    }
    this.spilled += total
    this.outletRate = total / dt
  }

  private doorSpill(dt: number) {
    const { z, dx, doorCells } = this.domain
    for (const { cell, level } of doorCells) {
      const head = z[cell] + this.h[cell] - level
      if (head <= 0) continue
      const volume = Math.min(doorWeir * head ** 1.5 * dx * dt, head * this.cellArea)
      const taken = this.take(cell, volume)
      this.spilled += taken
      this.indoors += taken
    }
  }

  drainHead() {
    const cells = this.domain.drainCells
    return cells.length ? cells.reduce((sum, cell) => sum + this.h[cell], 0) / cells.length : 0
  }

  private drain(dt: number) {
    const cells = this.domain.drainCells
    if (!cells.length) return
    const wanted = drainCapacity(this.drainHead(), this.domain.drainOpen) * dt
    if (wanted <= 0) return
    const available = cells.reduce((sum, cell) => sum + this.h[cell], 0) * this.cellArea
    const share = Math.min(1, wanted / available)
    for (const cell of cells) this.drained += this.take(cell, this.h[cell] * this.cellArea * share)
  }
}

export const drainRadius = grate.side / 2
