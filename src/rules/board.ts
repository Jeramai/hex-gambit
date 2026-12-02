import { type Hex, hexKey } from './hex'
import type { Piece } from './pieces'

export type Board = readonly Piece[]

export const pieceAt = (board: Board, at: Hex): Piece | undefined => {
  const k = hexKey(at)
  return board.find((p) => hexKey(p.at) === k)
}

export const occupancy = (board: Board): ReadonlyMap<string, Piece> =>
  new Map(board.map((p) => [hexKey(p.at), p]))
