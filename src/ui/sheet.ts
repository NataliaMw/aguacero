import { buildModel } from '../core/domain.ts'
import { contours } from '../core/contour.ts'
import { area } from '../core/geometry.ts'
import { propose, sillLifts, usualFall } from '../core/proposal.ts'
import { pondDepth } from '../core/run.ts'
import type { Patio } from '../core/types.ts'
import { drawPlan, fitView } from '../render/plan.ts'
import type { Reply, Request } from '../sim/protocol.ts'
import type { Frame } from '../sim/session.ts'
import { $, clock, element } from './dom.ts'
import { getLang, t } from './i18n.ts'
import { app } from './state.ts'
import { startingPatio } from './storm.ts'

const worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' })
const cache = new Map<string, Promise<Frame>>()
const waiting = new Map<string, (frame: Frame) => void>()
const defaultFall = 0.015

worker.onmessage = ({ data }: MessageEvent<Reply>) => {
  if (data.type !== 'solved') return
  waiting.get(data.id)?.(data.frame)
  waiting.delete(data.id)
}

function solve(patio: Patio) {
  const id = JSON.stringify([patio, app.storm])
  if (!cache.has(id))
    cache.set(
      id,
      new Promise(resolve => {
        waiting.set(id, resolve)
        worker.postMessage({ type: 'solve', patio, storm: app.storm, id } satisfies Request)
      }),
    )
  return cache.get(id)!
}

const number = (value: number, digits = 0) =>
  value.toLocaleString(getLang(), { minimumFractionDigits: digits, maximumFractionDigits: digits })

function plan(selector: string, patio: Patio, frame: Frame | null) {
  const canvas = $<HTMLCanvasElement>(selector)
  const width = 360
  const height = 270
  canvas.width = width * 2
  canvas.height = height * 2
  const context = canvas.getContext('2d')!
  context.setTransform(2, 0, 0, 2, 0, 0)
  const model = buildModel(patio)
  drawPlan(context, fitView(patio, width, height, 14), patio, {
    water: frame ? { model, h: frame.h } : undefined,
    chalk: frame ? contours(model, frame.h, pondDepth) : [],
    reached: frame?.doors.map(d => d.reachedAt !== null),
    labels: selector === '#before',
  })
}

function table(selector: string, head: string[], rows: string[][]) {
  $(selector).replaceChildren(
    element('thead', {}, element('tr', {}, ...head.map(text => element('th', {}, text)))),
    element('tbody', {}, ...rows.map(row => element('tr', {}, ...row.map((text, i) => element(i ? 'td' : 'th', {}, text))))),
  )
}

export async function showSheet() {
  const after0 = app.patio
  if (after0.corners.length < 3) return
  const start = startingPatio()
  const changed = JSON.stringify(start) !== JSON.stringify(after0)
  const proposing = !changed && !!after0.drain
  const before = proposing ? { ...start, drainOpen: 1 } : start
  const proposal = propose(before, after0.fall ?? defaultFall)
  const fall = proposal?.fall ?? defaultFall
  const after = proposing ? { ...before, fall } : after0
  const percent = number(fall * 100, 1)
  const asIs = proposing && start.drainOpen < 0.5 ? start : null
  const head = ['', ...(asIs ? [t('asIs')] : []), t('before'), t('after')]

  $('#sheetMeta').textContent = `${new Date().toLocaleDateString(getLang())} · ${t('area')} ${number(area(before.corners), 1)} m² · ${t('stormLine', { rate: app.storm.rate, min: app.storm.minutes })}`
  const leaves = (patio: Patio) => (patio.drain && patio.drainOpen < 0.5 ? `, ${t('leavesOn')}` : '')
  $('#beforeText').textContent = proposing ? `${t('before')}: ${t('drainClear')}` : `${t('before')}${leaves(before)}`
  $('#afterText').textContent = `${t('after')}: ${proposing ? `${t('proposed', { n: percent })}, ${t('drainClear')}` : `${t('asNow')}${leaves(after)}`}`
  plan('#before', before, null)
  plan('#after', after, null)
  table('#results', head, [[t('working'), ...head.slice(1).map(() => '')]])
  table(
    '#points',
    [t('point'), t('measured'), t('target'), t('change')],
    (proposal?.points ?? []).map(p => [
      p.label,
      String(p.reading),
      String(p.proposedReading),
      p.change === 0 ? t('none') : `${Math.abs(p.change)} ${p.change > 0 ? t('addScreed') : t('cut')}`,
    ]),
  )
  const high = proposal?.points.reduce((a, b) => (b.run > a.run ? b : a))
  $('#notes').replaceChildren(
    ...(high ? [element('p', { className: 'plain' }, t('highLow', { point: high.label, mm: Math.round(high.run * fall * 1000), m: number(high.run, 1) }))] : []),
    ...(proposal && proposal.limitedBy !== null ? [element('p', { className: 'plain' }, t('limited', { door: proposal.limitedBy + 1, n: percent }))] : []),
    ...(proposal && fall < usualFall
      ? [element('p', {}, t('flat', { n: percent })), ...sillLifts(before).map(d => element('p', {}, t('lift', { door: d.door + 1, mm: d.lift })))]
      : []),
    ...(proposal?.tightDoors ?? []).map(d => element('p', {}, t('tight', { door: d.door + 1, mm: d.shortBy }))),
  )

  const [first, second, current] = await Promise.all([solve(before), solve(after), asIs ? solve(asIs) : null])
  plan('#before', before, first)
  plan('#after', after, second)
  const door = (frame: Frame, index: number) => {
    const state = frame.doors[index]
    if (!state) return ''
    if (state.reachedAt !== null) return `${t('reached')} ${clock(state.reachedAt)}`
    const closest = (state.margin + state.depth - state.peak) * 1000
    return t('spareSill', { mm: number(Math.max(0, closest)) })
  }
  const frames = [...(current ? [current] : []), first, second]
  table('#results', head, [
    [t('ponded'), ...frames.map(frame => `${number(frame.ponded, 1)} m²`)],
    [t('standingL'), ...frames.map(frame => `${number(frame.volumes.stored * 1000)} L`)],
    ...before.doors.map((_, i) => [`${t('door')} ${i + 1}`, ...frames.map(frame => door(frame, i))]),
  ])
  document.body.dataset.sheetReady = 'true'
}

export const setUpSheet = () => $('#print').addEventListener('click', () => window.print())
