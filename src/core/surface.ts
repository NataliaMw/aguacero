import type { HeightPoint, Vec } from './types.ts'

export type Surface = (x: number, y: number) => number

function solve(matrix: number[][], rhs: number[]) {
  const n = rhs.length
  const a = matrix.map((row, i) => [...row, rhs[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) < 1e-10) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row][col] / a[col][col]
      for (let k = col; k <= n; k++) a[row][k] -= factor * a[col][k]
    }
  }
  return a.map((row, i) => row[n] / row[i])
}

const kernel = (r: number) => (r > 0 ? r * r * Math.log(r) : 0)

export const heightOfReading = (reading: number) => -reading / 1000

function inverseDistance(points: HeightPoint[]): Surface {
  return (x, y) => {
    let total = 0
    let weight = 0
    for (const p of points) {
      const w = 1 / (Math.hypot(p.x - x, p.y - y) ** 2 + 1e-6)
      total += w * heightOfReading(p.reading)
      weight += w
    }
    return total / weight
  }
}

export function surfaceThrough(points: HeightPoint[]): Surface {
  if (points.length === 0) return () => 0
  if (points.length < 3) return inverseDistance(points)
  const size = points.length + 3
  const matrix = Array.from({ length: size }, () => new Array<number>(size).fill(0))
  const rhs = new Array<number>(size).fill(0)
  points.forEach((p, i) => {
    points.forEach((q, j) => (matrix[i][j] = kernel(Math.hypot(p.x - q.x, p.y - q.y))))
    matrix[i][i] += 1e-6
    ;[1, p.x, p.y].forEach((value, k) => {
      matrix[i][points.length + k] = value
      matrix[points.length + k][i] = value
    })
    rhs[i] = heightOfReading(p.reading)
  })
  const weights = solve(matrix, rhs)
  if (!weights) return inverseDistance(points)
  const [c, cx, cy] = weights.slice(points.length)
  return (x, y) =>
    points.reduce((sum, p, i) => sum + weights[i] * kernel(Math.hypot(p.x - x, p.y - y)), c + cx * x + cy * y)
}

export const coneToward = (drain: Vec, level: number, fall: number): Surface =>
  (x, y) => level + fall * Math.hypot(x - drain.x, y - drain.y)
