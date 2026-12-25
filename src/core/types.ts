export type Vec = { x: number; y: number }
export type EdgeKind = 'wall' | 'open'
export type Door = { edge: number; t: number; width: number; sill: number }
export type HeightPoint = { x: number; y: number; reading: number }
export type Patio = {
  corners: Vec[]
  edges: EdgeKind[]
  drain: Vec | null
  drainOpen: number
  doors: Door[]
  points: HeightPoint[]
  surface: 'tile' | 'cement'
  fall: number | null
}
export type Storm = { rate: number; minutes: number }
export type Volumes = { rain: number; stored: number; drained: number; spilled: number; indoors: number }
export type DoorState = { depth: number; peak: number; reachedAt: number | null }
