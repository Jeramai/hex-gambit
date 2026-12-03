import { describe, expect, it } from 'vitest'
import { RELICS } from '../src/rules/relics'
import { Run } from '../src/rules/run'
import { parseRunSave } from '../src/rules/runSave'
import { must } from './must'

const midRun = (): Run => {
  const run = new Run(42)
  run.embers = 11
  run.relics = [must(RELICS[0]).id]
  run.roundIndex = 1
  run.startRound()
  return run
}

describe('run save', () => {
  it('resumes the same round with the same board and hand', () => {
    const run = midRun()
    const save = must(parseRunSave(JSON.stringify(run.toSave())))
    const resumed = Run.resume(save)
    expect(resumed.roundIndex).toBe(1)
    expect(resumed.embers).toBe(11)
    expect(resumed.relics).toEqual(run.relics)
    expect(resumed.board).toEqual(run.board)
    expect(resumed.hand).toEqual(run.hand)
    expect(resumed.drawPile).toEqual(run.drawPile)
  })

  it('keeps the round start after moves in the round', () => {
    const run = midRun()
    const before = run.toSave()
    const card = must(run.hand[0])
    run.deploy(card.id, must(run.deployCells()[0]))
    expect(run.toSave()).toEqual(before)
  })

  it('resumes into the shop with the same offers', () => {
    const run = midRun()
    run.phase = 'shop'
    run.offers = [
      { id: 'offer-1', type: 'piece', kind: 'rook', cost: 6, sold: true },
      { id: 'offer-2', type: 'relic', relicId: must(RELICS[1]).id, cost: 5 },
    ]
    run.rerollCost = 3
    const resumed = Run.resume(must(parseRunSave(JSON.stringify(run.toSave()))))
    expect(resumed.phase).toBe('shop')
    expect(resumed.offers).toEqual(run.offers)
    expect(resumed.rerollCost).toBe(3)
    resumed.leaveShop()
    run.leaveShop()
    expect(resumed.roundIndex).toBe(2)
    expect(resumed.board).toEqual(run.board)
  })

  it('rejects broken or foreign data', () => {
    expect(parseRunSave(null)).toBe(undefined)
    expect(parseRunSave('not json')).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), version: 2 }))).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), roundIndex: 99 }))).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), relics: ['nope'] }))).toBe(undefined)
    const badShop = {
      offers: [{ id: 'x', type: 'relic', relicId: 'nope', cost: 1 }],
      rerollCost: 2,
    }
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), shop: badShop }))).toBe(undefined)
  })
})
