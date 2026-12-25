import type { Run } from '../core/run.ts'
import type { Reply, Request } from './protocol.ts'
import { frameOf, record, retune, startRun } from './session.ts'

const tickMs = 40
const budgetMs = 30
const catchUpBudgetMs = 90
const drainOutSeconds = 45

let run: Run | null = null
let runId = 0
let speed = 15
let extra = 0
let dirty = false
let catchUp = 0

const send = (reply: Reply) => postMessage(reply)

function tick() {
  if (run) {
    const pace = (speed * tickMs) / 1000
    const due = catchUp > 0 ? catchUp : run.settled ? Math.min(extra, pace) : pace
    if (due > 0) {
      const until = performance.now() + (catchUp > 0 ? catchUpBudgetMs : budgetMs)
      let left = due
      while (left > 1e-6 && performance.now() < until) {
        const chunk = Math.min(left, 0.4)
        run.advance(chunk)
        left -= chunk
      }
      if (catchUp > 0) catchUp = Math.max(0, left)
      else if (run.settled) extra = Math.max(0, extra - (due - left))
      dirty = true
    }
    if (dirty) send({ type: 'frame', frame: frameOf(run), run: runId })
    dirty = false
  }
  setTimeout(tick, catchUp > 0 ? 0 : tickMs)
}

onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === 'start') {
    run = startRun(data.patio, data.storm)
    catchUp = data.preroll
    runId = data.run
    extra = 0
    dirty = true
  } else if (data.type === 'record') {
    run = null
    send({ type: 'frames', frames: record(data.patio, data.storm), run: data.run })
  } else if (data.type === 'solve') {
    const solved = startRun(data.patio, data.storm)
    while (!solved.settled) solved.advance(30)
    send({ type: 'solved', frame: frameOf(solved), id: data.id })
  } else if (data.type === 'speed') speed = data.speed
  else if (run) {
    if (data.type === 'tune') {
      retune(run, data.patio)
      extra = drainOutSeconds
    } else if (data.type === 'storm') run.storm = data.storm
    else run.stopRain()
    dirty = true
  }
}

tick()
