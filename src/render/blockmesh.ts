import type { Model } from '../core/domain.ts'
import { distance, doorSpan, edgeEnds, lerp, outwardNormal } from '../core/geometry.ts'
import type { Patio, Vec } from '../core/types.ts'
import type { V3 } from './math.ts'

export const wallThickness = 0.14
export const wallHeight = 0.5
export const cutHeight = 0.07
export const slabDepth = 0.32

export type Level = { centre: Vec; exag: number; zref: number; top: number; bottom: number }

export function levelsOf(patio: Patio, model: Model): Level {
  let low = Infinity
  let high = -Infinity
  model.z.forEach((z, cell) => {
    if (!model.inside[cell]) return
    low = Math.min(low, z)
    high = Math.max(high, z)
  })
  const exag = Math.min(6, 0.4 / Math.max(high - low, 1e-4))
  return {
    centre: { x: model.originX + (model.nx * model.dx) / 2, y: model.originY + (model.ny * model.dx) / 2 },
    exag,
    zref: low,
    top: (high - low) * exag,
    bottom: -slabDepth,
  }
}

export const floorY = (model: Model, level: Level, p: Vec) => (model.floor(p.x, p.y) - level.zref) * level.exag

export function outerCorners(patio: Patio) {
  const { corners, edges } = patio
  const lines = corners.map((_, edge) => {
    const [a, b] = edgeEnds(corners, edge)
    const n = outwardNormal(corners, edge)
    const offset = edges[edge] === 'wall' ? wallThickness : 0
    return { p: { x: a.x + n.x * offset, y: a.y + n.y * offset }, d: { x: b.x - a.x, y: b.y - a.y }, n, offset }
  })
  return corners.map((corner, i) => {
    const a = lines[(i + corners.length - 1) % corners.length]
    const b = lines[i]
    const cross = a.d.x * b.d.y - a.d.y * b.d.x
    if (Math.abs(cross) < 1e-6) return { x: corner.x + b.n.x * b.offset, y: corner.y + b.n.y * b.offset }
    const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / cross
    return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t }
  })
}

export const isNear = (patio: Patio, edge: number, yaw: number) => {
  const n = outwardNormal(patio.corners, edge)
  return n.x * Math.sin(yaw) + n.y * Math.cos(yaw) > 0.35
}

export function buildBlock(patio: Patio, model: Model, level: Level, yaw: number) {
  const out: number[] = []
  const at = (p: Vec, y: number): V3 => [p.x - level.centre.x, y, p.y - level.centre.y]
  const quad = (corners: V3[], normal: V3, data: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) out.push(...corners[i], ...normal, ...data[i])
  }
  const flat = (corners: V3[], normal: V3, data: number[]) => quad(corners, normal, [data, data, data, data])
  const outer = outerCorners(patio)

  patio.corners.forEach((_, edge) => {
    const [a, b] = edgeEnds(patio.corners, edge)
    const n = outwardNormal(patio.corners, edge)
    const normal: V3 = [n.x, 0, n.y]
    const o0 = outer[edge]
    const o1 = outer[(edge + 1) % outer.length]
    const length = distance(a, b)
    const steps = Math.max(2, Math.ceil(length / 0.15))
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps
      const t1 = (s + 1) / steps
      const y0 = floorY(model, level, lerp(a, b, t0))
      const y1 = floorY(model, level, lerp(a, b, t1))
      const p0 = lerp(o0, o1, t0)
      const p1 = lerp(o0, o1, t1)
      quad([at(p0, level.bottom), at(p1, level.bottom), at(p1, y1), at(p0, y0)], normal, [
        [2, y0, t0 * length, 0], [2, y1, t1 * length, 0], [2, y1, t1 * length, 0], [2, y0, t0 * length, 0],
      ])
    }
    if (patio.edges[edge] !== 'wall') return

    const near = isNear(patio, edge, yaw)
    const top = level.top + (near ? cutHeight : wallHeight)
    const inner = (t: number) => lerp(a, b, t)
    const outside = (t: number) => {
      if (t <= 0) return o0
      if (t >= 1) return o1
      const p = inner(t)
      return { x: p.x + n.x * wallThickness, y: p.y + n.y * wallThickness }
    }
    const doors = patio.doors
      .map((door, index) => ({ index, span: doorSpan(patio, door) }))
      .filter(d => patio.doors[d.index].edge === edge)
      .sort((p, q) => p.span[0] - q.span[0])
    const pieces: [number, number][] = []
    let from = 0
    for (const { span } of doors) {
      if (span[0] > from) pieces.push([from, span[0]])
      from = Math.max(from, span[1])
    }
    if (from < 1) pieces.push([from, 1])
    for (const [t0, t1] of pieces) {
      const count = Math.max(1, Math.ceil(((t1 - t0) * length) / 0.2))
      for (let s = 0; s < count; s++) {
        const u0 = t0 + ((t1 - t0) * s) / count
        const u1 = t0 + ((t1 - t0) * (s + 1)) / count
        const i0 = inner(u0)
        const i1 = inner(u1)
        const e0 = outside(u0)
        const e1 = outside(u1)
        const f0 = floorY(model, level, i0) - 0.002
        const f1 = floorY(model, level, i1) - 0.002
        flat([at(i0, f0), at(i1, f1), at(i1, top), at(i0, top)], [-n.x, 0, -n.y], [0, 0, 0, 0])
        flat([at(e0, f0), at(e1, f1), at(e1, top), at(e0, top)], normal, [0, 0, 0, 0])
        flat([at(i0, top), at(i1, top), at(e1, top), at(e0, top)], [0, 1, 0], [near ? 3 : 1, 0, 0, 0])
      }
      const along: V3 = [(b.x - a.x) / length, 0, (b.y - a.y) / length]
      for (const [t, sign] of [[t0, -1], [t1, 1]]) {
        const i = inner(t)
        const e = outside(t)
        const f = floorY(model, level, i)
        flat([at(i, f), at(e, f), at(e, top), at(i, top)], [along[0] * sign, 0, along[2] * sign], [0, 0, 0, 0])
      }
    }
  })

  patio.doors.forEach((door, index) => {
    const [a, b] = edgeEnds(patio.corners, door.edge)
    const n = outwardNormal(patio.corners, door.edge)
    const [t0, t1] = doorSpan(patio, door)
    const shift = (p: Vec, by: number) => ({ x: p.x + n.x * by, y: p.y + n.y * by })
    const i0 = shift(lerp(a, b, t0), -0.035)
    const i1 = shift(lerp(a, b, t1), -0.035)
    const e0 = shift(lerp(a, b, t0), wallThickness)
    const e1 = shift(lerp(a, b, t1), wallThickness)
    const sill = (model.sillLevels[index] - level.zref) * level.exag
    const base = Math.min(floorY(model, level, i0), floorY(model, level, i1)) - 0.01
    const data = [4, sill, 0, index]
    flat([at(i0, sill), at(i1, sill), at(e1, sill), at(e0, sill)], [0, 1, 0], data)
    flat([at(i0, base), at(i1, base), at(i1, sill), at(i0, sill)], [-n.x, 0, -n.y], data)
    flat([at(i0, base), at(e0, base), at(e0, sill), at(i0, sill)], [-1, 0, 0], data)
    flat([at(i1, base), at(e1, base), at(e1, sill), at(i1, sill)], [1, 0, 0], data)
    if (!isNear(patio, door.edge, yaw)) {
      const top = level.top + wallHeight - 0.06
      const width = distance(i0, i1)
      const b0 = shift(lerp(a, b, t0), wallThickness * 0.8)
      const b1 = shift(lerp(a, b, t1), wallThickness * 0.8)
      quad([at(b0, sill), at(b1, sill), at(b1, top), at(b0, top)], [-n.x, 0, -n.y], [
        [5, sill, 0, width], [5, sill, 1, width], [5, sill, 1, width], [5, sill, 0, width],
      ])
    }
  })
  return new Float32Array(out)
}
