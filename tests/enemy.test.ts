import { describe, expect, it } from 'vitest'
import type { Board } from '../src/rules/board'
import { type Brain, enemyChoice, GREEDY } from '../src/rules/enemy'
import { hex } from '../src/rules/hex'
import { allMoves, applyMove } from '../src/rules/moves'
import type { Piece, PieceKind, Side } from '../src/rules/pieces'
import { createRng } from '../src/rules/random'
import { must } from './must'

const piece = (side: Side, kind: PieceKind, q: number, r: number): Piece => ({
  id: `${side}-${kind}-${q}-${r}`,
  kind,
  side,
  at: hex(q, r),
  moved: true,
})
const foe = (kind: PieceKind, q: number, r: number) => piece('enemy', kind, q, r)
const mine = (kind: PieceKind, q: number, r: number) => piece('player', kind, q, r)

const CAREFUL: Brain = { plans: true, guard: 1, hunt: 0, noise: 0 }
const choose = (board: Board, brain = CAREFUL) => must(enemyChoice(board, createRng(1), brain))
const playerCanTake = (board: Board, target: Piece) =>
  allMoves(board, 'player').some((m) => m.capture?.id === target.id)

describe('enemy', () => {
  it('takes your king when it can', () => {
    const king = mine('king', 0, 5)
    const move = choose([king, foe('rook', 0, 0), foe('pawn', 2, -1)])
    expect(move.capture?.id).toBe(king.id)
  })

  it('moves an attacked piece to safety', () => {
    const knight = foe('knight', 0, -3)
    const board = [mine('king', 0, 5), mine('rook', 0, 1), knight, foe('king', 3, -5)]
    const move = choose(board)
    expect(move.piece.id).toBe(knight.id)
    expect(playerCanTake(applyMove(board, move).board, applyMove(board, move).moved)).toBe(false)
  })

  it('does not give its queen for a defended pawn', () => {
    const pawn = mine('pawn', 0, 2)
    const board = [mine('king', 4, 1), pawn, mine('rook', 0, 4), foe('queen', 0, -2)]
    expect(choose(board).capture?.id).not.toBe(pawn.id)
  })

  it('moves its king out of check when it guards the king', () => {
    const king = foe('king', 0, -5)
    const board = [mine('king', 0, 5), mine('rook', 0, 0), king, foe('pawn', 3, -3)]
    const after = applyMove(board, choose(board)).board
    expect(playerCanTake(after, must(after.find((p) => p.id === king.id)))).toBe(false)
  })

  it('leaves its king in place when it does not guard the king', () => {
    const pawn = foe('pawn', 3, -3)
    const board = [mine('king', 0, 5), mine('rook', 0, 0), foe('king', 0, -5), pawn]
    expect(choose(board, { ...CAREFUL, guard: 0 }).piece.id).toBe(pawn.id)
  })

  it('keeps the greedy brain idle when nothing can be taken and no pawn can move', () => {
    const board = [mine('king', 0, 5), foe('rook', 3, -4)]
    expect(enemyChoice(board, createRng(1), GREEDY)).toBeUndefined()
  })
})
