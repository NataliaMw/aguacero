import { samplePatio, sampleStorm } from '../core/sample.ts'
import { emptyPatio, parseSaved } from '../core/store.ts'
import type { Patio, Storm } from '../core/types.ts'
import { setLang, type Lang } from './i18n.ts'

const key = 'aguacero.v1'
const langKey = 'aguacero.lang'

export type Screen = 'storm' | 'trace' | 'sheet'

const read = (name: string) => {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

export const write = (name: string, value: string) => {
  try {
    localStorage.setItem(name, value)
  } catch {
    return
  }
}

const saved = parseSaved(read(key))

export const app = {
  mine: saved?.patio ?? emptyPatio(),
  sample: samplePatio(),
  storm: saved?.storm ?? (sampleStorm() as Storm),
  mode: (saved?.patio.corners.length ? 'mine' : 'sample') as 'mine' | 'sample',
  lang: (read(langKey) ?? (navigator.language.startsWith('es') ? 'es' : 'en')) as Lang,
  get patio(): Patio {
    return this.mode === 'mine' ? this.mine : this.sample
  },
  set patio(next: Patio) {
    if (this.mode === 'mine') this.mine = next
    else this.sample = next
  },
}

setLang(app.lang)

export const persist = () => write(key, JSON.stringify({ patio: app.mine, storm: app.storm }))

export const toggleLang = () => {
  app.lang = app.lang === 'en' ? 'es' : 'en'
  setLang(app.lang)
  write(langKey, app.lang)
}
