import { type Board, pieceAt } from './board'
import { dropKeepsKingSafe, hasSafeMove, inCheck, safeMoves } from './check'
import { ALL_CELLS, type Hex, hex, row, sameHex } from './hex'
import { applyMove, type Move } from './moves'
import type { Piece, PieceKind, Side } from './pieces'
import { createRng, shuffle } from './random'
import { HAND_SIZE, PLAYER_ZONE_ROW, STARTING_DECK } from './rounds'
import type { Card } from './run'

export type DuelAction =
  | { readonly type: 'deploy'; readonly cardId: string; readonly at: Hex }
  | { readonly type: 'move'; readonly pieceId: string; readonly to: Hex }

export type DuelLast =
  | { readonly type: 'deploy'; readonly by: Side; readonly piece: Piece }
  | { readonly type: 'move'; readonly by: Side; readonly move: Move; readonly promoted: boolean }

export type DuelEnding = 'mate' | 'stalemate' | 'forfeit'

export type Seat = { readonly hand: readonly Card[]; readonly pile: readonly Card[] }

export type DuelState = {
  readonly board: Board
  readonly seats: Readonly<Record<Side, Seat>>
  readonly turn: Side
  readonly winner?: Side
  readonly ending?: DuelEnding
  readonly last?: DuelLast
  // Optional: matches stored before this field existed lack it.
  readonly taken?: Readonly<Record<Side, readonly PieceKind[]>>
}

export const takenBy = (state: DuelState, side: Side): readonly PieceKind[] =>
  state.taken?.[side] ?? []

export const other = (side: Side): Side => (side === 'player' ? 'enemy' : 'player')

const king = (side: Side, at: Hex): Piece => ({
  id: `king-${side}`,
  kind: 'king',
  side,
  at,
  moved: false,
})

const deal = (seed: number, side: Side): Seat => {
  const deck = shuffle(
    createRng(seed),
    STARTING_DECK.map((kind, i): Card => ({ id: `${side}-${i}`, kind })),
  )
  return { hand: deck.slice(0, HAND_SIZE), pile: deck.slice(HAND_SIZE) }
}

export const startDuel = (seed: number): DuelState => ({
  board: [king('player', hex(0, 5)), king('enemy', hex(0, -5))],
  seats: { player: deal(seed, 'player'), enemy: deal(seed + 1, 'enemy') },
  turn: 'player',
})

const inZone = (side: Side, at: Hex): boolean =>
  side === 'player' ? row(at) >= PLAYER_ZONE_ROW : row(at) <= -PLAYER_ZONE_ROW

export const duelDeployCells = (state: DuelState, side: Side): Hex[] =>
  ALL_CELLS.filter(
    (h) => inZone(side, h) && !pieceAt(state.board, h) && dropKeepsKingSafe(state.board, side, h),
  )

export const duelMoves = (state: DuelState, side: Side, pieceId: string): Move[] => {
  const piece = state.board.find((p) => p.id === pieceId && p.side === side)
  return piece && !state.winner ? safeMoves(state.board, piece) : []
}

const canAct = (state: DuelState, side: Side): boolean =>
  hasSafeMove(state.board, side) ||
  (state.seats[side].hand.length > 0 && duelDeployCells(state, side).length > 0)

const settle = (state: DuelState, side: Side): DuelState => {
  const foe = other(side)
  if (state.winner || canAct(state, foe)) return state
  return { ...state, winner: side, ending: inCheck(state.board, foe) ? 'mate' : 'stalemate' }
}

const deploy = (state: DuelState, side: Side, cardId: string, at: Hex): DuelState | undefined => {
  const seat = state.seats[side]
  const card = seat.hand.find((c) => c.id === cardId)
  if (!card || !duelDeployCells(state, side).some((h) => sameHex(h, at))) return undefined
  const piece: Piece = { id: card.id, kind: card.kind, side, at, moved: false }
  const [drawn, ...pile] = seat.pile
  const hand = [...seat.hand.filter((c) => c.id !== cardId), ...(drawn ? [drawn] : [])]
  return {
    ...state,
    board: [...state.board, piece],
    seats: { ...state.seats, [side]: { hand, pile } },
    turn: other(side),
    last: { type: 'deploy', by: side, piece },
  }
}

const withTaken = (state: DuelState, side: Side, kind: PieceKind): DuelState['taken'] => {
  const mine = [...takenBy(state, side), kind]
  const theirs = takenBy(state, other(side))
  return side === 'player' ? { player: mine, enemy: theirs } : { player: theirs, enemy: mine }
}

const move = (state: DuelState, side: Side, pieceId: string, to: Hex): DuelState | undefined => {
  const chosen = duelMoves(state, side, pieceId).find((m) => sameHex(m.to, to))
  if (!chosen) return undefined
  const applied = applyMove(state.board, chosen)
  const capture = chosen.capture?.kind
  const taken = capture ? withTaken(state, side, capture) : state.taken
  return {
    board: applied.board,
    seats: state.seats,
    turn: other(side),
    winner: capture === 'king' ? side : undefined,
    last: { type: 'move', by: side, move: chosen, promoted: applied.promoted },
    ...(taken ? { taken } : {}),
  }
}

export const forfeit = (state: DuelState, side: Side): DuelState | undefined =>
  state.winner ? undefined : { ...state, winner: other(side), ending: 'forfeit' }

export const applyDuel = (
  state: DuelState,
  side: Side,
  action: DuelAction,
): DuelState | undefined => {
  if (state.winner || state.turn !== side) return undefined
  const next =
    action.type === 'deploy'
      ? deploy(state, side, action.cardId, action.at)
      : move(state, side, action.pieceId, action.to)
  return next && settle(next, side)
}
