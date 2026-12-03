import { describe, expect, it } from 'vitest'
import { checkers, dropKeepsKingSafe, inCheck, safeMoves } from '../src/rules/check'
import { applyDuel, type DuelState, startDuel } from '../src/rules/duel'
import { viewFor } from '../src/rules/duelView'
import { hex } from '../src/rules/hex'
import type { Piece, PieceKind, Side } from '../src/rules/pieces'
import { Run } from '../src/rules/run'
import { must } from './must'

const piece = (id: string, kind: PieceKind, side: Side, q: number, r: number): Piece => ({
  id,
  kind,
  side,
  at: hex(q, r),
  moved: true,
})
const kings = [piece('pk', 'king', 'player', 0, 5), piece('ek', 'king', 'enemy', 0, -5)]
const duelWith = (board: Piece[], enemyHand = true): DuelState => {
  const start = startDuel(1)
  return {
    ...start,
    board: [...kings, ...board],
    seats: enemyHand ? start.seats : { ...start.seats, enemy: { hand: [], pile: [] } },
  }
}

describe('check', () => {
  it('finds the pieces that attack a king', () => {
    const rook = piece('r', 'rook', 'enemy', 0, 0)
    const board = [...kings, rook]
    expect(checkers(board, 'player').map((p) => p.id)).toEqual(['r'])
    expect(inCheck(board, 'enemy')).toBe(false)
  })

  it('keeps a pinned piece on the line of the pin', () => {
    const guard = piece('g', 'rook', 'player', 0, 3)
    const board = [...kings, guard, piece('r', 'rook', 'enemy', 0, 0)]
    const moves = safeMoves(board, guard)
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.every((m) => m.to.q === 0)).toBe(true)
  })

  it('does not let the king step into an attack', () => {
    const board = [...kings, piece('r', 'rook', 'enemy', 1, 0)]
    const king = must(board[0])
    expect(safeMoves(board, king).some((m) => m.to.q === 1)).toBe(false)
  })

  it('accepts only drops that block the check', () => {
    const board = [...kings, piece('r', 'rook', 'enemy', 0, 0)]
    expect(dropKeepsKingSafe(board, 'player', hex(0, 4))).toBe(true)
    expect(dropKeepsKingSafe(board, 'player', hex(1, 4))).toBe(false)
  })
})

describe('duel endings', () => {
  it('wins by checkmate', () => {
    const state = duelWith([
      piece('q', 'queen', 'player', -4, 0),
      piece('r', 'rook', 'player', 0, -1),
    ])
    const next = must(applyDuel(state, 'player', { type: 'move', pieceId: 'r', to: hex(0, -4) }))
    expect(next).toMatchObject({ winner: 'player', ending: 'mate' })
    expect(viewFor(next, 'enemy')).toMatchObject({ status: 'over', youWon: false, ending: 'mate' })
  })

  it('wins when the opponent has no legal move and is not in check', () => {
    const state = duelWith(
      [piece('q', 'queen', 'player', -2, 0), piece('n', 'knight', 'player', 0, -1)],
      false,
    )
    const next = must(applyDuel(state, 'player', { type: 'move', pieceId: 'q', to: hex(-2, -2) }))
    expect(next).toMatchObject({ winner: 'player', ending: 'stalemate' })
  })

  it('rejects a move that leaves your own king in check', () => {
    const state = duelWith([piece('g', 'rook', 'player', 0, 3), piece('r', 'rook', 'enemy', 0, 0)])
    expect(applyDuel(state, 'player', { type: 'move', pieceId: 'g', to: hex(1, 2) })).toBe(
      undefined,
    )
  })
})

describe('run checkmate', () => {
  it('ends the round when your king is in check with no way out', () => {
    const run = new Run(1)
    run.board = [
      piece('king-0', 'king', 'player', 0, 5),
      piece('ek', 'king', 'enemy', 0, -5),
      piece('r', 'rook', 'enemy', 0, 4),
      piece('q', 'queen', 'enemy', 4, 0),
    ]
    const card = must(run.hand[0])
    const events = run.deploy(card.id, must(run.deployCells()[0]))
    expect(events.at(-1)).toEqual({ type: 'lost', reason: 'mate' })
  })
})
