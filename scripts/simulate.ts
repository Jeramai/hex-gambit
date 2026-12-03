import type { Board } from '../src/rules/board'
import type { Hex } from '../src/rules/hex'
import { allMoves, applyMove, type Move, movesFor } from '../src/rules/moves'
import { type Piece, type PieceKind, SPARK_VALUE } from '../src/rules/pieces'
import { ROUNDS } from '../src/rules/rounds'
import { RELICS } from '../src/rules/relics'
import { Run, type RunEvent } from '../src/rules/run'

const RUNS = Number(import.meta.env.SIM_RUNS ?? 150)
const MAX_STEPS = 200
const HAND = 99
const UPGRADES: readonly PieceKind[] = ['knight', 'bishop', 'rook', 'queen']

const distance = (a: Hex, b: Hex): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2

const attacked = (board: Board, piece: Piece): boolean =>
  allMoves(board, 'enemy').some((m) => m.capture?.id === piece.id)

const probe = (kind: PieceKind, at: Hex): Piece => ({
  id: '__sim',
  kind,
  side: 'player',
  at,
  moved: false,
})

const enemyKing = (board: Board) => board.find((p) => p.side === 'enemy' && p.kind === 'king')

const dropValue = (board: Board, kind: PieceKind, at: Hex): number => {
  const piece = probe(kind, at)
  const after = [...board, piece]
  if (attacked(after, piece)) return Number.NEGATIVE_INFINITY
  const best = Math.max(
    0,
    ...movesFor(after, piece).map(
      (m) => SPARK_VALUE[m.capture?.kind ?? 'pawn'] * (m.capture ? 1 : 0),
    ),
  )
  const king = enemyKing(board)
  return best + (king ? -distance(at, king.at) : 0)
}

const moveValue = (board: Board, move: Move): number => {
  if (move.capture?.kind === 'king') return Number.POSITIVE_INFINITY
  const applied = applyMove(board, move)
  const gain = move.capture ? SPARK_VALUE[move.capture.kind] : 0
  const risk = attacked(applied.board, applied.moved) ? SPARK_VALUE[move.piece.kind] : 0
  const king = enemyKing(board)
  const advance = king ? distance(move.piece.at, king.at) - distance(move.to, king.at) : 0
  return gain - risk + advance * 2
}

const deployAll = (run: Run): RunEvent[] => {
  const events: RunEvent[] = []
  const limit = run.dropCost > 0 ? 1 : HAND
  for (let i = 0; i < limit && run.phase === 'round' && run.hand.length > 0; i++) {
    let best: { cardId: string; at: Hex; value: number } | undefined
    for (const card of run.hand) {
      for (const at of run.deployCells()) {
        const value = dropValue(run.board, card.kind, at)
        if (!best || value > best.value) best = { cardId: card.id, at, value }
      }
    }
    if (!best || best.value === Number.NEGATIVE_INFINITY) break
    if (run.dropCost > 0 && best.value < SPARK_VALUE.pawn && run.board.length > 1) break
    events.push(...run.deploy(best.cardId, best.at))
  }
  return events
}

const bestMove = (run: Run): Move | undefined => {
  let best: Move | undefined
  let bestValue = Number.NEGATIVE_INFINITY
  for (const piece of run.board.filter((p) => p.side === 'player')) {
    for (const move of run.legalMoves(piece.id)) {
      const value = moveValue(run.board, move)
      if (value > bestValue) {
        best = move
        bestValue = value
      }
    }
  }
  return best
}

const forceDeploy = (run: Run): RunEvent[] => {
  const card = run.hand[0]
  const at = run.deployCells()[0]
  return card && at ? run.deploy(card.id, at) : []
}

const passOrDeploy = (run: Run): RunEvent[] => {
  const passed = run.endTurn()
  if (passed.length > 0) return passed
  if (run.hand.length === 0) run.redraw()
  return forceDeploy(run)
}

type Outcome = { cleared: number; ending: string }

const lossOf = (events: readonly RunEvent[]): string | undefined => {
  const lost = events.find((e) => e.type === 'lost')
  return lost?.type === 'lost' ? `lost:${lost.reason}` : undefined
}

const playRound = (run: Run): string => {
  for (let step = 0; step < MAX_STEPS && run.phase === 'round'; step++) {
    const dropped = lossOf(deployAll(run))
    if (dropped) return dropped
    const found = bestMove(run)
    const idle = found?.piece.kind === 'king' && !found.capture && run.canEndTurn()
    const move = idle ? undefined : found
    const events = move ? run.move(move.piece.id, move.to) : passOrDeploy(run)
    const lost = lossOf(events)
    if (lost) return lost
    if (events.length === 0 && run.phase === 'round') return 'bot stuck'
  }
  return run.phase
}

const shop = (run: Run): void => {
  for (const offer of [...run.offers].sort((a, b) => a.cost - b.cost)) run.buy(offer.id)
  run.leaveShop()
}

const playRun = (seed: number): Outcome => {
  const run = new Run(seed)
  let cleared = 0
  for (;;) {
    const result = playRound(run)
    if (result === 'shop') {
      cleared++
      shop(run)
      continue
    }
    if (result === 'won') return { cleared: cleared + 1, ending: 'won' }
    return { cleared, ending: result }
  }
}

const outcomes = Array.from({ length: RUNS }, (_, i) => playRun(i + 1))
const reached = ROUNDS.map(
  (round, i) => `${round.name}: ${outcomes.filter((o) => o.cleared > i).length}/${RUNS}`,
)
const endings = new Map<string, number>()
for (const o of outcomes) endings.set(o.ending, (endings.get(o.ending) ?? 0) + 1)
console.log(`cleared ${reached.join(', ')}`)
console.log(`endings ${[...endings].map(([k, v]) => `${k} ${v}`).join(', ')}`)

const isolated = (index: number): number => {
  let cleared = 0
  for (let seed = 1; seed <= RUNS; seed++) {
    const run = new Run(seed * 31)
    run.roundIndex = index
    for (let i = 0; i < Math.round(index * 1.5); i++) {
      const kind = UPGRADES[i % UPGRADES.length] ?? 'knight'
      run.deck = [...run.deck, { id: `u${i}`, kind }]
    }
    run.relics = [...RELICS]
      .sort((a, b) => a.cost - b.cost)
      .slice(0, index)
      .map((r) => r.id)
    run.startRound()
    const result = playRound(run)
    if (result === 'shop' || result === 'won') cleared++
  }
  return cleared
}

console.log(
  `isolated ${ROUNDS.map((round, i) => `${round.name}: ${isolated(i)}/${RUNS}`).join(', ')}`,
)
