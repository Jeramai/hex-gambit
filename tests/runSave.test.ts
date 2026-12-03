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

  it('rejects broken or foreign data', () => {
    expect(parseRunSave(null)).toBe(undefined)
    expect(parseRunSave('not json')).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), version: 2 }))).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), roundIndex: 99 }))).toBe(undefined)
    expect(parseRunSave(JSON.stringify({ ...midRun().toSave(), relics: ['nope'] }))).toBe(undefined)
  })
})
