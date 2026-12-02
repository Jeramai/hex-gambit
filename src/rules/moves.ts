import { type Board, occupancy } from './board'
import { add, DIAGONAL, type Hex, hex, KNIGHT_JUMPS, onBoard, ORTHOGONAL } from './hex'
import type { Piece, Side } from './pieces'

export type Move = {
  readonly piece: Piece
  readonly to: Hex
  readonly capture?: Piece
}

const KING_STEPS = [...ORTHOGONAL, ...DIAGONAL]

export const pawnForward = (side: Side): Hex => (side === 'player' ? hex(0, -1) : hex(0, 1))

const pawnCaptures = (side: Side): readonly Hex[] =>
  side === 'player' ? [hex(1, -1), hex(-1, 0)] : [hex(1, 0), hex(-1, 1)]

export const movesFor = (board: Board, piece: Piece): Move[] => {
  const occupied = occupancy(board)
  const moves: Move[] = []
  const at = (h: Hex) => occupied.get(`${h.q},${h.r}`)

  const tryStep = (to: Hex): boolean => {
    if (!onBoard(to)) return false
    const target = at(to)
    if (!target) {
      moves.push({ piece, to })
      return true
    }
    if (target.side !== piece.side) moves.push({ piece, to, capture: target })
    return false
  }

  const slide = (dirs: readonly Hex[]) => {
    for (const d of dirs) {
      let to = add(piece.at, d)
      while (tryStep(to)) to = add(to, d)
    }
  }

  switch (piece.kind) {
    case 'rook':
      slide(ORTHOGONAL)
      break
    case 'bishop':
      slide(DIAGONAL)
      break
    case 'queen':
      slide(KING_STEPS)
      break
    case 'king':
      for (const d of KING_STEPS) tryStep(add(piece.at, d))
      break
    case 'knight':
      for (const d of KNIGHT_JUMPS) tryStep(add(piece.at, d))
      break
    case 'pawn': {
      const fwd = pawnForward(piece.side)
      const one = add(piece.at, fwd)
      if (onBoard(one) && !at(one)) {
        moves.push({ piece, to: one })
        const two = add(one, fwd)
        if (!piece.moved && onBoard(two) && !at(two)) moves.push({ piece, to: two })
      }
      for (const d of pawnCaptures(piece.side)) {
        const to = add(piece.at, d)
        const target = onBoard(to) ? at(to) : undefined
        if (target && target.side !== piece.side) moves.push({ piece, to, capture: target })
      }
      break
    }
  }
  return moves
}

export const capturesFor = (board: Board, piece: Piece): Move[] =>
  movesFor(board, piece).filter((m) => m.capture)

export const allMoves = (board: Board, side: Side): Move[] =>
  board.filter((p) => p.side === side).flatMap((p) => movesFor(board, p))

const promotes = (piece: Piece, to: Hex): boolean =>
  piece.kind === 'pawn' && !onBoard(add(to, pawnForward(piece.side)))

export type Applied = { readonly board: Board; readonly moved: Piece; readonly promoted: boolean }

export const applyMove = (board: Board, move: Move): Applied => {
  const promoted = promotes(move.piece, move.to)
  const moved: Piece = {
    ...move.piece,
    at: move.to,
    moved: true,
    kind: promoted ? 'queen' : move.piece.kind,
  }
  const next = board
    .filter((p) => p.id !== move.capture?.id)
    .map((p) => (p.id === move.piece.id ? moved : p))
  return { board: next, moved, promoted }
}
