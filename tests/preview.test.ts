import { describe, expect, it } from 'vitest'
import { hex } from '../src/rules/hex'
import type { Piece } from '../src/rules/pieces'
import { dropCanCapture, movesFromDrop } from '../src/rules/preview'

const foe: Piece = { id: 'f', kind: 'pawn', side: 'enemy', at: hex(0, -2), moved: true }

describe('drop preview', () => {
  it('lists the moves a piece would have from the drop cell', () => {
    const moves = movesFromDrop([foe], 'rook', hex(0, 4))
    expect(moves.find((m) => m.capture)?.capture?.id).toBe('f')
    expect(moves.every((m) => m.piece.id === '__drop')).toBe(true)
  })

  it('marks a drop cell strong only when it reaches an enemy', () => {
    expect(dropCanCapture([foe], 'rook', hex(0, 4))).toBe(true)
    expect(dropCanCapture([foe], 'rook', hex(1, 4))).toBe(false)
  })

  it('gives a dropped pawn its double step', () => {
    expect(movesFromDrop([], 'pawn', hex(0, 4))).toHaveLength(2)
  })
})
