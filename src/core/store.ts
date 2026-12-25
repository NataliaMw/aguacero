import type { Patio, Storm, Vec } from './types.ts'

export type Saved = { patio: Patio; storm: Storm }

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isVec = (p: Vec) => !!p && finite(p.x) && finite(p.y)

export function parseSaved(text: string | null): Saved | null {
  if (!text) return null
  try {
    const { patio, storm } = JSON.parse(text) as Saved
    const valid =
      Array.isArray(patio.corners) &&
      patio.corners.every(isVec) &&
      Array.isArray(patio.edges) &&
      Array.isArray(patio.doors) &&
      patio.doors.every(d => finite(d.t) && finite(d.sill) && finite(d.width) && d.edge < patio.corners.length) &&
      Array.isArray(patio.points) &&
      patio.points.every(p => isVec(p) && finite(p.reading)) &&
      (patio.drain === null || isVec(patio.drain)) &&
      finite(patio.drainOpen) &&
      finite(storm.rate) &&
      finite(storm.minutes)
    return valid ? { patio, storm } : null
  } catch {
    return null
  }
}

export const emptyPatio = (): Patio => ({
  corners: [],
  edges: [],
  drain: null,
  drainOpen: 1,
  doors: [],
  points: [],
  surface: 'tile',
  fall: null,
})

export function rectangle(width: number, depth: number): Patio {
  return {
    ...emptyPatio(),
    corners: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: depth }, { x: 0, y: depth }],
    edges: ['wall', 'wall', 'wall', 'wall'],
  }
}

export function calibrate(patio: Patio, edge: number, metres: number): Patio {
  const a = patio.corners[edge]
  const b = patio.corners[(edge + 1) % patio.corners.length]
  const factor = metres / Math.hypot(b.x - a.x, b.y - a.y)
  const scale = <T extends Vec>(p: T): T => ({ ...p, x: p.x * factor, y: p.y * factor })
  return {
    ...patio,
    corners: patio.corners.map(scale),
    points: patio.points.map(scale),
    drain: patio.drain && scale(patio.drain),
  }
}

export function missing(patio: Patio) {
  if (patio.corners.length < 3) return 'needOutline' as const
  if (!patio.drain && !patio.edges.includes('open')) return 'needDrain' as const
  if (patio.points.length < 3) return 'needHeights' as const
  return null
}
