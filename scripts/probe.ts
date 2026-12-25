import { buildModel } from '../src/core/domain.ts'
import { Run } from '../src/core/run.ts'
import { samplePatio, sampleStorm } from '../src/core/sample.ts'

const show = (run: Run, label: string) => {
  const { nx, ny, inside } = run.model
  const v = run.volumes()
  console.log(label, 't', run.flow.time.toFixed(0), 'rain', (v.rain * 1000).toFixed(0), 'stored', (v.stored * 1000).toFixed(0), 'drain', (v.drained * 1000).toFixed(0), 'in', (v.indoors * 1000).toFixed(0), 'doors', run.doors.map((d, i) => `${(d.depth * 1000).toFixed(1)}mm margin ${(run.margin(i, d.depth) * 1000).toFixed(1)} at ${d.reachedAt?.toFixed(0)}`).join(' | '))
  for (let j = 0; j < ny; j += Math.ceil(ny / 20)) {
    let line = ''
    for (let i = 0; i < nx; i += Math.ceil(nx / 60)) {
      const h = run.flow.h[j * nx + i] * 1000
      line += !inside[j * nx + i] ? ' ' : h < 1 ? '.' : h < 2 ? ':' : String(Math.min(9, Math.floor(h / 4)))
    }
    console.log(line)
  }
}

const run = new Run(buildModel(samplePatio()), sampleStorm())
run.advance(330)
show(run, 'clogged')
run.model.drainOpen = 1
run.advance(30)
show(run, 'clear 30s')
