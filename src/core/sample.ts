import type { Patio, Storm } from './types.ts'

export const samplePatio = (): Patio => ({
  corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 4 }, { x: 0, y: 4 }],
  edges: ['wall', 'wall', 'wall', 'wall'],
  drain: { x: 4.55, y: 1.35 },
  drainOpen: 0.03,
  doors: [
    { edge: 0, t: 0.68, width: 1.1, sill: 13 },
    { edge: 1, t: 0.72, width: 0.9, sill: 35 },
  ],
  points: [
    { x: 4.55, y: 1.35, reading: 130 },
    { x: 0.55, y: 0.55, reading: 122 },
    { x: 1.7, y: 1.25, reading: 101 },
    { x: 2.7, y: 0.15, reading: 104 },
    { x: 4.0, y: 0.12, reading: 124 },
    { x: 5.85, y: 0.15, reading: 107 },
    { x: 5.85, y: 2.4, reading: 103 },
    { x: 5.8, y: 3.85, reading: 95 },
    { x: 3.0, y: 2.4, reading: 108 },
    { x: 3.0, y: 3.85, reading: 97 },
    { x: 0.15, y: 3.85, reading: 94 },
    { x: 0.2, y: 2.0, reading: 106 },
  ],
  surface: 'tile',
  fall: null,
})

export const sampleStorm = (): Storm => ({ rate: 63, minutes: 10 })
