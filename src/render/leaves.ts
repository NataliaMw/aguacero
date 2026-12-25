import { clampInside, inPolygon, projectOnSegment } from '../core/geometry.ts'
import type { Vec } from '../core/types.ts'

export type Leaf = { x: number; y: number; vx: number; vy: number; angle: number; size: number; tone: number }

export const coverRadius = 0.16

const random = (seed: number) => {
  const value = Math.sin(seed * 91.73) * 43758.5453
  return value - Math.floor(value)
}

export const leafMat = (drain: Vec): Leaf[] =>
  Array.from({ length: 26 }, (_, i) => {
    const radius = i < 12 ? random(i + 1) * 0.1 : 0.09 + random(i + 3) * 0.21
    const turn = i * 2.4
    return {
      x: drain.x + Math.cos(turn) * radius,
      y: drain.y + Math.sin(turn) * radius,
      vx: 0,
      vy: 0,
      angle: random(i + 7) * 6.283,
      size: 0.24 + random(i + 11) * 0.12,
      tone: i % 4,
    }
  })

export const strayLeaves = (spots: Vec[]): Leaf[] =>
  spots.map((spot, i) => ({ ...spot, vx: 0, vy: 0, angle: random(i + 40) * 6.283, size: 0.2 + random(i) * 0.09, tone: (i + 1) % 4 }))

export function drainOpening(leaves: Leaf[], drain: Vec, blocked = 0.03) {
  const covering = leaves.filter(leaf => Math.hypot(leaf.x - drain.x, leaf.y - drain.y) < coverRadius).length
  return covering === 0 ? 1 : Math.max(blocked, 1 - covering / 9)
}

export function sweep(leaves: Leaf[], from: Vec, to: Vec, drain: Vec) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length < 0.005) return
  for (const leaf of leaves) {
    if (projectOnSegment(leaf, from, to).distance > 0.55) continue
    const away = Math.hypot(leaf.x - drain.x, leaf.y - drain.y) || 1
    const outward = away < 0.6 ? 0.8 : 0
    const headingX = dx / length + ((leaf.x - drain.x) / away) * outward + (random(leaf.size) - 0.5) * 0.2
    const headingY = dy / length + ((leaf.y - drain.y) / away) * outward + (random(leaf.angle + 2) - 0.5) * 0.2
    const speed = (2.6 * (0.8 + random(leaf.angle) * 0.6)) / (Math.hypot(headingX, headingY) || 1)
    leaf.vx = headingX * speed
    leaf.vy = headingY * speed
  }
}

export function drift(leaves: Leaf[], seconds: number, corners: Vec[], flow: (p: Vec) => { u: number; v: number; h: number }, drain: Vec | null) {
  for (const leaf of leaves) {
    const water = flow(leaf)
    const resting = !!drain && Math.hypot(leaf.x - drain.x, leaf.y - drain.y) < 0.55
    const afloat = !resting && water.h > 0.003
    const damping = Math.exp(-seconds * 4)
    leaf.vx *= damping
    leaf.vy *= damping
    const next = {
      x: leaf.x + (leaf.vx + (afloat ? water.u * 2.5 : 0)) * seconds,
      y: leaf.y + (leaf.vy + (afloat ? water.v * 2.5 : 0)) * seconds,
    }
    const kept = inPolygon(next, corners) ? next : clampInside(next, corners, 0.08)
    leaf.x = kept.x
    leaf.y = kept.y
    leaf.angle += (leaf.vx - leaf.vy) * seconds * 3
  }
}
