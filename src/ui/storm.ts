import { buildModel, type Model } from '../core/domain.ts'
import { contours } from '../core/contour.ts'
import { area, doorCentre } from '../core/geometry.ts'
import { fittingFall, propose, usualFall } from '../core/proposal.ts'
import { pondDepth } from '../core/run.ts'
import { missing } from '../core/store.ts'
import type { Patio, Vec } from '../core/types.ts'
import { drainOpening, leafMat, strayLeaves, sweep, drift, coverRadius, type Leaf } from '../render/leaves.ts'
import { drawPlan, fitView } from '../render/plan.ts'
import { Scene } from '../render/scene.ts'
import type { Reply, Request } from '../sim/protocol.ts'
import type { Frame } from '../sim/session.ts'
import { $, clock, element } from './dom.ts'
import { t } from './i18n.ts'
import { app, persist } from './state.ts'

const speed = 15
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-width: 760px)')

const canvas = $<HTMLCanvasElement>('#scene')
const handles = $('#handles')
const worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' })
const send = (request: Request) => worker.postMessage(request)

let scene: Scene | null = null
try {
  scene = new Scene(canvas)
} catch {
  scene = null
  handles.style.display = 'none'
}

let model: Model | null = null
let frame: Frame | null = null
let frames: Frame[] = []
let leaves: Leaf[] = []
let chalk: { current: Vec[][]; old: Vec[][] } = { current: [], old: [] }
let chalked = false
let runId = 0
let door = 0
let previousTime = 0
let loadedSurvey = ''
let baseline: Patio = structuredClone(app.patio)

export const startingPatio = () => baseline

const surveyOf = (patio: Patio) => JSON.stringify([patio.corners, patio.points])

let loaded = ''

export function sync(preroll: number) {
  if (app.mode === 'mine' && missing(app.mine)) app.mode = 'sample'
  if (JSON.stringify(app.patio) !== loaded) load(app.mode === 'sample' ? preroll : 0)
}

export function load(preroll = 0) {
  const patio = app.patio
  if (patio.corners.length < 3) return
  loaded = JSON.stringify(patio)
  const survey = surveyOf(patio)
  if (survey !== loadedSurvey) {
    loadedSurvey = survey
    chalk = { current: [], old: [] }
    baseline = structuredClone(patio)
    leaves = []
    if (patio.drain && patio.drainOpen < 0.5) leaves = leafMat(patio.drain)
    if (app.mode === 'sample' && patio.drain)
      leaves.push(...strayLeaves([{ x: 0.5, y: 3.1 }, { x: 5.4, y: 3.5 }, { x: 0.9, y: 0.45 }, { x: 2.6, y: 3.6 }, { x: 5.6, y: 0.5 }]))
  } else if (chalk.current.length) chalk = { current: [], old: chalk.current }
  chalked = false
  frame = null
  frames = []
  runId++
  model = buildModel(patio)
  door = Math.min(door, Math.max(0, patio.doors.length - 1))
  placeCamera(patio)
  scene?.setPatio(patio, model)
  scene?.setChalk(chalk.current, chalk.old)
  if (reduced.matches) send({ type: 'record', patio, storm: app.storm, run: runId })
  else send({ type: 'start', patio, storm: app.storm, preroll, run: runId })
  send({ type: 'speed', speed })
  buildHandles()
  refresh()
}

function placeCamera(patio: Patio) {
  if (!scene) return
  const xs = patio.corners.map(p => p.x)
  const ys = patio.corners.map(p => p.y)
  const wide = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys)
  scene.yaw = narrow.matches ? (wide ? Math.PI / 2 : 0) : -0.22
  scene.pitch = narrow.matches ? 1.24 : 0.74
  scene.insets = narrow.matches ? { left: 2, right: 2, top: 92, bottom: 8 } : { left: 16, right: 16, top: 78, bottom: 20 }
  scene.resize()
}

function changed() {
  loaded = JSON.stringify(app.patio)
  if (app.mode === 'mine') persist()
  model = buildModel(app.patio, model?.dx)
  scene?.setPatio(app.patio, model)
  if (reduced.matches) {
    runId++
    send({ type: 'record', patio: app.patio, storm: app.storm, run: runId })
  } else send({ type: 'tune', patio: app.patio })
  refresh()
}

const covered = () => {
  const drain = app.patio.drain
  return !!drain && leaves.some(leaf => Math.hypot(leaf.x - drain.x, leaf.y - drain.y) < coverRadius)
}

function syncLeaves() {
  if (!app.patio.drain) return
  const open = drainOpening(leaves, app.patio.drain)
  if (Math.abs(open - app.patio.drainOpen) > 0.05) {
    app.patio = { ...app.patio, drainOpen: open }
    changed()
  }
}

function sweepAll() {
  const drain = app.patio.drain
  if (!drain) return
  sweep(leaves, { x: drain.x - 0.3, y: drain.y - 0.1 }, { x: drain.x + 0.3, y: drain.y + 0.25 }, drain)
  if (reduced.matches) {
    for (let i = 0; i < 45; i++) drift(leaves, 1 / 30, app.patio.corners, () => ({ u: 0, v: 0, h: 0 }), drain)
    syncLeaves()
    refresh()
  }
}

function toggleLeaves() {
  const drain = app.patio.drain
  if (!drain) return
  if (covered()) return sweepAll()
  leaves = [...leaves.filter(leaf => Math.hypot(leaf.x - drain.x, leaf.y - drain.y) > 0.6), ...leafMat(drain)]
  syncLeaves()
}

function moveDrain(to: Vec) {
  const near = 0.1
  const xs = app.patio.corners.map(p => p.x)
  const ys = app.patio.corners.map(p => p.y)
  const x = Math.max(Math.min(...xs) + near, Math.min(Math.max(...xs) - near, to.x))
  const y = Math.max(Math.min(...ys) + near, Math.min(Math.max(...ys) - near, to.y))
  app.patio = { ...app.patio, drain: { x, y }, drainOpen: drainOpening(leaves, { x, y }) }
  changed()
}

const local = (event: PointerEvent) => {
  const box = canvas.getBoundingClientRect()
  return { x: event.clientX - box.left, y: event.clientY - box.top }
}

function drag(target: HTMLElement, event: PointerEvent) {
  if (!scene) return
  const current = scene
  target.setPointerCapture(event.pointerId)
  const start = local(event)
  let last = current.pick(start.x, start.y)
  const drain = app.patio.drain
  const nearDrain = !!drain && Math.hypot(last.x - drain.x, last.y - drain.y) < 1.1
  const mode = covered() && nearDrain ? 'sweep' : target.dataset.handle === 'drain' ? 'drain' : 'turn'
  let lastX = start.x
  let lastSent = 0
  const move = (next: PointerEvent) => {
    const point = local(next)
    const world = current.pick(point.x, point.y)
    if (mode === 'sweep') sweep(leaves, last, world, app.patio.drain!)
    else if (mode === 'drain' && next.timeStamp - lastSent > 90) {
      moveDrain(world)
      lastSent = next.timeStamp
    } else if (mode === 'turn') {
      current.yaw += (point.x - lastX) * -0.006
      current.fit()
    }
    lastX = point.x
    last = world
  }
  const up = (next: PointerEvent) => {
    const point = local(next)
    if (mode === 'drain' && Math.hypot(point.x - start.x, point.y - start.y) > 6) moveDrain(current.pick(point.x, point.y))
    if (mode === 'sweep' && reduced.matches) sweepAll()
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
}

const arrows: Record<string, Vec> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }

function buildHandles() {
  handles.replaceChildren()
  if (app.patio.drain) {
    const handle = element('button', { className: 'handle drainHandle' }, element('span'))
    handle.dataset.handle = 'drain'
    handle.addEventListener('pointerdown', event => drag(handle, event))
    handle.addEventListener('keydown', event => {
      const step = arrows[event.key]
      const drain = app.patio.drain!
      if (step) {
        event.preventDefault()
        const turn = scene?.yaw ?? 0
        moveDrain({
          x: drain.x + 0.1 * (step.x * Math.cos(turn) + step.y * Math.sin(turn)),
          y: drain.y + 0.1 * (-step.x * Math.sin(turn) + step.y * Math.cos(turn)),
        })
      } else if ((event.key === 'Enter' || event.key === ' ') && covered()) {
        event.preventDefault()
        sweepAll()
      }
    })
    handles.append(handle)
  }
  app.patio.doors.forEach((_, index) => {
    const chip = element('button', { className: 'handle doorHandle' }, element('b'), element('span'))
    chip.dataset.door = String(index)
    chip.addEventListener('click', () => {
      door = index
      refresh()
    })
    handles.append(chip)
  })
}

function placeHandles() {
  if (!scene || !model) return
  for (const handle of handles.children as HTMLCollectionOf<HTMLElement>) {
    const isDrain = handle.dataset.handle === 'drain'
    const index = Number(handle.dataset.door)
    const world = isDrain ? app.patio.drain : app.patio.doors[index] && doorCentre(app.patio, app.patio.doors[index])
    if (!world) continue
    const at = scene.project(world, isDrain ? 0.03 : 0.42)
    const half = handle.offsetWidth / 2 + 4
    const x = isDrain ? at.x : Math.max(half, Math.min(canvas.clientWidth - half, at.x))
    handle.style.transform = `translate(${x}px, ${at.y}px) translate(-50%, ${isDrain ? '-50%' : '-100%'})`
  }
}

const format = (value: number) => Math.round(value).toLocaleString(app.lang === 'es' ? 'es' : 'en')

function status(current: Frame) {
  if (covered()) return t('covered')
  if (current.raining)
    return t('raining', { rate: app.storm.rate, area: area(app.patio.corners).toFixed(1), flow: ((app.storm.rate * area(app.patio.corners)) / 60).toFixed(1) })
  return current.settled ? t('chalked') : t('stopped')
}

export function refresh() {
  const patio = app.patio
  const current = frame
  $('#status').textContent = current ? status(current) : t('pouring')
  const tight = patio.fall === null ? undefined : propose(patio, patio.fall)
  const limit = tight && (tight.limitedBy ?? tight.tightDoors[0]?.door)
  $('#note').textContent =
    typeof limit === 'number'
      ? t('aboveSill', { door: limit + 1 })
      : patio.fall !== null && patio.fall < usualFall
        ? t('flatShort', { n: Math.round(patio.fall * 1000) })
        : scene ? (model ? t('heightsNote', { n: Math.round(levelScale()) }) : '') : t('noGl')
  $('#drawMine').textContent = app.mode === 'sample' ? t('drawMine') : t('sample')
  const time = current?.time ?? 0
  const rainSeconds = app.storm.minutes * 60
  $('#minutes').textContent = clock(time)
  const fill = Math.min(1, time / rainSeconds)
  $('#fill').style.setProperty('--fill', String(fill))
  $('.tube').setAttribute('aria-valuenow', String(Math.round(fill * 100)))
  $('#litres').textContent = format((current?.volumes.rain ?? 0) * 1000)
  $('#standing').textContent = format((current?.volumes.stored ?? 0) * 1000)
  $('#drained').textContent = format((current?.volumes.drained ?? 0) * 1000)
  const through = patio.edges.includes('open')
  $('#indoors').textContent = format(((through ? current?.volumes.spilled : current?.volumes.indoors) ?? 0) * 1000)
  $<HTMLButtonElement>('#stop').disabled = !current?.raining || reduced.matches

  for (const button of document.querySelectorAll<HTMLButtonElement>('#rates button'))
    button.setAttribute('aria-pressed', String(Number(button.dataset.rate) === app.storm.rate))
  const custom = $<HTMLInputElement>('#custom')
  if (document.activeElement !== custom) custom.value = String(app.storm.rate)

  $<HTMLButtonElement>('#leaves').textContent = covered() ? t('wipe') : t('cover')
  $<HTMLButtonElement>('#leaves').disabled = !patio.drain

  $('#sillSet').hidden = patio.doors.length === 0
  const selected = patio.doors[door]
  if (selected) {
    $('#sillLegend').textContent = `${t('door')} ${door + 1} · ${t('sill')}`
    $('#doorPick').textContent = `D${door + 1}`
    $('#sillValue').textContent = `${selected.sill} mm`
  }
  $('#recut').textContent = patio.fall === null ? t('asMeasured') : t('recut')
  $('#recut').setAttribute('aria-pressed', String(patio.fall !== null))
  $<HTMLButtonElement>('#recut').disabled = !patio.drain
  const fall = $<HTMLInputElement>('#fall')
  fall.disabled = patio.fall === null
  fall.setAttribute('aria-label', t('fall'))
  $('#fallValue').textContent = `${fall.value} mm/m`

  for (const chip of handles.querySelectorAll<HTMLElement>('.doorHandle')) {
    const index = Number(chip.dataset.door)
    const fitted = patio.doors[index]
    if (!fitted) continue
    const state = current?.doors[index]
    const reached = !!state && state.reachedAt !== null
    chip.classList.toggle('alarm', reached)
    chip.setAttribute('aria-pressed', String(index === door))
    chip.querySelector('b')!.textContent = `${t('door')} ${index + 1}`
    chip.querySelector('span')!.textContent = !state
      ? ''
      : reached
        ? `${t('atSill')} ${clock(state.reachedAt!)}`
        : `${Math.max(0, Math.ceil(Math.min(state.margin, fitted.sill / 1000 + 0.5) * 1000))} ${t('spare')}`
  }
  const drainHandle = handles.querySelector<HTMLElement>('.drainHandle')
  if (drainHandle) {
    drainHandle.setAttribute('aria-label', covered() ? t('wipe') : t('drain'))
    drainHandle.querySelector('span')!.textContent = covered() ? t('wipe') : t('drain')
  }

  const scrub = $<HTMLInputElement>('#scrub')
  scrub.hidden = !reduced.matches
}

function levelScale() {
  if (!model) return 1
  let low = Infinity
  let high = -Infinity
  model.z.forEach((z, cell) => {
    if (!model!.inside[cell]) return
    low = Math.min(low, z)
    high = Math.max(high, z)
  })
  return Math.min(6, 0.4 / Math.max(high - low, 1e-4))
}

function show(next: Frame) {
  if (document.body.dataset.screen !== 'storm') return
  frame = next
  scene?.setFrame(next)
  if (next.settled && !chalked && model) {
    chalked = true
    chalk.current = contours(model, next.h, pondDepth)
    scene?.setChalk(chalk.current, chalk.old)
  }
  refresh()
}

worker.onmessage = ({ data }: MessageEvent<Reply>) => {
  if (data.type === 'frame' && data.run === runId) show(data.frame)
  if (data.type === 'frames' && data.run === runId) {
    frames = data.frames
    const scrub = $<HTMLInputElement>('#scrub')
    scrub.max = String(frames.length - 1)
    scrub.value = scrub.max
    chalked = false
    show(frames[frames.length - 1])
  }
}

function flat() {
  const context = canvas.getContext('2d')
  if (!context || !model) return
  const ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.width = canvas.clientWidth * ratio
  canvas.height = canvas.clientHeight * ratio
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  drawPlan(context, fitView(app.patio, canvas.clientWidth, canvas.clientHeight, 70), app.patio, {
    water: frame ? { model, h: frame.h } : undefined,
    chalk: chalk.current,
    old: chalk.old,
  })
}

function animate(now: number) {
  const step = Math.min(0.05, (now - previousTime) / 1000 || 0)
  previousTime = now
  if (document.body.dataset.screen === 'storm') {
    if (scene) {
      if (!reduced.matches && leaves.length) {
        const current = scene
        drift(leaves, step, app.patio.corners, p => current.flowAt(p), app.patio.drain)
        syncLeaves()
      }
      const rain = frame?.raining && !reduced.matches ? Math.min(1, 0.25 + app.storm.rate / 90) : 0
      scene.adapt(step * 1000)
      scene.render({ time: now / 1000, rain, leaves, motion: !reduced.matches, step })
      placeHandles()
    } else flat()
  }
  requestAnimationFrame(animate)
}

function setRate(rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) return
  app.storm = { ...app.storm, rate: Math.min(200, rate) }
  persist()
  if (reduced.matches || (frame && !frame.raining)) load()
  else {
    send({ type: 'storm', storm: app.storm })
    refresh()
  }
}

export function setUpStorm(onDraw: () => void) {
  canvas.addEventListener('pointerdown', event => drag(canvas, event))
  canvas.addEventListener('keydown', event => {
    if (!scene || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    scene.yaw += event.key === 'ArrowLeft' ? 0.12 : -0.12
    scene.fit()
  })
  for (const button of document.querySelectorAll<HTMLButtonElement>('#rates button'))
    button.addEventListener('click', () => setRate(Number(button.dataset.rate)))
  $<HTMLInputElement>('#custom').addEventListener('change', event => setRate(Number((event.target as HTMLInputElement).value)))
  $('#leaves').addEventListener('click', toggleLeaves)
  $('#doorPick').addEventListener('click', () => {
    door = (door + 1) % app.patio.doors.length
    refresh()
  })
  const sill = (by: number) => {
    const doors = app.patio.doors.map((d, i) => (i === door ? { ...d, sill: Math.max(0, Math.min(200, d.sill + by)) } : d))
    app.patio = { ...app.patio, doors }
    changed()
  }
  $('#sillDown').addEventListener('click', () => sill(-5))
  $('#sillUp').addEventListener('click', () => sill(5))
  const fall = $<HTMLInputElement>('#fall')
  const recut = (value: number | null) => {
    app.patio = { ...app.patio, fall: value }
    if (app.mode === 'mine') persist()
    load()
  }
  $('#recut').addEventListener('click', () => {
    if (app.patio.fall !== null) return recut(null)
    const fitted = fittingFall(app.patio, 0.015).fall
    fall.value = String(Math.round(fitted * 1000))
    recut(fitted)
  })
  fall.addEventListener('change', () => recut(Number(fall.value) / 1000))
  fall.addEventListener('input', refresh)
  $('#again').addEventListener('click', () => load())
  $('#stop').addEventListener('click', () => send({ type: 'stop' }))
  $('#drawMine').addEventListener('click', onDraw)
  $<HTMLInputElement>('#scrub').addEventListener('input', event => {
    const picked = frames[Number((event.target as HTMLInputElement).value)]
    if (picked) show(picked)
  })
  new ResizeObserver(() => {
    if (!canvas.clientWidth) return
    if (model) placeCamera(app.patio)
  }).observe(canvas)
  reduced.addEventListener('change', () => load())
  requestAnimationFrame(animate)
}
