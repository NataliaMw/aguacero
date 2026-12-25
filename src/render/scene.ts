import type { Model } from '../core/domain.ts'
import { bounds, edgeEnds, inPolygon, outwardNormal } from '../core/geometry.ts'
import type { Patio, Vec } from '../core/types.ts'
import type { Frame } from '../sim/session.ts'
import { buildBlock, floorY, levelsOf, outerCorners, wallHeight, type Level } from './blockmesh.ts'
import { floatTexture, mesh, noiseTexture, program } from './gl.ts'
import type { Leaf } from './leaves.ts'
import { invert, lookAt, multiply, perspective, transform, type Mat, type V3 } from './math.ts'
import * as source from './shaders.ts'

export type Insets = { left: number; right: number; top: number; bottom: number }
export type Look = { time: number; rain: number; leaves: Leaf[]; motion: boolean; step: number }
type Speck = { x: number; y: number; age: number }

const fov = (22 * Math.PI) / 180
const leafTones = [[0.773, 0.545, 0.165], [0.66, 0.44, 0.14], [0.68, 0.31, 0.11], [0.52, 0.42, 0.16]]

export class Scene {
  private canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext
  private programs
  private meshes
  private bedTexture
  private stateTexture
  private patio: Patio | null = null
  private model: Model | null = null
  private level: Level | null = null
  private frame: Frame | null = null
  private view: Mat = new Float32Array(16)
  private inverse: Mat = new Float32Array(16)
  private eye: V3 = [0, 1, 0]
  private specks: Speck[] = []
  private chalkLines: { current: Vec[][]; old: Vec[][] } = { current: [], old: [] }
  private quality = 1
  private slow = 16
  yaw = -0.2
  pitch = 0.72
  insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 unavailable')
    this.gl = gl
    this.programs = {
      floor: program(gl, source.gridVertex, source.floorFragment),
      water: program(gl, source.gridVertex, source.waterFragment),
      solid: program(gl, source.solidVertex, source.solidFragment),
      flat: program(gl, source.flatVertex, source.flatFragment),
      ground: program(gl, source.groundVertex, source.groundFragment),
      rain: program(gl, source.rainVertex, source.rainFragment),
    }
    this.meshes = {
      grid: mesh(gl, [2]),
      block: mesh(gl, [3, 3, 4]),
      ground: mesh(gl, [3]),
      chalk: mesh(gl, [3, 4, 2], gl.DYNAMIC_DRAW),
      debris: mesh(gl, [3, 4, 2], gl.DYNAMIC_DRAW),
    }
    this.bedTexture = floatTexture(gl, 0)
    this.stateTexture = floatTexture(gl, 1)
    noiseTexture(gl, 2)
  }

  setPatio(patio: Patio, model: Model) {
    const reshaped = !this.model || this.model.nx !== model.nx || this.model.ny !== model.ny
    this.patio = patio
    this.model = model
    this.level = levelsOf(patio, model)
    const { nx, ny, dx, originX, originY } = model
    const grid = new Float32Array(nx * ny * 12)
    let k = 0
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x0 = originX + i * dx
        const y0 = originY + j * dx
        grid.set([x0, y0, x0, y0 + dx, x0 + dx, y0 + dx, x0, y0, x0 + dx, y0 + dx, x0 + dx, y0], k)
        k += 12
      }
    this.meshes.grid.update(grid)
    const outline = outerCorners(patio)
    const box = bounds(outline)
    const y = this.level.bottom - 0.005
    const x0 = box.minX - this.level.centre.x - 1.2
    const z0 = box.minY - this.level.centre.y - 1.2
    const x1 = x0 + box.width + 2.4
    const z1 = z0 + box.height + 2.4
    this.meshes.ground.update(new Float32Array([x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0]))
    if (reshaped) {
      this.frame = null
      this.specks = []
    }
    this.upload()
    this.fit()
  }

  setFrame(frame: Frame) {
    this.frame = frame
    this.upload()
  }

  setChalk(current: Vec[][], old: Vec[][]) {
    this.chalkLines = { current, old }
  }

  private upload() {
    const { model, level, frame } = this
    if (!model || !level) return
    const { nx, ny, inside } = model
    const bed = new Float32Array(nx * ny * 4)
    const state = new Float32Array(nx * ny * 4)
    const usable = frame && frame.h.length === nx * ny ? frame : null
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const cell = j * nx + i
        let from = cell
        if (!inside[cell]) {
          if (i > 0 && inside[cell - 1]) from = cell - 1
          else if (i + 1 < nx && inside[cell + 1]) from = cell + 1
          else if (j > 0 && inside[cell - nx]) from = cell - nx
          else if (j + 1 < ny && inside[cell + nx]) from = cell + nx
        }
        bed[cell * 4] = (model.z[from] - level.zref) * level.exag
        if (!usable) continue
        bed[cell * 4 + 1] = usable.peak[from]
        state[cell * 4] = usable.h[from]
        state[cell * 4 + 1] = usable.u[from]
        state[cell * 4 + 2] = usable.v[from]
      }
    this.bedTexture(nx, ny, bed)
    this.stateTexture(nx, ny, state)
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * this.quality
    const width = Math.round(this.canvas.clientWidth * ratio)
    const height = Math.round(this.canvas.clientHeight * ratio)
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    this.fit()
  }

  adapt(frameMs: number) {
    this.slow = this.slow * 0.95 + frameMs * 0.05
    const next = this.slow > 34 && this.quality > 0.6 ? this.quality - 0.15 : this.quality
    if (next === this.quality) return
    this.quality = next
    this.slow = 16
    this.resize()
  }

  fit() {
    const { patio, level } = this
    if (!patio || !level) return
    this.meshes.block.update(buildBlock(patio, this.model!, level, this.yaw))
    const width = this.canvas.clientWidth || 1
    const height = this.canvas.clientHeight || 1
    const free = {
      x0: (this.insets.left / width) * 2 - 1,
      x1: 1 - (this.insets.right / width) * 2,
      y0: (this.insets.bottom / height) * 2 - 1,
      y1: 1 - (this.insets.top / height) * 2,
    }
    const outline = outerCorners(patio)
    const points: V3[] = outline.flatMap((p, i) => {
      const x = p.x - level.centre.x
      const z = p.y - level.centre.y
      const tall = [i, (i + outline.length - 1) % outline.length].some(edge => {
        const n = outwardNormal(patio.corners, edge)
        return patio.edges[edge] === 'wall' && n.x * Math.sin(this.yaw) + n.y * Math.cos(this.yaw) <= 0.35
      })
      return [[x, level.bottom, z], [x, level.top + (tall ? wallHeight : 0.08), z]] as V3[]
    })
    const direction: V3 = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)]
    const measure = (span: number) => {
      const eye: V3 = [direction[0] * span, direction[1] * span, direction[2] * span]
      const view = multiply(perspective(fov, width / height, 0.5, span * 3), lookAt(eye, [0, 0, 0]))
      const projected = points.map(p => transform(view, p))
      const xs = projected.map(p => p[0])
      const ys = projected.map(p => p[1])
      return { eye, view, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    }
    let low = 2
    let high = 400
    for (let step = 0; step < 32; step++) {
      const mid = (low + high) / 2
      const m = measure(mid)
      if (m.x1 - m.x0 > (free.x1 - free.x0) * 0.97 || m.y1 - m.y0 > (free.y1 - free.y0) * 0.97) low = mid
      else high = mid
    }
    const best = measure(high)
    const shiftX = (free.x0 + free.x1) / 2 - (best.x0 + best.x1) / 2
    const shiftY = (free.y0 + free.y1) / 2 - (best.y0 + best.y1) / 2
    const shift = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, shiftX, shiftY, 0, 1])
    this.view = multiply(shift, best.view)
    this.inverse = invert(this.view)
    this.eye = best.eye
  }

  heightAt(p: Vec) {
    return this.model && this.level ? floorY(this.model, this.level, p) : 0
  }

  project(p: Vec, above = 0): Vec {
    if (!this.level) return { x: 0, y: 0 }
    const [x, y] = transform(this.view, [p.x - this.level.centre.x, this.heightAt(p) + above, p.y - this.level.centre.y])
    return { x: ((x + 1) / 2) * this.canvas.clientWidth, y: ((1 - y) / 2) * this.canvas.clientHeight }
  }

  pick(cssX: number, cssY: number): Vec {
    const level = this.level!
    const x = (cssX / this.canvas.clientWidth) * 2 - 1
    const y = 1 - (cssY / this.canvas.clientHeight) * 2
    const near = transform(this.inverse, [x, y, -1])
    const far = transform(this.inverse, [x, y, 1])
    const t = (level.top / 2 - near[1]) / (far[1] - near[1])
    return { x: near[0] + (far[0] - near[0]) * t + level.centre.x, y: near[2] + (far[2] - near[2]) * t + level.centre.y }
  }

  flowAt(p: Vec) {
    const { model, frame } = this
    if (!model || !frame) return { u: 0, v: 0, h: 0 }
    const i = Math.floor((p.x - model.originX) / model.dx)
    const j = Math.floor((p.y - model.originY) / model.dx)
    if (i < 0 || j < 0 || i >= model.nx || j >= model.ny) return { u: 0, v: 0, h: 0 }
    const cell = j * model.nx + i
    return { u: frame.u[cell] ?? 0, v: frame.v[cell] ?? 0, h: frame.h[cell] ?? 0 }
  }

  private surfaceY(p: Vec) {
    return this.heightAt(p) + this.flowAt(p).h * this.level!.exag
  }

  private chalk() {
    const out: number[] = []
    const { centre } = this.level!
    const ribbon = (lines: Vec[][], alpha: number) => {
      for (const line of lines) {
        const jittered = line.map((p, i) => ({ x: p.x + Math.sin(i * 12.9) * 0.006, y: p.y + Math.cos(i * 7.7) * 0.006 }))
        for (let i = 0; i + 1 < jittered.length; i++) {
          const a = jittered[i]
          const b = jittered[i + 1]
          const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
          const half = 0.03 + Math.sin(i * 3.1) * 0.006
          const sx = (-(b.y - a.y) / length) * half
          const sy = ((b.x - a.x) / length) * half
          const ex = ((b.x - a.x) / length) * 0.008
          const ey = ((b.y - a.y) / length) * 0.008
          const corners = [
            [a.x - ex + sx, a.y - ey + sy, 1], [a.x - ex - sx, a.y - ey - sy, -1],
            [b.x + ex - sx, b.y + ey - sy, -1], [b.x + ex + sx, b.y + ey + sy, 1],
          ]
          for (const k of [0, 1, 2, 0, 2, 3]) {
            const [x, y, side] = corners[k]
            out.push(x - centre.x, this.surfaceY({ x, y }) + 0.008, y - centre.y, 0.96, 0.95, 0.91, alpha, 1, side)
          }
        }
      }
    }
    ribbon(this.chalkLines.old, 0.6)
    ribbon(this.chalkLines.current, 1)
    this.meshes.chalk.update(new Float32Array(out))
  }

  private debris(look: Look) {
    const out: number[] = []
    const { centre } = this.level!
    const push = (p: Vec, y: number, rgb: number[], alpha: number) =>
      out.push(p.x - centre.x, y, p.y - centre.y, rgb[0], rgb[1], rgb[2], alpha, 0, 0)
    this.driftSpecks(look)
    for (const speck of this.specks) {
      const y = this.surfaceY(speck) + 0.006
      const r = 0.012
      const corners = [{ x: speck.x - r, y: speck.y }, { x: speck.x, y: speck.y - r * 0.6 }, { x: speck.x + r, y: speck.y }, { x: speck.x, y: speck.y + r * 0.6 }]
      for (const k of [0, 1, 2, 0, 2, 3]) push(corners[k], y, [0.93, 0.95, 0.94], Math.min(0.75, speck.age))
    }
    look.leaves.forEach((leaf, index) => {
      const cos = Math.cos(leaf.angle)
      const sin = Math.sin(leaf.angle)
      const y = this.surfaceY(leaf) + 0.014 + (index % 7) * 0.0022
      const place = (along: number, across: number, sx = 0, sy = 0) => ({
        x: leaf.x + (cos * along - sin * across) * leaf.size + sx,
        y: leaf.y + (sin * along + cos * across) * leaf.size + sy,
      })
      const steps = 10
      const width = (t: number) => Math.sin(Math.PI * t) ** 0.75 * (0.14 + 0.2 * t)
      const tone = leafTones[leaf.tone]
      const shape = (sx: number, sy: number, height: number, colour: (side: number) => number[], alpha: number) => {
        for (let s = 0; s < steps; s++)
          for (const side of [-1, 1]) {
            const t0 = s / steps
            const t1 = (s + 1) / steps
            const ragged = (t: number) => width(t) * (1 + 0.07 * Math.sin(t * 40 + index))
            const spine0 = place(t0 - 0.5, 0, sx, sy)
            const spine1 = place(t1 - 0.5, 0, sx, sy)
            const rim0 = place(t0 - 0.5, side * ragged(t0), sx, sy)
            const rim1 = place(t1 - 0.5, side * ragged(t1), sx, sy)
            for (const p of [spine0, rim0, rim1, spine0, rim1, spine1]) push(p, height, colour(side), alpha)
          }
      }
      shape(0.018, 0.016, y - 0.009, () => [0.08, 0.06, 0.04], 0.3)
      shape(0, 0, y, side => tone.map(c => c * (side > 0 ? 1.08 : 0.86)), 1)
      const rib = [place(-0.62, 0.008), place(-0.62, -0.008), place(0.4, -0.004), place(0.4, 0.004)]
      for (const k of [0, 1, 2, 0, 2, 3]) push(rib[k], y + 0.001, [0.36, 0.23, 0.08], 1)
    })
    this.meshes.debris.update(new Float32Array(out))
  }

  private driftSpecks(look: Look) {
    const { model, patio } = this
    if (!model || !patio || !look.motion) {
      this.specks = []
      return
    }
    for (let i = 0; i < 8 && this.specks.length < 260; i++) {
      const p = { x: model.originX + Math.random() * model.nx * model.dx, y: model.originY + Math.random() * model.ny * model.dx }
      if (inPolygon(p, patio.corners) && this.flowAt(p).h > 0.004) this.specks.push({ ...p, age: 0 })
    }
    for (const speck of this.specks) {
      const water = this.flowAt(speck)
      speck.x += water.u * look.step * 4
      speck.y += water.v * look.step * 4
      speck.age += water.h > 0.002 ? look.step * 0.5 : look.step * 8
    }
    this.specks = this.specks.filter(speck => speck.age < 3 && this.flowAt(speck).h > 0.0015)
  }

  render(look: Look) {
    const { gl, patio, model, level, frame } = this
    if (!patio || !model || !level) return
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    const corners = new Float32Array(64)
    patio.corners.slice(0, 32).forEach((p, i) => corners.set([p.x, p.y], i * 2))
    const box = bounds(outerCorners(patio))
    const shared = (p: ReturnType<typeof program>) => {
      p.use()
      p.matrix('uView', this.view)
      p.sampler('uBed', 0)
      p.sampler('uState', 1)
      p.sampler('uNoise', 2)
      p.set('uGrid', model.originX, model.originY, model.dx, 0)
      p.set('uCentre', level.centre.x, level.centre.y)
      p.array('uCorners', 2, corners)
      p.set('uCount', Math.min(32, patio.corners.length))
      p.set('uTime', look.motion ? look.time : 0)
      p.set('uExag', level.exag)
      p.set('uRain', look.rain)
      p.set('uEye', ...this.eye)
      const drain = patio.drain
      p.set('uDrain', drain?.x ?? 0, drain?.y ?? 0, drain ? 1 : 0, Math.min(1, (frame?.draining ?? 0) / 0.0005))
    }

    gl.depthMask(false)
    const ground = this.programs.ground
    ground.use()
    ground.matrix('uView', this.view)
    ground.set('uBox', box.minX + box.width / 2 - level.centre.x, box.minY + box.height / 2 - level.centre.y, box.width / 2, box.height / 2)
    this.meshes.ground.draw()
    gl.depthMask(true)

    const floor = this.programs.floor
    shared(floor)
    floor.set('uLift', 0)
    floor.set('uTile', patio.surface === 'tile' ? 1 : 0)
    const walls = new Float32Array(128)
    const shade = new Float32Array(32)
    let count = 0
    patio.corners.forEach((_, edge) => {
      if (patio.edges[edge] !== 'wall' || count >= 32) return
      const [a, b] = edgeEnds(patio.corners, edge)
      const n = outwardNormal(patio.corners, edge)
      walls.set([a.x, a.y, b.x, b.y], count * 4)
      const facing = n.x * Math.sin(this.yaw) + n.y * Math.cos(this.yaw) > 0.35
      shade[count] = -n.x * 0.55 - n.y * 0.6 > 0.2 ? (facing ? 0.1 : 0.34) : 0
      count++
    })
    floor.array('uWalls', 4, walls)
    floor.array('uShade', 1, shade)
    floor.set('uWallCount', count)
    this.meshes.grid.draw()

    const solid = this.programs.solid
    shared(solid)
    const wet = new Float32Array(8)
    frame?.doors.slice(0, 8).forEach((door, i) => (wet[i] = door.reachedAt !== null ? 1 : 0))
    solid.array('uDoorWet', 1, wet)
    this.meshes.block.draw()

    const water = this.programs.water
    shared(water)
    water.set('uLift', 1)
    gl.depthMask(false)
    this.meshes.grid.draw()

    this.chalk()
    this.debris(look)
    const flat = this.programs.flat
    flat.use()
    flat.matrix('uView', this.view)
    flat.sampler('uNoise', 2)
    this.meshes.chalk.draw()
    gl.depthMask(true)
    this.meshes.debris.draw()

    if (look.rain > 0 && look.motion) {
      const rain = this.programs.rain
      rain.use()
      rain.matrix('uView', this.view)
      rain.set('uTime', look.time)
      rain.set('uBox', box.minX + box.width / 2 - level.centre.x, box.minY + box.height / 2 - level.centre.y, box.width / 2 + 0.3, box.height / 2 + 0.3)
      rain.set('uPixel', 2 / this.canvas.width, 2 / this.canvas.height)
      gl.depthMask(false)
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 6 * Math.round(look.rain * 620))
      gl.depthMask(true)
    }
  }
}
