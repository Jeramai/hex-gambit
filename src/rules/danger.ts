import type { Board } from './board'
import type { Hex } from './hex'
import { allMoves, applyMove, type Move } from './moves'
import type { Piece } from './pieces'

export const attackersOf = (board: Board, piece: Piece): Piece[] =>
  allMoves(board, 'enemy')
    .filter((m) => m.capture?.id === piece.id)
    .map((m) => m.piece)

export const attackersAfterMove = (board: Board, move: Move): Piece[] => {
  const applied = applyMove(board, move)
  return attackersOf(applied.board, applied.moved)
}

export const attackersOfDeploy = (board: Board, at: Hex): Piece[] => {
  const probe: Piece = { id: '__probe', kind: 'pawn', side: 'player', at, moved: false }
  return attackersOf([...board, probe], probe)
}

export const moveIsUnsafe = (board: Board, move: Move): boolean =>
  attackersAfterMove(board, move).length > 0

export const deployIsUnsafe = (board: Board, at: Hex): boolean =>
  attackersOfDeploy(board, at).length > 0
