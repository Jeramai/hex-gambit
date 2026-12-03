import type { Board } from './board'
import { safeMoves } from './check'
import type { Hex } from './hex'
import { allMoves, applyMove, type Move } from './moves'
import { type Piece, SPARK_VALUE } from './pieces'
import { pick, type Rng } from './random'

export type Brain = {
  readonly plans: boolean
  readonly guard: number
  readonly hunt: number
  readonly noise: number
}

export const GREEDY: Brain = { plans: false, guard: 0, hunt: 0, noise: 0 }

const WIN = 1_000_000
const KING_LOSS = 10_000
const ADVANCE = 1
const KING_STAYS = 5

const distance = (a: Hex, b: Hex): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2

const greedyChoice = (board: Board, rng: Rng): Move | undefined => {
  const moves = allMoves(board, 'enemy')
  const captures = moves.filter((m) => m.capture)
  if (captures.length > 0) {
    const gain = (m: Move) =>
      SPARK_VALUE[m.capture?.kind ?? 'pawn'] * 10 - SPARK_VALUE[m.piece.kind] / 10
    return captures.reduce((best, m) => (gain(m) > gain(best) ? m : best))
  }
  const pawnPushes = moves.filter((m) => m.piece.kind === 'pawn')
  return pawnPushes.length > 0 ? pick(rng, pawnPushes) : undefined
}

const worth = (piece: Piece, guards: boolean): number => {
  if (piece.kind !== 'king') return SPARK_VALUE[piece.kind]
  return guards ? KING_LOSS : 0
}

const exposure = (board: Board, guards: boolean): number => {
  let worst = 0
  const replies = board.filter((p) => p.side === 'player').flatMap((p) => safeMoves(board, p))
  for (const reply of replies) {
    const victim = reply.capture
    if (!victim) continue
    const after = applyMove(board, reply).board
    const answered =
      victim.kind !== 'king' &&
      allMoves(after, 'enemy').some((m) => m.capture?.id === reply.piece.id)
    const payback = reply.piece.kind === 'king' ? WIN : SPARK_VALUE[reply.piece.kind]
    worst = Math.max(worst, worth(victim, guards) - (answered ? payback : 0))
  }
  return worst
}

const attacks = (board: Board, target: Piece): boolean =>
  allMoves(board, 'enemy').some((m) => m.capture?.id === target.id)

const judge = (board: Board, move: Move, brain: Brain, guards: boolean): number => {
  if (move.capture?.kind === 'king') return WIN
  const applied = applyMove(board, move)
  const after = applied.board
  let value = move.capture ? SPARK_VALUE[move.capture.kind] : 0
  if (applied.promoted) value += SPARK_VALUE.queen - SPARK_VALUE.pawn
  value -= exposure(after, guards)
  if (move.piece.kind === 'king') return value - KING_STAYS
  const target = after.find((p) => p.side === 'player' && p.kind === 'king')
  if (!target) return value
  value += ADVANCE * (distance(move.piece.at, target.at) - distance(move.to, target.at))
  if (brain.hunt > 0 && attacks(after, target)) value += brain.hunt * 10
  return value
}

export const enemyChoice = (board: Board, rng: Rng, brain: Brain): Move | undefined => {
  if (!brain.plans) return greedyChoice(board, rng)
  const guards = rng() < brain.guard
  let best: Move | undefined
  let bestValue = Number.NEGATIVE_INFINITY
  for (const move of allMoves(board, 'enemy')) {
    const value = judge(board, move, brain, guards) + rng() * brain.noise * 10
    if (value > bestValue) {
      best = move
      bestValue = value
    }
  }
  return best
}
