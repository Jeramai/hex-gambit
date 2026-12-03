import { css, SWATCH } from '../theme'
import { type TileColor, tileColor } from './hex'
import type { Move } from './moves'

export type ScoreContext = {
  readonly move: Move
  readonly streak: number
  readonly isLastMove: boolean
}

export type Relic = {
  readonly id: string
  readonly name: string
  readonly text: string
  readonly cost: number
  readonly color: string
  readonly spark?: (ctx: ScoreContext) => number
  readonly flame?: (ctx: ScoreContext) => number
  readonly times?: (ctx: ScoreContext) => number
}

const onTile = (ctx: ScoreContext, color: TileColor) => tileColor(ctx.move.to) === color

export const RELICS: readonly Relic[] = [
  {
    id: 'tinder-box',
    name: 'Tinder Box',
    text: '+15 Spark on every capture',
    cost: 4,
    color: css(SWATCH.tangerine),
    spark: () => 15,
  },
  {
    id: 'gold-leaf',
    name: 'Gold Leaf',
    text: '+3 Flame for captures on Light tiles',
    cost: 5,
    color: css(SWATCH.gold),
    flame: (ctx) => (onTile(ctx, 0) ? 3 : 0),
  },
  {
    id: 'jade-mitre',
    name: 'Jade Mitre',
    text: 'x2 Flame for Bishop captures',
    cost: 6,
    color: css(SWATCH.jade),
    times: (ctx) => (ctx.move.piece.kind === 'bishop' ? 2 : 1),
  },
  {
    id: 'kite-stirrup',
    name: 'Kite Stirrup',
    text: '+40 Spark for Knight captures',
    cost: 5,
    color: css(SWATCH.azure),
    spark: (ctx) => (ctx.move.piece.kind === 'knight' ? 40 : 0),
  },
  {
    id: 'chain-of-coals',
    name: 'Chain of Coals',
    text: 'Streak Flame counts double',
    cost: 6,
    color: css(SWATCH.rose),
    flame: (ctx) => ctx.streak,
  },
  {
    id: 'last-light',
    name: 'Last Light',
    text: 'x3 Flame on the last move of a round',
    cost: 7,
    color: css(SWATCH.orchid),
    times: (ctx) => (ctx.isLastMove ? 3 : 1),
  },
  {
    id: 'pawn-banner',
    name: 'Pawn Banner',
    text: '+25 Spark for Pawn captures',
    cost: 4,
    color: css(SWATCH.seafoam),
    spark: (ctx) => (ctx.move.piece.kind === 'pawn' ? 25 : 0),
  },
  {
    id: 'night-coal',
    name: 'Night Coal',
    text: '+3 Flame for captures on Dark tiles',
    cost: 5,
    color: css(SWATCH.coral),
    flame: (ctx) => (onTile(ctx, 2) ? 3 : 0),
  },
  {
    id: 'iron-seal',
    name: 'Iron Seal',
    text: 'x2 Flame for Rook and Queen captures',
    cost: 7,
    color: css(SWATCH.frost),
    times: (ctx) => (ctx.move.piece.kind === 'rook' || ctx.move.piece.kind === 'queen' ? 2 : 1),
  },
]

export const relicById = (id: string): Relic => {
  const relic = RELICS.find((r) => r.id === id)
  if (!relic) throw new Error(`unknown relic ${id}`)
  return relic
}
