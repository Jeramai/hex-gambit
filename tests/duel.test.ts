import { describe, expect, it } from 'vitest'
import {
  applyDuel,
  type DuelState,
  duelDeployCells,
  duelMoves,
  forfeit,
  startDuel,
} from '../src/rules/duel'
import { parseClientMessage, toSeat, viewFor } from '../src/rules/duelView'
import { hex } from '../src/rules/hex'
import { safeMoves } from '../src/rules/check'
import { HAND_SIZE } from '../src/rules/rounds'
import { must } from './must'

const firstCard = (state: DuelState, side: 'player' | 'enemy') => must(state.seats[side].hand[0])

describe('duel', () => {
  it('starts with both kings, a full hand each, and the bottom player to move', () => {
    const state = startDuel(1)
    expect(state.board.map((p) => `${p.side}:${p.kind}@${p.at.q},${p.at.r}`)).toEqual([
      'player:king@0,5',
      'enemy:king@0,-5',
    ])
    expect(state.seats.player.hand).toHaveLength(HAND_SIZE)
    expect(state.seats.enemy.hand).toHaveLength(HAND_SIZE)
    expect(state.turn).toBe('player')
  })

  it('takes one action per turn and refills the hand after a drop', () => {
    const state = startDuel(2)
    const card = firstCard(state, 'player')
    expect(applyDuel(state, 'enemy', { type: 'deploy', cardId: card.id, at: hex(1, 4) })).toBe(
      undefined,
    )
    expect(applyDuel(state, 'player', { type: 'deploy', cardId: card.id, at: hex(0, 0) })).toBe(
      undefined,
    )
    const next = must(
      applyDuel(state, 'player', { type: 'deploy', cardId: card.id, at: hex(1, 4) }),
    )
    expect(next.turn).toBe('enemy')
    expect(next.seats.player.hand).toHaveLength(HAND_SIZE)
    expect(next.seats.player.hand.some((c) => c.id === card.id)).toBe(false)
    expect(next.last).toMatchObject({ type: 'deploy', by: 'player' })
  })

  it('ends the duel when a king falls', () => {
    const start = startDuel(3)
    const state: DuelState = {
      ...start,
      board: [
        ...start.board,
        { id: 'r', kind: 'rook', side: 'player', at: hex(0, -1), moved: true },
      ],
    }
    const won = must(applyDuel(state, 'player', { type: 'move', pieceId: 'r', to: hex(0, -5) }))
    expect(won.winner).toBe('player')
    expect(viewFor(won, 'player')).toMatchObject({ status: 'over', youWon: true })
    expect(viewFor(won, 'enemy')).toMatchObject({ status: 'over', youWon: false })
    expect(applyDuel(won, 'enemy', { type: 'move', pieceId: 'king-enemy', to: hex(0, -4) })).toBe(
      undefined,
    )
  })

  it('keeps the captured pieces of each side through later turns', () => {
    const start = startDuel(5)
    const state: DuelState = {
      ...start,
      board: [
        ...start.board,
        { id: 'r', kind: 'rook', side: 'player', at: hex(0, -1), moved: true },
        { id: 'n', kind: 'knight', side: 'enemy', at: hex(0, -3), moved: true },
      ],
    }
    expect(viewFor(state, 'player')).toMatchObject({ captured: [], lost: [] })
    const took = must(applyDuel(state, 'player', { type: 'move', pieceId: 'r', to: hex(0, -3) }))
    const at = must(duelDeployCells(took, 'enemy')[0])
    const next = must(
      applyDuel(took, 'enemy', { type: 'deploy', cardId: firstCard(took, 'enemy').id, at }),
    )
    expect(viewFor(next, 'player')).toMatchObject({ captured: ['knight'], lost: [] })
    expect(viewFor(next, 'enemy')).toMatchObject({ captured: [], lost: ['knight'] })
  })

  it('shows the top player the board from their own side', () => {
    let state = must(
      applyDuel(startDuel(4), 'player', {
        type: 'deploy',
        cardId: firstCard(startDuel(4), 'player').id,
        at: hex(1, 4),
      }),
    )
    const card = firstCard(state, 'enemy')
    const action = toSeat({ type: 'deploy', cardId: card.id, at: hex(1, 4) }, 'enemy')
    expect(action).toMatchObject({ at: { q: -1, r: -4 } })
    state = must(applyDuel(state, 'enemy', action))
    const view = viewFor(state, 'enemy')
    const own = view.board.filter((p) => p.side === 'player')
    expect(own.map((p) => `${p.kind}@${p.at.q},${p.at.r}`).sort()).toEqual(
      [`${card.kind}@1,4`, 'king@0,5'].sort(),
    )
    for (const piece of own) {
      const seen = safeMoves(view.board, piece).map((m) => `${-m.to.q},${-m.to.r}`)
      const real = duelMoves({ ...state, turn: 'enemy' }, 'enemy', piece.id).map(
        (m) => `${m.to.q},${m.to.r}`,
      )
      expect(seen.sort()).toEqual(real.sort())
    }
  })

  it('accepts only well-formed client messages', () => {
    expect(parseClientMessage('{"type":"move","pieceId":"a","to":{"q":1,"r":2}}')).toEqual({
      type: 'move',
      pieceId: 'a',
      to: { q: 1, r: 2 },
    })
    expect(parseClientMessage('{"type":"move","pieceId":"a","to":{"q":1.5,"r":2}}')).toBe(undefined)
    expect(parseClientMessage('not json')).toBe(undefined)
    expect(parseClientMessage('{"type":"rematch"}')).toEqual({ type: 'rematch' })
  })
})

describe('duel forfeit', () => {
  it('gives the match to the side that stays', () => {
    const next = must(forfeit(startDuel(1), 'enemy'))
    expect(next).toMatchObject({ winner: 'player', ending: 'forfeit' })
    expect(viewFor(next, 'enemy')).toMatchObject({ status: 'over', youWon: false })
  })

  it('does not change a finished match', () => {
    const over = must(forfeit(startDuel(1), 'enemy'))
    expect(forfeit(over, 'player')).toBe(undefined)
  })

  it('reads a resign message', () => {
    expect(parseClientMessage('{"type":"resign"}')).toEqual({ type: 'resign' })
  })
})
