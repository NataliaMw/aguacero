import type { Patio, Storm } from '../core/types.ts'
import type { Frame } from './session.ts'

export type Request =
  | { type: 'start'; patio: Patio; storm: Storm; preroll: number; run: number }
  | { type: 'tune'; patio: Patio }
  | { type: 'storm'; storm: Storm }
  | { type: 'speed'; speed: number }
  | { type: 'stop' }
  | { type: 'record'; patio: Patio; storm: Storm; run: number }
  | { type: 'solve'; patio: Patio; storm: Storm; id: string }

export type Reply =
  | { type: 'frame'; frame: Frame; run: number }
  | { type: 'frames'; frames: Frame[]; run: number }
  | { type: 'solved'; frame: Frame; id: string }
