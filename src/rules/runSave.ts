import type { PieceKind } from './pieces'
import { RELICS } from './relics'
import { MAX_RELICS, ROUNDS } from './rounds'
import type { Card } from './run'

export type RunSave = {
  readonly version: 1
  readonly seed: number
  readonly roundIndex: number
  readonly embers: number
  readonly deck: readonly Card[]
  readonly relics: readonly string[]
  readonly nextId: number
}

const KINDS: readonly PieceKind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen']
const RELIC_IDS = new Set(RELICS.map((r) => r.id))

const isCount = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max

const isCard = (value: unknown): value is Card => {
  const card = value as Partial<Card> | null
  return (
    typeof card === 'object' &&
    card !== null &&
    typeof card.id === 'string' &&
    KINDS.includes(card.kind as PieceKind)
  )
}

export const parseRunSave = (raw: string | null): RunSave | undefined => {
  if (!raw) return undefined
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return undefined
  }
  const save = data as Partial<RunSave> | null
  if (typeof save !== 'object' || save === null || save.version !== 1) return undefined
  const valid =
    isCount(save.seed) &&
    isCount(save.roundIndex, ROUNDS.length - 1) &&
    isCount(save.embers) &&
    isCount(save.nextId) &&
    Array.isArray(save.deck) &&
    save.deck.length > 0 &&
    save.deck.every(isCard) &&
    Array.isArray(save.relics) &&
    save.relics.length <= MAX_RELICS &&
    save.relics.every((id) => typeof id === 'string' && RELIC_IDS.has(id))
  return valid ? (save as RunSave) : undefined
}
