export type Hex = { readonly q: number; readonly r: number }

export const RADIUS = 5

export const hex = (q: number, r: number): Hex => ({ q, r })
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r })
export const sameHex = (a: Hex, b: Hex): boolean => a.q === b.q && a.r === b.r
export const hexKey = (h: Hex): string => `${h.q},${h.r}`

export const onBoard = (h: Hex): boolean =>
  Math.max(Math.abs(h.q), Math.abs(h.r), Math.abs(h.q + h.r)) <= RADIUS

export const ALL_CELLS: readonly Hex[] = (() => {
  const cells: Hex[] = []
  for (let q = -RADIUS; q <= RADIUS; q++) {
    for (let r = -RADIUS; r <= RADIUS; r++) {
      const h = hex(q, r)
      if (onBoard(h)) cells.push(h)
    }
  }
  return cells
})()

export type TileColor = 0 | 1 | 2
export const TILE_NAMES = ['Light', 'Mid', 'Dark'] as const

export const tileColor = (h: Hex): TileColor => ((((h.q - h.r) % 3) + 3) % 3) as TileColor

/** Screen row: negative is the enemy side (far), positive the player side (near). */
export const row = (h: Hex): number => 2 * h.r + h.q

export const ORTHOGONAL: readonly Hex[] = [
  hex(0, -1),
  hex(1, -1),
  hex(1, 0),
  hex(0, 1),
  hex(-1, 1),
  hex(-1, 0),
]

export const DIAGONAL: readonly Hex[] = [
  hex(1, -2),
  hex(2, -1),
  hex(1, 1),
  hex(-1, 2),
  hex(-2, 1),
  hex(-1, -1),
]

export const KNIGHT_JUMPS: readonly Hex[] = (() => {
  const jumps: Hex[] = []
  for (let q = -3; q <= 3; q++) {
    for (let r = -3; r <= 3; r++) {
      const cube = [q, r, -q - r].map(Math.abs).sort()
      if (cube.join() === '1,2,3') jumps.push(hex(q, r))
    }
  }
  return jumps
})()

/** Flat-top layout: x right, y down (toward the player). */
export const toPixel = (h: Hex): { x: number; y: number } => ({
  x: 1.5 * h.q,
  y: Math.sqrt(3) * (h.r + h.q / 2),
})

export const fromPixel = (x: number, y: number): Hex => {
  const q = x / 1.5
  const r = y / Math.sqrt(3) - q / 2
  const s = -q - r
  let rq = Math.round(q)
  let rr = Math.round(r)
  const rs = Math.round(s)
  const dq = Math.abs(rq - q)
  const dr = Math.abs(rr - r)
  const ds = Math.abs(rs - s)
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return hex(rq + 0, rr + 0)
}

const SNAP_RANGE = 1.2

export const snapToTarget = (x: number, y: number, targets: readonly Hex[]): Hex => {
  const nearest = fromPixel(x, y)
  if (targets.some((t) => sameHex(t, nearest))) return nearest
  let best = nearest
  let bestDistance = SNAP_RANGE
  for (const target of targets) {
    const p = toPixel(target)
    const distance = Math.hypot(p.x - x, p.y - y)
    if (distance < bestDistance) {
      best = target
      bestDistance = distance
    }
  }
  return best
}
