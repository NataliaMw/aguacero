import { cpSync } from 'node:fs'

for (const [from, to] of [
  ['index.html', 'dist/index.html'],
  ['style.css', 'dist/style.css'],
  ['public/fonts', 'dist/fonts'],
]) cpSync(from, to, { recursive: true })
