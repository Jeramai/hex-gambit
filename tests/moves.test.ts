import { must } from './must'
import { describe, expect, it } from 'vitest'
import { hex, tileColor } from '../src/rules/hex'
import { applyMove, movesFor } from '../src/rules/moves'
import type { Piece, PieceKind, Side } from '../src/rules/pieces'

const piece = (
  kind: PieceKind,
  q: number,
  r: number,
  side: Side = 'player',
  moved = false,
): Piece => ({
  id: `${kind}${q}${r}${side}`,
  kind,
  side,
  at: hex(q, r),
  moved,
})

describe('Gliński moves from the centre of an empty board', () => {
  it.each([
    ['rook', 30],
    ['bishop', 12],
    ['queen', 42],
    ['king', 12],
    ['knight', 12],
  ] as const)('%s has %i moves', (kind, count) => {
    const p = piece(kind, 0, 0)
    expect(movesFor([p], p)).toHaveLength(count)
  })

  it('keeps a bishop on its tile color', () => {
    const p = piece('bishop', 0, 0)
    for (const m of movesFor([p], p)) expect(tileColor(m.to)).toBe(tileColor(p.at))
  })
})

describe('sliders', () => {
  it('stop at a friendly piece and capture an enemy piece', () => {
    const rook = piece('rook', 0, 3)
    const friend = piece('pawn', 0, 1)
    const foe = piece('pawn', 1, 1, 'enemy')
    const north = movesFor([rook, friend, foe], rook).filter((m) => m.to.q === 0 && m.to.r < 3)
    expect(north.map((m) => m.to.r)).toEqual([2])
    const southEastFoe = piece('pawn', 2, 1, 'enemy')
    const ne = movesFor([rook, southEastFoe], rook).find((m) => m.capture)
    expect(ne?.capture?.id).toBe(southEastFoe.id)
  })
})

describe('pawns', () => {
  it('step forward once or twice when unmoved', () => {
    const p = piece('pawn', 0, 3)
    expect(movesFor([p], p).map((m) => m.to)).toEqual([hex(0, 2), hex(0, 1)])
  })

  it('step once after moving', () => {
    const p = piece('pawn', 0, 3, 'player', true)
    expect(movesFor([p], p).map((m) => m.to)).toEqual([hex(0, 2)])
  })

  it('capture at 60 degrees forward, not straight ahead', () => {
    const p = piece('pawn', 0, 3, 'player', true)
    const ahead = piece('pawn', 0, 2, 'enemy')
    const left = piece('pawn', -1, 3, 'enemy')
    const right = piece('pawn', 1, 2, 'enemy')
    const caps = movesFor([p, ahead, left, right], p).filter((m) => m.capture)
    expect(caps.map((m) => m.capture?.id).sort()).toEqual([left.id, right.id].sort())
    expect(movesFor([p, ahead], p)).toHaveLength(0)
  })

  it('promote to a queen on the far edge', () => {
    const p = piece('pawn', 0, -4, 'player', true)
    const [move] = movesFor([p], p)
    const applied = applyMove([p], must(move))
    expect(applied.promoted).toBe(true)
    expect(applied.moved.kind).toBe('queen')
  })

  it('move enemy pawns toward the player', () => {
    const p = piece('pawn', 0, -2, 'enemy', true)
    expect(movesFor([p], p).map((m) => m.to)).toEqual([hex(0, -1)])
  })
})
