import type { Door, Patio, Vec } from './types.ts'

export const distance = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y)

export const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export function bounds(points: Vec[]) {
  const xs = points.map(p => p.x)
  const ys = points.map(p => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }
}

export function inPolygon(p: Vec, corners: Vec[]) {
  let inside = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const a = corners[i]
    const b = corners[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export const signedArea = (corners: Vec[]) =>
  corners.reduce((sum, a, i) => {
    const b = corners[(i + 1) % corners.length]
    return sum + (a.x * b.y - b.x * a.y) / 2
  }, 0)

export const area = (corners: Vec[]) => Math.abs(signedArea(corners))

export function edgeEnds(corners: Vec[], edge: number): [Vec, Vec] {
  return [corners[edge], corners[(edge + 1) % corners.length]]
}

export function outwardNormal(corners: Vec[], edge: number): Vec {
  const [a, b] = edgeEnds(corners, edge)
  const length = distance(a, b) || 1
  const sign = signedArea(corners) > 0 ? 1 : -1
  return { x: (sign * (b.y - a.y)) / length, y: (-sign * (b.x - a.x)) / length }
}

export function projectOnSegment(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return { t, distance: distance(p, lerp(a, b, t)) }
}

export function nearestEdge(p: Vec, corners: Vec[]) {
  let best = { edge: 0, t: 0, distance: Infinity }
  corners.forEach((_, edge) => {
    const hit = projectOnSegment(p, ...edgeEnds(corners, edge))
    if (hit.distance < best.distance) best = { edge, ...hit }
  })
  return best
}

export function doorSpan(patio: Pick<Patio, 'corners'>, door: Door): [number, number] {
  const length = distance(...edgeEnds(patio.corners, door.edge))
  const half = Math.min(door.width, length) / 2 / length
  const centre = Math.max(half, Math.min(1 - half, door.t))
  return [centre - half, centre + half]
}

export function doorCentre(patio: Pick<Patio, 'corners'>, door: Door): Vec {
  const [from, to] = doorSpan(patio, door)
  return lerp(...edgeEnds(patio.corners, door.edge), (from + to) / 2)
}

export function clampInside(p: Vec, corners: Vec[], margin = 0.12): Vec {
  const near = nearestEdge(p, corners)
  if (inPolygon(p, corners) && near.distance >= margin) return p
  const foot = lerp(...edgeEnds(corners, near.edge), near.t)
  const normal = outwardNormal(corners, near.edge)
  return { x: foot.x - normal.x * margin, y: foot.y - normal.y * margin }
}

const side = (a: Vec, b: Vec, p: Vec) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))

export function crossesItself(corners: Vec[]) {
  const n = corners.length
  return corners.some((a, i) => {
    const b = corners[(i + 1) % n]
    return corners.some((c, j) => {
      const d = corners[(j + 1) % n]
      if (j <= i + 1 || (i === 0 && j === n - 1)) return false
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    })
  })
}
