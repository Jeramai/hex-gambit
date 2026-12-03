import { must } from './must'
import { describe, expect, it } from 'vitest'
import { row } from '../src/rules/hex'
import { Run } from '../src/rules/run'
import { HAND_SIZE, PLAYER_KING_AT, ROUNDS, SCORE_PER_EMBER } from '../src/rules/rounds'

describe('Run', () => {
  it('starts round one with a full hand, your king, and the enemy army in the far zone', () => {
    const run = new Run(1)
    expect(run.phase).toBe('round')
    expect(run.hand).toHaveLength(HAND_SIZE)
    const mine = run.board.filter((p) => p.side === 'player')
    expect(mine.map((p) => p.kind)).toEqual(['king'])
    expect(must(mine[0]).at).toEqual(PLAYER_KING_AT)
    const enemies = run.board.filter((p) => p.side === 'enemy')
    expect(enemies).toHaveLength(must(ROUNDS[0]).enemies.length)
    for (const e of enemies) expect(row(e.at)).toBeLessThanOrEqual(-4)
  })

  it('deploys only into the near zone', () => {
    const run = new Run(2)
    const card = must(run.hand[0])
    expect(run.deploy(card.id, { q: 0, r: 0 })).toEqual([])
    const cell = must(run.deployCells()[0])
    expect(run.deploy(card.id, cell)).toHaveLength(1)
    expect(run.hand).toHaveLength(HAND_SIZE - 1)
  })

  it('allows a redraw only before the first drop of a turn', () => {
    const run = new Run(3)
    expect(run.canRedraw()).toBe(true)
    const card = run.hand.find((c) => c.kind === 'pawn') ?? must(run.hand[0])
    run.deploy(card.id, must(run.deployCells()[0]))
    expect(run.redraw()).toBe(false)
    const move = must(run.legalMoves(card.id)[0])
    run.move(card.id, move.to)
    expect(run.redraw()).toBe(run.phase === 'round')
  })

  it('spends a move and lets the enemy answer', () => {
    const run = new Run(3)
    const card = run.hand.find((c) => c.kind === 'pawn') ?? must(run.hand[0])
    run.deploy(card.id, must(run.deployCells()[0]))
    const move = must(run.legalMoves(card.id)[0])
    const events = run.move(card.id, move.to)
    expect(run.movesLeft).toBe(must(ROUNDS[0]).moves - 1)
    expect(events[0]?.type).toBe('move')
  })

  it('opens the shop after taking the king, pays score as embers, and buys', () => {
    const run = new Run(4)
    run.score = SCORE_PER_EMBER * 3
    const king = must(run.board.find((p) => p.side === 'enemy' && p.kind === 'king'))
    run.board = [
      {
        id: 'q',
        kind: 'queen',
        side: 'player',
        at: { q: king.at.q, r: king.at.r + 1 },
        moved: true,
      },
      ...run.board.filter((p) => p.side === 'player' || p.kind === 'king'),
    ]
    const embersBefore = run.embers
    const events = run.move('q', king.at)
    const won = events.at(-1)
    expect(won?.type).toBe('roundWon')
    if (won?.type !== 'roundWon') return
    expect(won.reward.loot).toBeGreaterThanOrEqual(3)
    expect(run.embers).toBe(embersBefore + won.reward.total)
    expect(run.phase).toBe('shop')
    expect(run.offers).toHaveLength(3)
    run.embers = 99
    const offer = must(run.offers[0])
    expect(run.buy(offer.id)).toBe(true)
    run.leaveShop()
    expect(run.roundIndex).toBe(1)
    expect(run.phase).toBe('round')
    expect(run.board.some((p) => p.side === 'player' && p.kind === 'king')).toBe(true)
  })

  it('does not win on score alone', () => {
    const run = new Run(6)
    run.score = 100_000
    const card = must(run.hand[0])
    run.deploy(card.id, must(run.deployCells()[0]))
    const move = must(run.legalMoves(card.id).find((m) => !m.capture))
    run.move(card.id, move.to)
    expect(run.phase).toBe('round')
  })

  it('only offers king moves that leave the line of the rook', () => {
    const run = new Run(8)
    const myKing = must(run.board.find((p) => p.side === 'player' && p.kind === 'king'))
    run.board = [
      ...run.board,
      {
        id: 'er',
        kind: 'rook',
        side: 'enemy',
        at: { q: myKing.at.q, r: myKing.at.r - 3 },
        moved: true,
      },
    ]
    const moves = run.legalMoves(myKing.id)
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.some((m) => m.to.q === myKing.at.q)).toBe(false)
  })

  it('loses when moves run out before the king falls', () => {
    const run = new Run(5)
    run.movesLeft = 1
    const card = must(run.hand[0])
    run.deploy(card.id, must(run.deployCells()[0]))
    const move = must(run.legalMoves(card.id).find((m) => !m.capture))
    const events = run.move(card.id, move.to)
    expect(events.at(-1)).toEqual({ type: 'lost', reason: 'moves' })
  })
})
