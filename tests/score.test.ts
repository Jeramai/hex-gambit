import { describe, expect, it } from 'vitest'
import { hex } from '../src/rules/hex'
import { applyMove, movesFor } from '../src/rules/moves'
import type { Piece, PieceKind, Side } from '../src/rules/pieces'
import { scoreMove } from '../src/rules/score'

const piece = (kind: PieceKind, q: number, r: number, side: Side = 'player'): Piece => ({
  id: `${kind}${q}${r}${side}`,
  kind,
  side,
  at: hex(q, r),
  moved: true,
})

const score = (
  board: Piece[],
  mover: Piece,
  targetId: string,
  streak = 0,
  relics: string[] = [],
) => {
  const move = movesFor(board, mover).find((m) => m.capture?.id === targetId)
  if (!move) throw new Error('no capture')
  const applied = applyMove(board, move)
  return scoreMove({
    move,
    mover: applied.moved,
    boardAfter: applied.board,
    streak,
    isLastMove: false,
    relics,
  })
}

describe('scoreMove', () => {
  it('scores a lone capture as piece value times one', () => {
    const rook = piece('rook', 0, 3)
    const knight = piece('knight', 0, -2, 'enemy')
    expect(score([rook, knight], rook, knight.id).total).toBe(30)
  })

  it('adds the streak to Flame', () => {
    const rook = piece('rook', 0, 3)
    const knight = piece('knight', 0, -2, 'enemy')
    expect(score([rook, knight], rook, knight.id, 2).total).toBe(90)
  })

  it('adds Fork and Check when the mover then hits two pieces including the king', () => {
    const rook = piece('rook', 0, 3)
    const pawn = piece('pawn', 0, 0, 'enemy')
    const king = piece('king', 3, -3, 'enemy')
    const rookTarget = piece('rook', -4, 4, 'enemy')
    const result = score([rook, pawn, king, rookTarget], rook, pawn.id)
    expect(result.lines.map((l) => l.label)).toEqual(['Took pawn', 'Fork', 'Check'])
    expect(result.total).toBe(10 * 6)
  })

  it('applies relic Spark, then Flame, then multipliers', () => {
    const bishop = piece('bishop', 0, 0)
    const pawn = piece('pawn', 1, -2, 'enemy')
    const result = score([bishop, pawn], bishop, pawn.id, 1, [
      'tinder-box',
      'jade-mitre',
      'chain-of-coals',
    ])
    expect(result.spark).toBe(25)
    expect(result.flame).toBe((1 + 1 + 1) * 2)
    expect(result.total).toBe(150)
  })
})
