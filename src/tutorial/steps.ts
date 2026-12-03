import { attackersOf } from '../rules/danger'
import { GREEDY } from '../rules/enemy'
import { hex } from '../rules/hex'
import type { Piece, PieceKind, Side } from '../rules/pieces'
import { dropCanCapture } from '../rules/preview'
import type { Run } from '../rules/run'

export type CoachTarget = 'hand' | 'moves' | 'spark' | 'flame' | 'target'

export type StepProgress = {
  readonly captures: number
  readonly deploys: number
  readonly moves: number
}

export type TutorialStep = {
  readonly text: string
  readonly coach?: CoachTarget
  readonly setup: (run: Run) => void
  readonly done: (run: Run, progress: StepProgress) => boolean
}

const piece = (side: Side, kind: PieceKind, q: number, r: number): Piece => ({
  id: `t-${side}-${kind}-${q}-${r}`,
  kind,
  side,
  at: hex(q, r),
  moved: true,
})
const enemy = (kind: PieceKind, q: number, r: number) => piece('enemy', kind, q, r)
const mine = (kind: PieceKind, q: number, r: number) => piece('player', kind, q, r)

type Scene = {
  board?: Piece[]
  hand?: PieceKind[]
  moves?: number
  enemyReplies?: boolean
}

const stage = (run: Run, scene: Scene): void => {
  run.phase = 'round'
  run.label = 'Tutorial'
  run.relics = []
  run.drawPile = []
  run.redrawsLeft = 0
  run.streak = 0
  run.score = 0
  run.enemyReplies = scene.enemyReplies ?? false
  run.waiting = []
  run.deployedThisTurn = false
  run.redrewThisTurn = false
  run.brain = GREEDY
  run.movesLeft = scene.moves ?? 9
  run.deployFilter = undefined
  run.moveFilter = undefined
  if (scene.board) run.board = scene.board
  run.hand = (scene.hand ?? []).map((kind, i) => ({ id: `t-card-${kind}-${i}`, kind }))
}

const MY_KING = mine('king', 0, 5)

const kingSafe = (run: Run): boolean => {
  const king = run.board.find((p) => p.side === 'player' && p.kind === 'king')
  return king !== undefined && attackersOf(run.board, king).length === 0
}

export const TUTORIAL: readonly TutorialStep[] = [
  {
    text: 'Take their king to win. If they checkmate your king, the run ends. Drop your rook on a glowing cell: placing is free.',
    coach: 'hand',
    setup: (run) => {
      stage(run, {
        board: [MY_KING, enemy('king', 0, -5), enemy('pawn', 0, -2)],
        hand: ['rook'],
      })
      run.deployFilter = (at) => dropCanCapture(run.board, 'rook', at)
    },
    done: (_run, p) => p.deploys >= 1,
  },
  {
    text: 'Every move costs 1. Take the pawn in the way. Captures score Spark x Flame, and score buys relics.',
    coach: 'moves',
    setup: (run) => {
      run.moveFilter = (m) => m.capture?.kind === 'pawn'
    },
    done: (_run, p) => p.captures >= 1,
  },
  {
    text: 'The path is clear. Take the king to win the round.',
    coach: 'target',
    setup: (run) => {
      run.moveFilter = (m) => m.capture?.kind === 'king'
    },
    done: (run) => run.phase === 'shop',
  },
  {
    text: 'Check: their rook attacks your king. Move your king off the line. You cannot stay in check.',
    setup: (run) => {
      stage(run, {
        board: [MY_KING, enemy('king', -3, -2), enemy('rook', 0, 0)],
        enemyReplies: true,
      })
    },
    done: (run, p) => p.moves >= 1 && run.phase === 'round' && kingSafe(run),
  },
  {
    text: 'Take the pawn. Your knight then hits their king and rook: Fork and Check add Flame.',
    coach: 'flame',
    setup: (run) => {
      stage(run, {
        board: [
          MY_KING,
          mine('knight', 0, 3),
          enemy('pawn', 1, 0),
          enemy('king', 3, 1),
          enemy('rook', 2, -3),
        ],
      })
      run.moveFilter = (m) => m.capture?.kind === 'pawn'
    },
    done: (_run, p) => p.captures >= 1,
  },
  {
    text: 'A real round. Enemies fight back now. A piece you drop waits one turn, so drop it and press End turn. Take their king in 5 moves.',
    coach: 'target',
    setup: (run) => {
      stage(run, {
        board: [
          MY_KING,
          enemy('king', 0, -5),
          enemy('bishop', -2, -2),
          enemy('knight', 2, -3),
          enemy('pawn', 0, -1),
          enemy('pawn', -2, 0),
          enemy('pawn', 3, -2),
        ],
        hand: ['rook', 'bishop', 'knight', 'pawn', 'pawn'],
        moves: 5,
        enemyReplies: true,
      })
    },
    done: (run) => run.phase === 'shop' || run.phase === 'won',
  },
]
