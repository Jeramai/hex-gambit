import type { Board } from './board'
import { type DuelAction, type DuelEnding, type DuelLast, type DuelState, takenBy } from './duel'
import { type Hex, hex } from './hex'
import type { Move } from './moves'
import type { Piece, PieceKind, Side } from './pieces'
import type { Card } from './run'

export type DuelStatus = 'waiting' | 'playing' | 'over'

export type DuelView = {
  readonly status: DuelStatus
  readonly board: Board
  readonly hand: readonly Card[]
  readonly pile: number
  readonly theirHand: number
  readonly yourTurn: boolean
  readonly opponentOnline?: boolean
  readonly youWon?: boolean
  readonly ending?: DuelEnding
  readonly last?: DuelLast
  // Optional: an older Worker does not send them.
  readonly captured?: readonly PieceKind[]
  readonly lost?: readonly PieceKind[]
}

export type ServerMessage =
  | { readonly type: 'view'; readonly view: DuelView }
  | { readonly type: 'error'; readonly text: string }
  | { readonly type: 'replaced' }

export type ClientMessage = DuelAction | { readonly type: 'rematch' } | { readonly type: 'resign' }

const flipHex = (h: Hex): Hex => hex(-h.q + 0, -h.r + 0)
const flipSide = (side: Side): Side => (side === 'player' ? 'enemy' : 'player')
const flipPiece = (p: Piece): Piece => ({ ...p, side: flipSide(p.side), at: flipHex(p.at) })
const flipMove = (m: Move): Move => ({
  piece: flipPiece(m.piece),
  to: flipHex(m.to),
  ...(m.capture ? { capture: flipPiece(m.capture) } : {}),
})
const flipLast = (last: DuelLast): DuelLast =>
  last.type === 'deploy'
    ? { ...last, by: flipSide(last.by), piece: flipPiece(last.piece) }
    : { ...last, by: flipSide(last.by), move: flipMove(last.move) }

export const toSeat = (action: DuelAction, seat: Side): DuelAction => {
  if (seat === 'player') return action
  return action.type === 'deploy'
    ? { ...action, at: flipHex(action.at) }
    : { ...action, to: flipHex(action.to) }
}

export const viewFor = (state: DuelState | undefined, seat: Side): DuelView => {
  if (!state) {
    return { status: 'waiting', board: [], hand: [], pile: 0, theirHand: 0, yourTurn: false }
  }
  const mine = state.seats[seat]
  const flip = seat === 'enemy'
  const winner = state.winner
  return {
    status: winner ? 'over' : 'playing',
    board: flip ? state.board.map(flipPiece) : state.board,
    hand: mine.hand,
    pile: mine.pile.length,
    theirHand: state.seats[flipSide(seat)].hand.length,
    yourTurn: !winner && state.turn === seat,
    captured: takenBy(state, seat),
    lost: takenBy(state, flipSide(seat)),
    ...(winner ? { youWon: winner === seat } : {}),
    ...(state.ending ? { ending: state.ending } : {}),
    ...(state.last ? { last: flip ? flipLast(state.last) : state.last } : {}),
  }
}

const isHex = (value: unknown): value is Hex =>
  typeof value === 'object' &&
  value !== null &&
  Number.isInteger((value as Hex).q) &&
  Number.isInteger((value as Hex).r)

export const parseClientMessage = (raw: string): ClientMessage | undefined => {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (typeof data !== 'object' || data === null) return undefined
  const message = data as Record<string, unknown>
  if (message.type === 'rematch') return { type: 'rematch' }
  if (message.type === 'resign') return { type: 'resign' }
  if (message.type === 'deploy' && typeof message.cardId === 'string' && isHex(message.at)) {
    return { type: 'deploy', cardId: message.cardId, at: hex(message.at.q, message.at.r) }
  }
  if (message.type === 'move' && typeof message.pieceId === 'string' && isHex(message.to)) {
    return { type: 'move', pieceId: message.pieceId, to: hex(message.to.q, message.to.r) }
  }
  return undefined
}
