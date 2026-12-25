export const grate = { side: 0.15, openFraction: 0.5, weir: 1.66, orifice: 0.67 }

export function drainCapacity(head: number, open: number, g = 9.81) {
  if (head <= 0 || open <= 0) return 0
  const perimeter = 4 * grate.side
  const clearArea = grate.openFraction * grate.side ** 2
  const weirFlow = grate.weir * perimeter * head ** 1.5
  const orificeFlow = grate.orifice * clearArea * Math.sqrt(2 * g * head)
  return open * Math.min(weirFlow, orificeFlow)
}
