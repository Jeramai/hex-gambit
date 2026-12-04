import { type Board, pieceAt } from './board'
import { dropKeepsKingSafe, inCheck, safeMoves } from './check'
import { type Brain, enemyChoice } from './enemy'
import { ALL_CELLS, type Hex, row, sameHex } from './hex'
import { applyMove, type Move } from './moves'
import type { Piece, PieceKind, Side } from './pieces'
import { createRng, pick, type Rng, shuffle } from './random'
import { RELICS } from './relics'
import {
  ENEMY_ZONE_ROW,
  HAND_SIZE,
  MAX_RELICS,
  PLAYER_KING_AT,
  PLAYER_ZONE_ROW,
  REDRAWS,
  ROUNDS,
  type RoundSpec,
  SCORE_PER_EMBER,
  STARTING_DECK,
} from './rounds'
import type { RunSave } from './runSave'
import { type ScoreResult, scoreMove } from './score'

export type Phase = 'round' | 'shop' | 'lost' | 'won'

export type LossReason = 'king' | 'mate' | 'moves'

export type Card = { readonly id: string; readonly kind: PieceKind }

export type Offer = (
  | { readonly id: string; readonly type: 'relic'; readonly relicId: string; readonly cost: number }
  | { readonly id: string; readonly type: 'piece'; readonly kind: PieceKind; readonly cost: number }
) & { readonly sold?: boolean }

export type Reward = {
  readonly base: number
  readonly loot: number
  readonly movesLeft: number
  readonly interest: number
  readonly total: number
}

export type RunEvent =
  | { readonly type: 'deploy'; readonly piece: Piece }
  | {
      readonly type: 'move'
      readonly by: Side
      readonly move: Move
      readonly promoted: boolean
      readonly score?: ScoreResult
    }
  | { readonly type: 'roundWon'; readonly reward: Reward }
  | { readonly type: 'lost'; readonly reason: LossReason }
  | { readonly type: 'won' }
  | { readonly type: 'pass' }
  | { readonly type: 'refill' }

export const PIECE_COST: Record<PieceKind, number> = {
  pawn: 2,
  knight: 4,
  bishop: 4,
  rook: 6,
  queen: 9,
  king: 12,
}

const SHOP_PIECES: readonly PieceKind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen']
const SHOP_SLOTS = 3
const BASE_REROLL = 2

export class Run {
  phase: Phase = 'round'
  roundIndex = 0
  embers = 4
  deck: Card[]
  drawPile: Card[] = []
  hand: Card[] = []
  board: Board = []
  movesLeft = 0
  redrawsLeft = 0
  deployedThisTurn = false
  waiting: readonly string[] = []
  refilled = false
  score = 0
  streak = 0
  relics: string[] = []
  offers: Offer[] = []
  rerollCost = BASE_REROLL
  lastReward: Reward | undefined
  label: string | undefined
  enemyReplies = true
  brain: Brain
  deployFilter: ((at: Hex) => boolean) | undefined
  moveFilter: ((move: Move) => boolean) | undefined
  private rng: Rng
  private nextId = 0
  private roundStartId = 0

  constructor(readonly seed: number) {
    this.rng = createRng(seed)
    this.deck = STARTING_DECK.map((kind) => this.card(kind))
    this.brain = this.round.brain
    this.startRound()
  }

  static resume(save: RunSave): Run {
    const run = new Run(save.seed)
    run.roundIndex = save.roundIndex
    run.embers = save.embers
    run.deck = [...save.deck]
    run.relics = [...save.relics]
    run.nextId = save.nextId
    if (!save.shop) {
      run.startRound()
      return run
    }
    run.phase = 'shop'
    run.offers = [...save.shop.offers]
    run.rerollCost = save.shop.rerollCost
    run.board = []
    run.hand = []
    run.rng = createRng(save.seed + save.roundIndex * 7919 + save.nextId)
    return run
  }

  toSave(): RunSave {
    const shop = this.phase === 'shop'
    return {
      version: 1,
      seed: this.seed,
      roundIndex: this.roundIndex,
      embers: this.embers,
      deck: this.deck,
      relics: this.relics,
      nextId: shop ? this.nextId : this.roundStartId,
      ...(shop ? { shop: { offers: this.offers, rerollCost: this.rerollCost } } : {}),
    }
  }

  get round(): RoundSpec {
    const spec = ROUNDS[this.roundIndex]
    if (!spec) throw new Error(`no round ${this.roundIndex}`)
    return spec
  }

  get dropCost(): number {
    return this.label ? 0 : (this.round.boss?.dropCost ?? 0)
  }

  // End turn needs a drop, and a toll round already charged for it.
  get passCost(): number {
    return this.dropCost > 0 ? 0 : 1
  }

  get isLastRound(): boolean {
    return this.roundIndex === ROUNDS.length - 1
  }

  startRound(): void {
    const spec = this.round
    this.roundStartId = this.nextId
    this.rng = createRng(this.seed + this.roundIndex * 7919)
    this.phase = 'round'
    this.score = 0
    this.streak = 0
    this.movesLeft = spec.moves
    this.brain = spec.brain
    this.redrawsLeft = REDRAWS
    this.deployedThisTurn = false
    this.waiting = []
    this.refilled = false
    this.board = [
      {
        id: `king-${this.roundIndex}`,
        kind: 'king',
        side: 'player',
        at: PLAYER_KING_AT,
        moved: false,
      },
    ]
    this.drawPile = shuffle(this.rng, this.deck)
    this.hand = []
    this.draw()
    this.spawnEnemies()
  }

  zoneCells(): Hex[] {
    return ALL_CELLS.filter((h) => row(h) >= PLAYER_ZONE_ROW && !pieceAt(this.board, h))
  }

  deployCells(): Hex[] {
    if (this.movesLeft < this.dropCost) return []
    const filter = this.deployFilter
    return filter ? this.zoneCells().filter(filter) : this.zoneCells()
  }

  deploy(cardId: string, at: Hex): RunEvent[] {
    const card = this.hand.find((c) => c.id === cardId)
    if (this.phase !== 'round' || !card) return []
    if (!this.deployCells().some((h) => sameHex(h, at))) return []
    this.movesLeft -= this.dropCost
    const piece: Piece = { id: card.id, kind: card.kind, side: 'player', at, moved: false }
    this.hand = this.hand.filter((c) => c.id !== cardId)
    this.board = [...this.board, piece]
    this.deployedThisTurn = true
    if (this.enemyReplies) this.waiting = [...this.waiting, piece.id]
    return [{ type: 'deploy', piece }, ...this.stuck()]
  }

  legalMoves(pieceId: string): Move[] {
    const piece = this.board.find((p) => p.id === pieceId && p.side === 'player')
    if (this.phase !== 'round' || !piece || this.waiting.includes(piece.id)) return []
    const moves = safeMoves(this.board, piece)
    return this.moveFilter ? moves.filter(this.moveFilter) : moves
  }

  move(pieceId: string, to: Hex): RunEvent[] {
    const move = this.legalMoves(pieceId).find((m) => sameHex(m.to, to))
    if (!move) return []
    const events: RunEvent[] = []
    const applied = applyMove(this.board, move)
    const score = scoreMove({
      move,
      mover: applied.moved,
      boardAfter: applied.board,
      streak: this.streak,
      isLastMove: this.movesLeft === 1,
      relics: this.relics,
      coldTile: this.round.boss?.coldTile,
    })
    this.board = applied.board
    this.deployedThisTurn = false
    this.waiting = []
    this.streak = move.capture ? this.streak + 1 : 0
    this.score += score.total
    this.movesLeft -= 1
    events.push({
      type: 'move',
      by: 'player',
      move,
      promoted: applied.promoted,
      score: move.capture ? score : undefined,
    })

    if (move.capture?.kind === 'king') return [...events, this.finishRound()]
    return [...events, ...this.enemyReply()]
  }

  canEndTurn(): boolean {
    return (
      this.phase === 'round' &&
      this.enemyReplies &&
      this.deployedThisTurn &&
      this.movesLeft > 0 &&
      !inCheck(this.board, 'player')
    )
  }

  endTurn(): RunEvent[] {
    if (!this.canEndTurn()) return []
    this.movesLeft -= this.passCost
    this.deployedThisTurn = false
    this.waiting = []
    this.streak = 0
    return [{ type: 'pass' }, ...this.enemyReply()]
  }

  private enemyReply(): RunEvent[] {
    const reply = this.enemyReplies ? enemyChoice(this.board, this.rng, this.brain) : undefined
    if (!reply) return [...this.refill(), ...this.stuck()]
    const answered = applyMove(this.board, reply)
    this.board = answered.board
    const event: RunEvent = { type: 'move', by: 'enemy', move: reply, promoted: answered.promoted }
    if (reply.capture?.kind === 'king') return [event, this.lose('king')]
    return [event, ...this.refill(), ...this.stuck()]
  }

  // Once per round, a new turn deals a fresh hand after the last card; it costs no redraw.
  private refill(): RunEvent[] {
    const empty = this.hand.length === 0 && this.drawPile.length > 0
    if (!this.enemyReplies || this.refilled || !empty) return []
    this.refilled = true
    this.draw()
    return [{ type: 'refill' }]
  }

  canRedraw(): boolean {
    return (
      this.phase === 'round' &&
      !this.deployedThisTurn &&
      this.redrawsLeft > 0 &&
      this.drawPile.length > 0
    )
  }

  redraw(): boolean {
    if (!this.canRedraw()) return false
    this.redrawsLeft -= 1
    this.drawPile = shuffle(this.rng, [...this.drawPile, ...this.hand])
    this.hand = []
    this.draw()
    return true
  }

  canAct(): boolean {
    if (this.phase !== 'round' || this.movesLeft === 0) return false
    if (this.canEndTurn()) return true
    const ready = this.board.filter((p) => p.side === 'player' && !this.waiting.includes(p.id))
    if (ready.some((p) => safeMoves(this.board, p).length > 0)) return true
    const checked = inCheck(this.board, 'player')
    const cells = this.deployCells().filter(
      (at) => !checked || dropKeepsKingSafe(this.board, 'player', at),
    )
    const hasCards = this.movesLeft >= this.dropCost && (this.hand.length > 0 || this.canRedraw())
    return hasCards && cells.length > 0
  }

  private stuck(): RunEvent[] {
    if (this.phase !== 'round' || this.canAct()) return []
    const mated = this.movesLeft > 0 && inCheck(this.board, 'player')
    return [this.lose(mated ? 'mate' : 'moves')]
  }

  buy(offerId: string): boolean {
    const offer = this.offers.find((o) => o.id === offerId)
    if (this.phase !== 'shop' || !offer || offer.sold || offer.cost > this.embers) return false
    if (offer.type === 'relic') {
      if (this.relics.length >= MAX_RELICS) return false
      this.relics = [...this.relics, offer.relicId]
    } else {
      this.deck = [...this.deck, this.card(offer.kind)]
    }
    this.embers -= offer.cost
    this.offers = this.offers.map((o) => (o.id === offerId ? { ...o, sold: true } : o))
    return true
  }

  reroll(): boolean {
    if (this.phase !== 'shop' || this.embers < this.rerollCost) return false
    this.embers -= this.rerollCost
    this.rerollCost += 1
    this.offers = this.rollOffers()
    return true
  }

  leaveShop(): void {
    if (this.phase !== 'shop') return
    this.roundIndex += 1
    this.startRound()
  }

  private lose(reason: LossReason): RunEvent {
    this.phase = 'lost'
    return { type: 'lost', reason }
  }

  private finishRound(): RunEvent {
    const interest = Math.min(3, Math.floor(this.embers / 5))
    const base = this.round.reward
    const loot = Math.floor(this.score / SCORE_PER_EMBER)
    const reward: Reward = {
      base,
      loot,
      movesLeft: this.movesLeft,
      interest,
      total: base + loot + this.movesLeft + interest,
    }
    this.embers += reward.total
    this.lastReward = reward
    if (this.isLastRound) {
      this.phase = 'won'
      return { type: 'won' }
    }
    this.phase = 'shop'
    this.rerollCost = BASE_REROLL
    this.offers = this.rollOffers()
    return { type: 'roundWon', reward }
  }

  private rollOffers(): Offer[] {
    const offers: Offer[] = []
    const relicPool = () =>
      RELICS.filter(
        (r) =>
          !this.relics.includes(r.id) &&
          !offers.some((o) => o.type === 'relic' && o.relicId === r.id),
      )
    for (let i = 0; i < SHOP_SLOTS; i++) {
      const pool = relicPool()
      const id = `offer-${this.nextId++}`
      if (pool.length > 0 && this.rng() < 0.6) {
        const relic = pick(this.rng, pool)
        offers.push({ id, type: 'relic', relicId: relic.id, cost: relic.cost })
      } else {
        const kind = pick(this.rng, SHOP_PIECES)
        offers.push({ id, type: 'piece', kind, cost: PIECE_COST[kind] })
      }
    }
    return offers
  }

  private draw(): void {
    const room = HAND_SIZE - this.hand.length
    this.hand = [...this.hand, ...this.drawPile.slice(0, room)]
    this.drawPile = this.drawPile.slice(room)
  }

  private spawnEnemies(): void {
    const free = shuffle(
      this.rng,
      ALL_CELLS.filter((h) => row(h) <= ENEMY_ZONE_ROW && !pieceAt(this.board, h)),
    ).sort((a, b) => row(a) - row(b))
    const back = free.slice(0, 6)
    const rest = shuffle(this.rng, free.slice(6))
    const front = [...rest].sort((a, b) => row(b) - row(a))
    const poolFor = (kind: PieceKind) => {
      if (kind === 'king') return back
      if (kind === 'pawn') return front
      return rest
    }
    const pieces: Piece[] = []
    for (const kind of this.round.enemies) {
      const pool = poolFor(kind)
      const at = pool.find((h) => !pieces.some((p) => sameHex(p.at, h)))
      if (!at) continue
      pieces.push({ id: `e${this.nextId++}`, kind, side: 'enemy', at, moved: true })
    }
    this.board = [...this.board, ...pieces]
  }

  private card(kind: PieceKind): Card {
    return { id: `p${this.nextId++}`, kind }
  }
}
