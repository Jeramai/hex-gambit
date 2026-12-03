import type { Board } from './board'
import type { Hex } from './hex'
import { applyMove, type Move, movesFor } from './moves'
import type { Piece, Side } from './pieces'

export const kingOf = (board: Board, side: Side): Piece | undefined =>
  board.find((p) => p.side === side && p.kind === 'king')

export const checkers = (board: Board, side: Side): Piece[] => {
  const king = kingOf(board, side)
  if (!king) return []
  return board.filter(
    (p) => p.side !== side && movesFor(board, p).some((m) => m.capture?.id === king.id),
  )
}

export const inCheck = (board: Board, side: Side): boolean => checkers(board, side).length > 0

export const keepsKingSafe = (board: Board, move: Move): boolean =>
  !inCheck(applyMove(board, move).board, move.piece.side)

export const safeMoves = (board: Board, piece: Piece): Move[] =>
  movesFor(board, piece).filter((m) => keepsKingSafe(board, m))

export const hasSafeMove = (board: Board, side: Side): boolean =>
  board.some((p) => p.side === side && safeMoves(board, p).length > 0)

export const dropKeepsKingSafe = (board: Board, side: Side, at: Hex): boolean =>
  !inCheck([...board, { id: '__block', kind: 'pawn', side, at, moved: false }], side)
