import { must } from './must'
import { describe, expect, it } from 'vitest'
import {
  ALL_CELLS,
  add,
  DIAGONAL,
  fromPixel,
  hex,
  KNIGHT_JUMPS,
  ORTHOGONAL,
  snapToTarget,
  tileColor,
  toPixel,
} from '../src/rules/hex'

describe('hex board', () => {
  it('has 91 cells split evenly-ish over three colors', () => {
    expect(ALL_CELLS).toHaveLength(91)
    const counts = [0, 0, 0]
    for (const c of ALL_CELLS) counts[tileColor(c)] = must(counts[tileColor(c)]) + 1
    expect(counts.sort()).toEqual([30, 30, 31])
  })

  it('gives orthogonal neighbours a different color', () => {
    for (const c of ALL_CELLS) {
      for (const d of ORTHOGONAL) expect(tileColor(add(c, d))).not.toBe(tileColor(c))
    }
  })

  it('keeps diagonal steps on the same color', () => {
    for (const c of ALL_CELLS) {
      for (const d of DIAGONAL) expect(tileColor(add(c, d))).toBe(tileColor(c))
    }
  })

  it('has twelve knight jumps', () => {
    expect(KNIGHT_JUMPS).toHaveLength(12)
  })

  it('maps every cell centre and a point near it back to that cell', () => {
    for (const c of ALL_CELLS) {
      const p = toPixel(c)
      expect(fromPixel(p.x, p.y)).toEqual(c)
      expect(fromPixel(p.x + 0.4, p.y - 0.3)).toEqual(c)
    }
  })

  it('snaps a point near the edge of a cell to the nearby target', () => {
    const target = hex(1, 0)
    const p = toPixel(target)
    const x = p.x * 0.46
    const y = p.y * 0.46
    expect(fromPixel(x, y)).toEqual(hex(0, 0))
    expect(snapToTarget(x, y, [target])).toEqual(target)
    expect(snapToTarget(-x, -y, [target])).toEqual(hex(0, 0))
  })
})
