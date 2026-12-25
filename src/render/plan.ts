import type { Model } from '../core/domain.ts'
import { bounds, doorSpan, edgeEnds, lerp } from '../core/geometry.ts'
import type { Patio, Vec } from '../core/types.ts'

export type View = { scale: number; x: number; y: number }
export type Water = { model: Model; h: ArrayLike<number> }
export type PlanOptions = { water?: Water; chalk?: Vec[][]; old?: Vec[][]; labels?: boolean; grid?: boolean; reached?: boolean[] }

export function fitView(patio: Patio, width: number, height: number, padding: number, minimum = { width: 0, height: 0 }): View {
  const box = patio.corners.length >= 3 ? bounds(patio.corners) : { minX: 0, minY: 0, ...minimum }
  const scale = Math.min((width - padding * 2) / box.width, (height - padding * 2) / box.height)
  return { scale, x: width / 2 - (box.minX + box.width / 2) * scale, y: height / 2 - (box.minY + box.height / 2) * scale }
}

export const toScreen = (view: View, p: Vec): Vec => ({ x: p.x * view.scale + view.x, y: p.y * view.scale + view.y })
export const toWorld = (view: View, p: Vec): Vec => ({ x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale })

export function drawPlan(context: CanvasRenderingContext2D, view: View, patio: Patio, options: PlanOptions = {}) {
  const at = (p: Vec) => toScreen(view, p)
  const trace = (line: Vec[]) => line.forEach((p, i) => (i ? context.lineTo(at(p).x, at(p).y) : context.moveTo(at(p).x, at(p).y)))
  const closed = patio.corners.length >= 3
  const { width, height } = context.canvas
  const ratio = context.getTransform().a || 1

  if (options.grid) {
    context.strokeStyle = '#a9a49a'
    context.lineWidth = 1
    context.beginPath()
    const start = toWorld(view, { x: 0, y: 0 })
    const end = toWorld(view, { x: width / ratio, y: height / ratio })
    for (let x = Math.ceil(start.x); x < end.x; x++) {
      context.moveTo(at({ x, y: 0 }).x, 0)
      context.lineTo(at({ x, y: 0 }).x, height / ratio)
    }
    for (let y = Math.ceil(start.y); y < end.y; y++) {
      context.moveTo(0, at({ x: 0, y }).y)
      context.lineTo(width / ratio, at({ x: 0, y }).y)
    }
    context.stroke()
  }

  if (patio.corners.length) {
    context.beginPath()
    trace(patio.corners)
    if (closed) {
      context.closePath()
      context.fillStyle = patio.surface === 'tile' ? '#d9ae98' : '#d3cfc5'
      context.fill()
    }
  }

  if (options.water && closed) {
    const { model, h } = options.water
    context.save()
    context.beginPath()
    trace(patio.corners)
    context.clip()
    const size = model.dx * view.scale + 0.6
    for (let cell = 0; cell < model.nx * model.ny; cell++) {
      const depth = h[cell]
      if (depth < 0.0006) continue
      const t = Math.min(1, depth / 0.025)
      context.fillStyle = `rgba(${Math.round(95 - 66 * t)}, ${Math.round(143 - 65 * t)}, ${Math.round(140 - 53 * t)}, ${0.45 + 0.5 * Math.min(1, depth / 0.006)})`
      const p = at({ x: model.originX + (cell % model.nx) * model.dx, y: model.originY + Math.floor(cell / model.nx) * model.dx })
      context.fillRect(p.x, p.y, size, size)
    }
    context.restore()
  }

  const chalk = (lines: Vec[][], colour: string, weight: number) => {
    context.strokeStyle = colour
    context.lineWidth = weight
    context.lineJoin = 'round'
    for (const line of lines) {
      context.beginPath()
      trace(line)
      context.stroke()
    }
  }
  if (options.old) chalk(options.old, '#6b6964', 1.2)
  if (options.chalk) {
    chalk(options.chalk, '#172125', 3.4)
    chalk(options.chalk, '#ffffff', 2)
  }

  patio.corners.forEach((_, edge) => {
    if (!closed && edge === patio.corners.length - 1) return
    const [a, b] = edgeEnds(patio.corners, edge)
    const open = patio.edges[edge] === 'open'
    context.strokeStyle = '#172125'
    context.lineWidth = open ? 2 : 6
    context.setLineDash(open ? [8, 6] : [])
    context.beginPath()
    trace([a, b])
    context.stroke()
    context.setLineDash([])
  })

  context.font = '700 14px Barlow Condensed, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const badge = (p: Vec, text: string, fill: string, ink = '#fff') => {
    const w = context.measureText(text).width + 10
    context.fillStyle = fill
    context.fillRect(p.x - w / 2, p.y - 9, w, 18)
    context.fillStyle = ink
    context.fillText(text, p.x, p.y + 1)
  }

  patio.doors.forEach((door, index) => {
    const [from, to] = doorSpan(patio, door)
    const [a, b] = edgeEnds(patio.corners, door.edge)
    context.strokeStyle = options.reached?.[index] ? '#d2401e' : '#f4f1ea'
    context.lineWidth = 8
    context.beginPath()
    trace([lerp(a, b, from), lerp(a, b, to)])
    context.stroke()
    badge(at(lerp(a, b, (from + to) / 2)), `D${index + 1}`, options.reached?.[index] ? '#d2401e' : '#172125')
  })

  if (patio.drain) {
    const p = at(patio.drain)
    const side = Math.max(14, 0.18 * view.scale)
    context.fillStyle = '#8d9396'
    context.fillRect(p.x - side / 2, p.y - side / 2, side, side)
    context.fillStyle = '#172125'
    for (let i = 0; i < 4; i++) context.fillRect(p.x - side / 2 + side * (0.14 + i * 0.22), p.y - side * 0.36, side * 0.08, side * 0.72)
  }

  if (options.labels) {
    patio.points.forEach((point, index) => {
      const p = at(point)
      context.fillStyle = '#172125'
      context.beginPath()
      context.arc(p.x, p.y, 4, 0, Math.PI * 2)
      context.fill()
      badge({ x: p.x, y: p.y - 15 }, `P${index + 1} · ${point.reading}`, '#f4f1ea', '#172125')
    })
  }

  if (!closed) {
    for (const corner of patio.corners) {
      const p = at(corner)
      context.fillStyle = '#172125'
      context.beginPath()
      context.arc(p.x, p.y, 6, 0, Math.PI * 2)
      context.fill()
    }
  }
}
