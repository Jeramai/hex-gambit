import type { Brain } from './enemy'
import type { TileColor } from './hex'
import type { PieceKind } from './pieces'

export type RoundSpec = {
  readonly name: string
  readonly moves: number
  readonly enemies: readonly PieceKind[]
  readonly reward: number
  readonly brain: Brain
  readonly boss?: {
    readonly name: string
    readonly text: string
    readonly coldTile?: TileColor
    readonly dropCost?: number
  }
}

export const ROUNDS: readonly RoundSpec[] = [
  {
    name: 'Round 1',
    moves: 8,
    reward: 3,
    brain: { plans: true, guard: 0, hunt: 0, noise: 1 },
    enemies: ['king', 'knight', 'bishop', 'pawn', 'pawn', 'pawn', 'pawn', 'pawn'],
  },
  {
    name: 'Round 2',
    moves: 8,
    reward: 4,
    brain: { plans: true, guard: 0.3, hunt: 1, noise: 0.6 },
    enemies: ['king', 'rook', 'knight', 'knight', 'bishop', 'pawn', 'pawn', 'pawn', 'pawn', 'pawn'],
  },
  {
    name: 'The Frost Warden',
    moves: 9,
    reward: 6,
    brain: { plans: true, guard: 0.2, hunt: 0.5, noise: 0.5 },
    boss: { name: 'The Frost Warden', text: 'Captures on Dark tiles give 0 Spark', coldTile: 2 },
    enemies: [
      'king',
      'queen',
      'rook',
      'bishop',
      'bishop',
      'knight',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
    ],
  },
  {
    name: 'Round 4',
    moves: 9,
    reward: 6,
    brain: { plans: true, guard: 0.4, hunt: 1, noise: 0.5 },
    enemies: [
      'king',
      'queen',
      'rook',
      'knight',
      'knight',
      'bishop',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
    ],
  },
  {
    name: 'Round 5',
    moves: 10,
    reward: 7,
    brain: { plans: true, guard: 0.5, hunt: 1, noise: 0.4 },
    enemies: [
      'king',
      'queen',
      'rook',
      'rook',
      'bishop',
      'bishop',
      'knight',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
    ],
  },
  {
    name: 'The Ember Toll',
    moves: 9,
    reward: 10,
    brain: { plans: true, guard: 0.5, hunt: 1, noise: 0.3 },
    boss: { name: 'The Ember Toll', text: 'Every drop costs 1 move', dropCost: 1 },
    enemies: [
      'king',
      'queen',
      'rook',
      'rook',
      'bishop',
      'bishop',
      'knight',
      'knight',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
      'pawn',
    ],
  },
]

export const STARTING_DECK: readonly PieceKind[] = [
  'pawn',
  'pawn',
  'pawn',
  'pawn',
  'pawn',
  'knight',
  'knight',
  'bishop',
  'bishop',
  'rook',
]

export const HAND_SIZE = 5
export const REDRAWS = 2
export const MAX_RELICS = 5
export const PLAYER_ZONE_ROW = 5
export const PLAYER_KING_AT = { q: 0, r: 5 } as const
export const SCORE_PER_EMBER = 40
export const ENEMY_ZONE_ROW = -4
