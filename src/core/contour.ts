import type { Vec } from './types.ts'

type Field = { nx: number; ny: number; dx: number; originX: number; originY: number; inside: Uint8Array }

export function contours(field: Field, values: ArrayLike<number>, level: number): Vec[][] {
  const { nx, ny, dx, originX, originY, inside } = field
  const at = (i: number, j: number) =>
    i < 0 || j < 0 || i >= nx || j >= ny || !inside[j * nx + i] ? 0 : values[j * nx + i]
  const points = new Map<string, Vec>()
  const links = new Map<string, string[]>()
  const crossing = (i0: number, j0: number, i1: number, j1: number) => {
    const key = `${i0},${j0},${i1},${j1}`
    if (!points.has(key)) {
      const a = at(i0, j0)
      const b = at(i1, j1)
      const t = Math.max(0.02, Math.min(0.98, (level - a) / (b - a)))
      points.set(key, {
        x: originX + (i0 + (i1 - i0) * t + 0.5) * dx,
        y: originY + (j0 + (j1 - j0) * t + 0.5) * dx,
      })
    }
    return key
  }
  const link = (a: string, b: string) => {
    links.set(a, [...(links.get(a) ?? []), b])
    links.set(b, [...(links.get(b) ?? []), a])
  }
  for (let j = -1; j < ny; j++)
    for (let i = -1; i < nx; i++) {
      const tl = at(i, j) >= level
      const tr = at(i + 1, j) >= level
      const br = at(i + 1, j + 1) >= level
      const bl = at(i, j + 1) >= level
      const edges: string[] = []
      if (tl !== tr) edges.push(crossing(i, j, i + 1, j))
      if (tr !== br) edges.push(crossing(i + 1, j, i + 1, j + 1))
      if (bl !== br) edges.push(crossing(i, j + 1, i + 1, j + 1))
      if (tl !== bl) edges.push(crossing(i, j, i, j + 1))
      if (edges.length === 2) link(edges[0], edges[1])
      if (edges.length === 4) {
        link(edges[0], tl ? edges[1] : edges[3])
        link(edges[2], tl ? edges[3] : edges[1])
      }
    }
  const seen = new Set<string>()
  const lines: Vec[][] = []
  for (const start of links.keys()) {
    if (seen.has(start)) continue
    const line: Vec[] = []
    let key: string | undefined = start
    while (key) {
      seen.add(key)
      line.push(points.get(key)!)
      key = links.get(key)!.find(next => !seen.has(next))
    }
    if (line.length >= 6) lines.push([...line, line[0]])
  }
  return lines
}
