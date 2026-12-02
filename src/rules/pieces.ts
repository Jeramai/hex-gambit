import type { Hex } from './hex'

export type PieceKind = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
export type Side = 'player' | 'enemy'

export type Piece = {
  readonly id: string
  readonly kind: PieceKind
  readonly side: Side
  readonly at: Hex
  readonly moved: boolean
}

export const SPARK_VALUE: Record<PieceKind, number> = {
  pawn: 10,
  knight: 30,
  bishop: 30,
  rook: 50,
  queen: 90,
  king: 150,
}

export const PIECE_NAMES: Record<PieceKind, string> = {
  pawn: 'Pawn',
  knight: 'Knight',
  bishop: 'Bishop',
  rook: 'Rook',
  queen: 'Queen',
  king: 'King',
}

export const PIECE_HELP: Record<PieceKind, string> = {
  pawn: 'Steps forward. Captures at 60 degrees forward.',
  knight: 'Jumps to the 12 nearest cells off its lines.',
  bishop: 'Slides along diagonals. Stays on one tile color.',
  rook: 'Slides through edges in 6 directions.',
  queen: 'Rook and bishop together.',
  king: 'One step in any of 12 directions.',
}
