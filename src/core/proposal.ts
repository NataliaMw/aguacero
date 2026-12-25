import { distance, doorCentre } from './geometry.ts'
import { floorOf, sillLevel } from './domain.ts'
import { coneToward } from './surface.ts'
import type { Patio } from './types.ts'

export const doorClearance = 0.01

export type ProposedPoint = { label: string; reading: number; proposedReading: number; change: number; run: number }
export type Proposal = {
  fall: number
  points: ProposedPoint[]
  limitedBy: number | null
  tightDoors: { door: number; shortBy: number }[]
}
export const leastFall = 0.005
export const usualFall = 0.0125

export function sillLifts(patio: Patio, fall = usualFall) {
  const { drain } = patio
  if (!drain) return []
  const { measured } = floorOf({ ...patio, fall: null })
  return patio.doors.flatMap((door, index) => {
    const floorAtDoor = measured(drain.x, drain.y) + fall * distance(doorCentre(patio, door), drain)
    const shortBy = floorAtDoor + doorClearance - sillLevel(patio, index, measured)
    return shortBy > 1e-6 ? [{ door: index, lift: Math.ceil(shortBy * 200) * 5 }] : []
  })
}

export function fittingFall(patio: Patio, wanted: number) {
  const { drain } = patio
  if (!drain) return { fall: wanted, limitedBy: null }
  const { measured } = floorOf({ ...patio, fall: null })
  let fall = wanted
  let limitedBy: number | null = null
  patio.doors.forEach((door, index) => {
    const centre = doorCentre(patio, door)
    const room = sillLevel(patio, index, measured) - doorClearance - measured(drain.x, drain.y)
    const fits = Math.floor((room / (distance(centre, drain) || 1)) * 1000) / 1000
    if (fits < fall) {
      fall = Math.max(leastFall, fits)
      limitedBy = index
    }
  })
  return { fall, limitedBy }
}

export function propose(patio: Patio, wanted: number): Proposal | null {
  const { drain } = patio
  if (!drain || patio.points.length === 0) return null
  const { fall, limitedBy } = fittingFall(patio, wanted)
  const { measured } = floorOf({ ...patio, fall: null })
  const target = coneToward(drain, measured(drain.x, drain.y), fall)
  const points = patio.points.map((point, index) => {
    const change = Math.round((target(point.x, point.y) - measured(point.x, point.y)) * 1000)
    return {
      label: `P${index + 1}`,
      reading: point.reading,
      proposedReading: point.reading - change,
      change,
      run: distance(point, drain),
    }
  })
  const tightDoors = patio.doors.flatMap((door, index) => {
    const centre = doorCentre(patio, door)
    const room = sillLevel(patio, index, measured) - target(centre.x, centre.y)
    const shortBy = Math.round((doorClearance - room) * 1000)
    return shortBy > 0 ? [{ door: index, shortBy }] : []
  })
  return { fall, points, limitedBy, tightDoors }
}
