import { area, crossesItself, distance, edgeEnds, nearestEdge, inPolygon, doorCentre } from '../core/geometry.ts'
import { calibrate, emptyPatio, missing, rectangle } from '../core/store.ts'
import type { Patio, Vec } from '../core/types.ts'
import { drawPlan, fitView, toScreen, toWorld, type View } from '../render/plan.ts'
import { $, element } from './dom.ts'
import { t, type Key } from './i18n.ts'
import { app, persist } from './state.ts'

type Tool = 'outline' | 'length' | 'drain' | 'doors' | 'walls' | 'heights'

const tools: Tool[] = ['outline', 'length', 'drain', 'doors', 'walls', 'heights']
const hints: Record<Tool, Key> = { outline: 'hintOutline', length: 'hintLength', drain: 'hintDrain', doors: 'hintDoors', walls: 'hintWalls', heights: 'hintHeights' }

const canvas = $<HTMLCanvasElement>('#plan')
const loupe = $<HTMLCanvasElement>('#loupe')
const entry = $<HTMLFormElement>('#entry')

let tool: Tool = 'outline'
let drawing: Vec[] = []
let view: View = { scale: 50, x: 40, y: 40 }
let history: Patio[] = []
let cursor: Vec | null = null
let warning: Key | null = null

const closed = () => app.mine.corners.length >= 3
const shown = (): Patio => (closed() ? app.mine : { ...app.mine, corners: drawing, edges: drawing.map(() => 'wall') })

function commit(next: Patio) {
  history.push(app.mine)
  app.mine = next
  persist()
}

export function frameView() {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (!width || drawing.length) return
  view = fitView(app.mine, width, height, 38, width < height ? { width: 6, height: 8 } : { width: 10, height: 7 })
}

function paint(context: CanvasRenderingContext2D, using: View) {
  drawPlan(context, using, shown(), { labels: true, grid: true })
}

const toolButtons = tools.map(name => {
  const button = element('button', { type: 'button' })
  button.dataset.tool = name
  button.addEventListener('click', () => pickTool(name))
  return button
})
$('#tools').append(...toolButtons)

export function draw() {
  const ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.width = canvas.clientWidth * ratio
  canvas.height = canvas.clientHeight * ratio
  const context = canvas.getContext('2d')!
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  paint(context, view)
  if (cursor) {
    const p = toScreen(view, cursor)
    context.strokeStyle = '#d2401e'
    context.lineWidth = 2
    context.strokeRect(p.x - 7, p.y - 7, 14, 14)
    context.beginPath()
    context.moveTo(p.x - 16, p.y)
    context.lineTo(p.x + 16, p.y)
    context.moveTo(p.x, p.y - 16)
    context.lineTo(p.x, p.y + 16)
    context.stroke()
  }
  $('#hint').textContent = t(warning ?? hints[tool])
  tools.forEach((name, index) => {
    const button = toolButtons[index]
    button.replaceChildren(element('b', {}, String(index + 1)), t(name))
    button.setAttribute('aria-pressed', String(name === tool))
    button.disabled = name !== 'outline' && !closed()
  })
  $('#rectForm').hidden = closed() || drawing.length > 0
  $('#undo').toggleAttribute('disabled', drawing.length === 0 && history.length === 0)
  for (const button of document.querySelectorAll<HTMLButtonElement>('#surface button'))
    button.setAttribute('aria-pressed', String(button.dataset.surface === app.mine.surface))
  const lacking = missing(app.mine)
  $('#pour').setAttribute('aria-disabled', String(lacking !== null))
}

function pickTool(next: Tool) {
  tool = next
  entry.hidden = true
  draw()
}

function ask(label: string, value: number, step: number, save: (value: number) => void, remove?: () => void) {
  const input = element('input', { type: 'number', step: String(step), value: value ? String(value) : '', required: true, inputMode: 'decimal' })
  const actions: Node[] = [element('button', { className: 'solid' }, t('save'))]
  if (remove) {
    const button = element('button', { type: 'button' }, t('remove'))
    button.addEventListener('click', () => {
      remove()
      entry.hidden = true
      draw()
    })
    actions.push(button)
  }
  entry.replaceChildren(element('label', {}, element('span', {}, label), input), ...actions)
  entry.onsubmit = event => {
    event.preventDefault()
    const parsed = Number(input.value.replace(',', '.'))
    if (!Number.isFinite(parsed)) return
    save(parsed)
    entry.hidden = true
    draw()
  }
  entry.hidden = false
  input.focus()
  input.select()
}

function snap(point: Vec) {
  const previous = drawing[drawing.length - 1]
  if (!previous) return point
  const snapped = { ...point }
  const first = drawing[0]
  const reach = 14 / view.scale
  if (Math.abs(point.x - previous.x) < reach) snapped.x = previous.x
  if (Math.abs(point.y - previous.y) < reach) snapped.y = previous.y
  if (drawing.length > 2 && Math.abs(snapped.x - first.x) < reach) snapped.x = first.x
  if (drawing.length > 2 && Math.abs(snapped.y - first.y) < reach) snapped.y = first.y
  return snapped
}

function closeShape() {
  if (drawing.length < 3) return
  if (crossesItself(drawing) || area(drawing) < 0.5) {
    drawing = []
    warning = 'badShape'
    draw()
    return
  }
  commit({ ...app.mine, corners: drawing, edges: drawing.map(() => 'wall') })
  drawing = []
  frameView()
  pickTool('length')
}

function tapOutline(point: Vec) {
  if (closed()) return
  const first = drawing[0]
  if (first && drawing.length > 2 && distance(toScreen(view, first), toScreen(view, point)) < 26) return closeShape()
  drawing.push(snap(point))
}

function tapLength(point: Vec) {
  const { edge, distance: away } = nearestEdge(point, app.mine.corners)
  if (away * view.scale > 40) return
  const [a, b] = edgeEnds(app.mine.corners, edge)
  ask(t('sideLength'), Math.round(distance(a, b) * 100) / 100, 0.01, metres => {
    if (metres < 0.2 || metres > 60) return
    commit(calibrate(app.mine, edge, metres))
    frameView()
    tool = 'drain'
  })
}

function tapDoors(point: Vec) {
  const patio = app.mine
  const index = patio.doors.findIndex(door => distance(toScreen(view, doorCentre(patio, door)), toScreen(view, point)) < 30)
  if (index >= 0) return editDoor(index)
  const hit = nearestEdge(point, patio.corners)
  if (hit.distance * view.scale > 40) return
  commit({ ...patio, edges: patio.edges.map((kind, i) => (i === hit.edge ? 'wall' : kind)), doors: [...patio.doors, { edge: hit.edge, t: hit.t, width: 0.9, sill: 20 }] })
  editDoor(app.mine.doors.length - 1)
}

function editDoor(index: number) {
  const update = (change: Partial<Patio['doors'][number]>) =>
    commit({ ...app.mine, doors: app.mine.doors.map((door, i) => (i === index ? { ...door, ...change } : door)) })
  ask(
    `D${index + 1} · ${t('sillHeight')}`,
    app.mine.doors[index].sill,
    1,
    sill => update({ sill: Math.max(0, Math.min(300, sill)) }),
    () => commit({ ...app.mine, doors: app.mine.doors.filter((_, i) => i !== index) }),
  )
  const width = element('input', { type: 'number', step: '0.05', min: '0.4', max: '6', value: String(app.mine.doors[index].width), inputMode: 'decimal' })
  width.addEventListener('change', () => {
    update({ width: Math.max(0.4, Math.min(6, Number(width.value) || 0.9)) })
    draw()
  })
  entry.children[0].after(element('label', {}, element('span', {}, t('doorWidth')), width))
}

function tapHeights(point: Vec) {
  const patio = app.mine
  const index = patio.points.findIndex(p => distance(toScreen(view, p), toScreen(view, point)) < 28)
  if (index < 0 && !inPolygon(point, patio.corners) && nearestEdge(point, patio.corners).distance * view.scale > 20) return
  const target = index >= 0 ? patio.points[index] : { ...point, reading: 0 }
  ask(
    `P${index >= 0 ? index + 1 : patio.points.length + 1} · ${t('reading')}`,
    target.reading,
    1,
    reading => {
      const points = [...app.mine.points]
      points[index >= 0 ? index : points.length] = { x: target.x, y: target.y, reading: Math.max(-2000, Math.min(2000, reading)) }
      commit({ ...app.mine, points })
    },
    index >= 0 ? () => commit({ ...app.mine, points: app.mine.points.filter((_, i) => i !== index) }) : undefined,
  )
}

function tap(point: Vec) {
  entry.hidden = true
  warning = null
  entry.classList.toggle('top', toScreen(view, point).y > canvas.clientHeight / 2)
  if (!closed()) {
    const corners = drawing.length
    tapOutline(point)
    if (!closed() && !drawing.length && corners > 2) return
    return draw()
  }
  if (tool === 'length') tapLength(point)
  else if (tool === 'drain') {
    if (inPolygon(point, app.mine.corners)) commit({ ...app.mine, drain: point, drainOpen: 1 })
  } else if (tool === 'doors') tapDoors(point)
  else if (tool === 'walls') {
    const hit = nearestEdge(point, app.mine.corners)
    if (hit.distance * view.scale <= 40)
      commit({
        ...app.mine,
        edges: app.mine.edges.map((kind, i) => (i === hit.edge ? (kind === 'wall' ? 'open' : 'wall') : kind)),
        doors: app.mine.doors.filter(door => door.edge !== hit.edge || app.mine.edges[hit.edge] !== 'wall'),
      })
  } else if (tool === 'heights') tapHeights(point)
  draw()
}

const local = (event: PointerEvent) => {
  const box = canvas.getBoundingClientRect()
  return { x: event.clientX - box.left, y: event.clientY - box.top }
}

function magnify(at: Vec) {
  const context = loupe.getContext('2d')!
  const zoom = 2.2
  const size = 130
  const world = toWorld(view, at)
  context.setTransform(2, 0, 0, 2, 0, 0)
  context.clearRect(0, 0, size, size)
  context.fillStyle = '#bdb8ae'
  context.fillRect(0, 0, size, size)
  paint(context, { scale: view.scale * zoom, x: size / 2 - world.x * view.scale * zoom, y: size / 2 - world.y * view.scale * zoom })
  context.strokeStyle = '#172125'
  context.lineWidth = 1.5
  context.beginPath()
  context.moveTo(size / 2 - 14, size / 2)
  context.lineTo(size / 2 + 14, size / 2)
  context.moveTo(size / 2, size / 2 - 14)
  context.lineTo(size / 2, size / 2 + 14)
  context.stroke()
  const above = at.y - size - 40
  loupe.style.left = `${Math.max(4, Math.min(canvas.clientWidth - size - 4, at.x - size / 2))}px`
  loupe.style.top = `${above > 4 ? above : at.y + 60}px`
  loupe.style.display = 'block'
}

function steer(event: KeyboardEvent) {
  const stride = event.shiftKey ? 1 : 0.1
  const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const move = moves[event.key]
  if (!move && event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  cursor ??= toWorld(view, { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 })
  if (move) {
    cursor = { x: Math.round((cursor.x + move[0] * stride) * 10) / 10, y: Math.round((cursor.y + move[1] * stride) * 10) / 10 }
    draw()
  } else tap(cursor)
}

export function setUpTrace(onPour: () => void) {
  let pressed = false
  canvas.tabIndex = 0
  canvas.addEventListener('keydown', steer)
  canvas.addEventListener('blur', () => {
    if (!cursor) return
    cursor = null
    draw()
  })
  canvas.addEventListener('pointerdown', event => {
    pressed = true
    cursor = null
    canvas.setPointerCapture(event.pointerId)
    if (event.pointerType === 'touch') magnify(local(event))
  })
  canvas.addEventListener('pointermove', event => {
    if (pressed && event.pointerType === 'touch') magnify(local(event))
  })
  canvas.addEventListener('pointerup', event => {
    if (!pressed) return
    pressed = false
    loupe.style.display = 'none'
    tap(toWorld(view, local(event)))
  })
  canvas.addEventListener('pointercancel', () => {
    pressed = false
    loupe.style.display = 'none'
  })
  $('#rectForm').addEventListener('submit', event => {
    event.preventDefault()
    const width = Number($<HTMLInputElement>('#rectWidth').value)
    const depth = Number($<HTMLInputElement>('#rectDepth').value)
    if (!(width >= 0.5 && depth >= 0.5 && width <= 40 && depth <= 40)) return
    commit({ ...rectangle(width, depth), surface: app.mine.surface })
    drawing = []
    frameView()
    pickTool('drain')
  })
  $('#undo').addEventListener('click', () => {
    if (drawing.length) drawing.pop()
    else app.mine = history.pop() ?? app.mine
    entry.hidden = true
    persist()
    frameView()
    draw()
  })
  $('#clear').addEventListener('click', () => {
    history.push(app.mine)
    app.mine = emptyPatio()
    drawing = []
    persist()
    frameView()
    pickTool('outline')
  })
  for (const button of document.querySelectorAll<HTMLButtonElement>('#surface button'))
    button.addEventListener('click', () => {
      commit({ ...app.mine, surface: button.dataset.surface as Patio['surface'] })
      draw()
    })
  $('#pour').addEventListener('click', () => {
    const lacking = missing(app.mine)
    if (lacking) $('#hint').textContent = t(lacking)
    else onPour()
  })
  new ResizeObserver(() => {
    if (!canvas.clientWidth) return
    frameView()
    draw()
  }).observe(canvas)
}

export function enterTrace() {
  tool = closed() ? 'heights' : 'outline'
  entry.hidden = true
  frameView()
  draw()
}
