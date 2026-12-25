import { $ } from './ui/dom.ts'
import { t, type Key } from './ui/i18n.ts'
import { showSheet, setUpSheet } from './ui/sheet.ts'
import { app, persist, toggleLang, type Screen } from './ui/state.ts'
import { load, refresh, setUpStorm, sync } from './ui/storm.ts'
import { draw, enterTrace, setUpTrace } from './ui/trace.ts'

const prerollSeconds = 250

function translate() {
  document.documentElement.lang = app.lang
  for (const node of document.querySelectorAll<HTMLElement>('[data-t]')) node.textContent = t(node.dataset.t as Key)
  for (const node of document.querySelectorAll<HTMLElement>('[data-go]')) node.textContent = t(node.dataset.go as Key)
  $('#lang').textContent = t('other')
}

function go(screen: Screen) {
  document.body.dataset.screen = screen
  for (const node of document.querySelectorAll<HTMLElement>('[data-go]'))
    node.setAttribute('aria-current', node.dataset.go === screen ? 'page' : 'false')
  if (screen === 'trace') {
    app.mode = 'mine'
    enterTrace()
  } else sync(prerollSeconds)
  if (screen === 'sheet') void showSheet()
}

for (const node of document.querySelectorAll<HTMLElement>('[data-go]'))
  node.addEventListener('click', () => go(node.dataset.go as Screen))

$('#lang').addEventListener('click', () => {
  toggleLang()
  translate()
  refresh()
  if (document.body.dataset.screen === 'trace') draw()
  if (document.body.dataset.screen === 'sheet') void showSheet()
})

setUpStorm(() => {
  if (app.mode === 'sample') {
    go('trace')
  } else {
    app.mode = 'sample'
    load(prerollSeconds)
  }
})
setUpTrace(() => {
  app.mode = 'mine'
  persist()
  go('storm')
  load()
})
setUpSheet()
translate()
go('storm')
