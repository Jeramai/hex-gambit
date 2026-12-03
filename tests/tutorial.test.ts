import { describe, expect, it } from 'vitest'
import { attackersOf } from '../src/rules/danger'
import { hex, sameHex } from '../src/rules/hex'
import type { PieceKind } from '../src/rules/pieces'
import { Run, type RunEvent } from '../src/rules/run'
import { TUTORIAL } from '../src/tutorial/steps'
import { must } from './must'

const step = (i: number) => must(TUTORIAL[i])

const drop = (run: Run, kind: PieceKind, q: number, r: number) => {
  const card = must(run.hand.find((c) => c.kind === kind))
  return run.deploy(card.id, hex(q, r))
}

const take = (run: Run, kind: PieceKind, q: number, r: number): RunEvent[] => {
  const piece = must(run.board.find((p) => p.side === 'player' && p.kind === kind))
  return run.move(piece.id, hex(q, r))
}

const labels = (events: RunEvent[]) =>
  events.flatMap((e) => (e.type === 'move' && e.score ? e.score.lines.map((l) => l.label) : []))

const myKing = (run: Run) => must(run.board.find((p) => p.side === 'player' && p.kind === 'king'))

const none = { captures: 0, deploys: 0, moves: 0 }

describe('tutorial', () => {
  const run = new Run(7)

  it('1: shows both kings and only lets the rook drop where it can reach the pawn', () => {
    step(0).setup(run)
    expect(run.board.filter((p) => p.kind === 'king').map((p) => p.side)).toEqual([
      'player',
      'enemy',
    ])
    const cells = run.deployCells()
    expect(cells.length).toBeGreaterThan(0)
    expect(cells.length).toBeLessThan(run.zoneCells().length)
    expect(drop(run, 'rook', 0, 4)).toHaveLength(1)
    expect(step(0).done(run, { ...none, deploys: 1 })).toBe(true)
  })

  it('2: allows only the pawn capture', () => {
    step(1).setup(run)
    const rook = must(run.board.find((p) => p.side === 'player' && p.kind === 'rook'))
    const moves = run.legalMoves(rook.id)
    expect(moves.map((m) => m.capture?.kind)).toEqual(['pawn'])
    expect(labels(take(run, 'rook', 0, -2))).toEqual(['Took pawn', 'Check'])
    expect(run.phase).toBe('round')
  })

  it('3: wins the round by taking the king', () => {
    step(2).setup(run)
    const events = take(run, 'rook', 0, -5)
    expect(labels(events)).toContain('Took king')
    expect(events.at(-1)?.type).toBe('roundWon')
    expect(step(2).done(run, none)).toBe(true)
  })

  it('4: starts with your king attacked and clears when it steps out of the line', () => {
    step(3).setup(run)
    const king = myKing(run)
    expect(attackersOf(run.board, king)).toHaveLength(1)
    expect(step(3).done(run, none)).toBe(false)
    run.move(king.id, hex(1, 4))
    expect(run.phase).toBe('round')
    expect(step(3).done(run, { ...none, moves: 1 })).toBe(true)
  })

  it('4: does not let the king stay in the line', () => {
    step(3).setup(run)
    expect(run.move(myKing(run).id, hex(0, 4))).toEqual([])
    expect(run.legalMoves(myKing(run).id).length).toBeGreaterThan(0)
  })

  it('5: rewards Fork and Check for the knight capture', () => {
    step(4).setup(run)
    expect(labels(take(run, 'knight', 1, 0))).toEqual(['Took pawn', 'Fork', 'Check'])
  })

  it('6: wins by taking the king with the enemy answering', () => {
    const run = new Run(1)
    step(5).setup(run)
    drop(run, 'rook', 0, 4)
    expect(take(run, 'rook', 0, -1)).toEqual([])
    run.endTurn()
    take(run, 'rook', 0, -1)
    const events = take(run, 'rook', 0, -5)
    expect(events.at(-1)?.type).toBe('roundWon')
    expect(step(5).done(run, { ...none, captures: 2, deploys: 1 })).toBe(true)
  })

  it('6: starts with your king on the board, so its cell is not a drop cell', () => {
    step(5).setup(run)
    expect(myKing(run).at).toEqual(hex(0, 5))
    expect(run.deployCells().some((h) => sameHex(h, hex(0, 5)))).toBe(false)
    expect(run.deployCells().some((h) => sameHex(h, hex(0, 4)))).toBe(true)
  })
})
