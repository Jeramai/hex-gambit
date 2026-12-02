import type { Board } from './board'
import { type TileColor, tileColor } from './hex'
import { capturesFor } from './moves'
import { SPARK_VALUE, type Piece } from './pieces'
import { relicById, type ScoreContext } from './relics'

export type ScoreLine = {
  readonly label: string
  readonly spark?: number
  readonly flame?: number
  readonly times?: number
  readonly color?: string
}

export type ScoreResult = {
  readonly lines: readonly ScoreLine[]
  readonly spark: number
  readonly flame: number
  readonly total: number
}

export type ScoreInput = ScoreContext & {
  readonly boardAfter: Board
  readonly mover: Piece
  readonly relics: readonly string[]
  readonly coldTile?: TileColor
}

export const FORK_FLAME = 2
export const CHECK_FLAME = 3

export const scoreMove = (input: ScoreInput): ScoreResult => {
  const { move } = input
  if (!move.capture) return { lines: [], spark: 0, flame: 0, total: 0 }

  const lines: ScoreLine[] = []
  const cold = input.coldTile !== undefined && tileColor(move.to) === input.coldTile
  let spark = cold ? 0 : SPARK_VALUE[move.capture.kind]
  let flame = 1
  lines.push({ label: cold ? 'Frozen tile' : `Took ${move.capture.kind}`, spark })

  if (input.streak > 0) {
    flame += input.streak
    lines.push({ label: `Streak ${input.streak}`, flame: input.streak })
  }

  const threats = capturesFor(input.boardAfter, input.mover)
  if (threats.length >= 2) {
    flame += FORK_FLAME
    lines.push({ label: 'Fork', flame: FORK_FLAME })
  }
  if (threats.some((m) => m.capture?.kind === 'king')) {
    flame += CHECK_FLAME
    lines.push({ label: 'Check', flame: CHECK_FLAME })
  }

  const relics = input.relics.map(relicById)
  for (const relic of relics) {
    const s = relic.spark?.(input) ?? 0
    if (s) {
      spark += s
      lines.push({ label: relic.name, spark: s, color: relic.color })
    }
  }
  for (const relic of relics) {
    const f = relic.flame?.(input) ?? 0
    if (f) {
      flame += f
      lines.push({ label: relic.name, flame: f, color: relic.color })
    }
  }
  for (const relic of relics) {
    const t = relic.times?.(input) ?? 1
    if (t !== 1) {
      flame *= t
      lines.push({ label: relic.name, times: t, color: relic.color })
    }
  }

  return { lines, spark, flame, total: spark * flame }
}
