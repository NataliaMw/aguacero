import { bounds, doorSpan, inPolygon, nearestEdge, outwardNormal } from './geometry.ts'
import { drainRadius, type Domain, type DoorCell, type Outlet } from './solver.ts'
import { coneToward, surfaceThrough, type Surface } from './surface.ts'
import type { Patio, Vec } from './types.ts'

export type Model = Domain & { originX: number; originY: number; measured: Surface; floor: Surface; sillLevels: number[] }

export const cellSizeFor = (patio: Patio) => {
  const { width, height } = bounds(patio.corners)
  return Math.max(0.0625, Math.ceil(Math.sqrt((width * height) / 26000) * 200) / 200)
}

export function floorOf(patio: Patio): { measured: Surface; floor: Surface } {
  const measured = surfaceThrough(patio.points)
  const { drain, fall } = patio
  if (fall === null || !drain) return { measured, floor: measured }
  return { measured, floor: coneToward(drain, measured(drain.x, drain.y), fall) }
}

export function sillLevel(patio: Patio, index: number, measured: Surface) {
  const door = patio.doors[index]
  const [from, to] = doorSpan(patio, door)
  const a = patio.corners[door.edge]
  const b = patio.corners[(door.edge + 1) % patio.corners.length]
  const t = (from + to) / 2
  return measured(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t) + door.sill / 1000
}

export function drainCellsAt(model: { nx: number; ny: number; dx: number; inside: Uint8Array; originX: number; originY: number }, drain: Vec) {
  const { nx, ny, dx, inside, originX, originY } = model
  const cells: number[] = []
  let nearest = -1
  let best = Infinity
  for (let cell = 0; cell < nx * ny; cell++) {
    if (!inside[cell]) continue
    const x = originX + ((cell % nx) + 0.5) * dx - drain.x
    const y = originY + (Math.floor(cell / nx) + 0.5) * dx - drain.y
    if (Math.abs(x) <= drainRadius && Math.abs(y) <= drainRadius) cells.push(cell)
    const d = x * x + y * y
    if (d < best) {
      best = d
      nearest = cell
    }
  }
  return cells.length ? cells : nearest >= 0 ? [nearest] : []
}

export function buildModel(patio: Patio, dx = cellSizeFor(patio)): Model {
  const box = bounds(patio.corners)
  const nx = Math.max(1, Math.round(box.width / dx))
  const ny = Math.max(1, Math.round(box.height / dx))
  const originX = box.minX
  const originY = box.minY
  const { measured, floor } = floorOf(patio)
  const centre = (i: number, j: number): Vec => ({ x: originX + (i + 0.5) * dx, y: originY + (j + 0.5) * dx })
  const inside = new Uint8Array(nx * ny)
  const z = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const p = centre(i, j)
      z[j * nx + i] = floor(p.x, p.y)
      if (inPolygon(p, patio.corners)) inside[j * nx + i] = 1
    }
  const sillLevels = patio.doors.map((_, index) => sillLevel(patio, index, measured))
  const outlets: Outlet[] = []
  const doorCells: DoorCell[] = []
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && inside[j * nx + i] === 1
  const sides = [['x', 1, 1, 0], ['x', -1, -1, 0], ['y', 1, 0, 1], ['y', -1, 0, -1]] as const
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!has(i, j)) continue
      for (const [axis, sign, di, dj] of sides) {
        if (has(i + di, j + dj)) continue
        const p = centre(i, j)
        const face = { x: p.x + (di * dx) / 2, y: p.y + (dj * dx) / 2 }
        const near = nearestEdge(face, patio.corners)
        const cell = j * nx + i
        const door = patio.doors.findIndex(d => {
          if (d.edge !== near.edge) return false
          const [from, to] = doorSpan(patio, d)
          return near.t >= from && near.t <= to
        })
        if (door >= 0) doorCells.push({ cell, door, level: sillLevels[door] })
        else if (patio.edges[near.edge] === 'open') {
          const normal = outwardNormal(patio.corners, near.edge)
          const slope = floor(face.x - normal.x * dx, face.y - normal.y * dx) - floor(face.x, face.y)
          outlets.push({ cell, axis, sign, slope: slope / dx })
        }
      }
    }
  const model = { nx, ny, dx, z, inside, outlets, doorCells, originX, originY, measured, floor, sillLevels, drainCells: [] as number[], drainOpen: patio.drainOpen }
  if (patio.drain) model.drainCells = drainCellsAt(model, patio.drain)
  return model
}
