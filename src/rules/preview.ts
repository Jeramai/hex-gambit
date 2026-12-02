import type { Board } from './board'
import type { Hex } from './hex'
import { type Move, movesFor } from './moves'
import type { Piece, PieceKind } from './pieces'

export const movesFromDrop = (board: Board, kind: PieceKind, at: Hex): Move[] => {
  const probe: Piece = { id: '__drop', kind, side: 'player', at, moved: false }
  return movesFor([...board, probe], probe)
}

export const dropCanCapture = (board: Board, kind: PieceKind, at: Hex): boolean =>
  movesFromDrop(board, kind, at).some((m) => m.capture)
