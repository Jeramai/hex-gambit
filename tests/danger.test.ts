import { describe, expect, it } from 'vitest'
import {
  attackersAfterMove,
  attackersOf,
  attackersOfDeploy,
  deployIsUnsafe,
  moveIsUnsafe,
} from '../src/rules/danger'
import { hex } from '../src/rules/hex'
import { movesFor } from '../src/rules/moves'
import type { Piece } from '../src/rules/pieces'

const rook: Piece = { id: 'r', kind: 'rook', side: 'enemy', at: hex(0, -4), moved: true }
const knight: Piece = { id: 'n', kind: 'knight', side: 'enemy', at: hex(-1, 1), moved: true }
const bishop: Piece = { id: 'b', kind: 'bishop', side: 'player', at: hex(1, 3), moved: true }

describe('danger', () => {
  it('flags a move onto a cell the enemy can capture', () => {
    const moves = movesFor([rook, bishop], bishop)
    const onFile = moves.find((m) => m.to.q === 0)
    const offFile = moves.find((m) => m.to.q === 2)
    expect(onFile && moveIsUnsafe([rook, bishop], onFile)).toBe(true)
    expect(offFile && moveIsUnsafe([rook, bishop], offFile)).toBe(false)
  })

  it('flags a deploy cell on an enemy line', () => {
    expect(deployIsUnsafe([rook], hex(0, 4))).toBe(true)
    expect(deployIsUnsafe([rook], hex(2, 3))).toBe(false)
  })

  it('names every enemy that can hit a cell', () => {
    const ids = attackersOfDeploy([rook, knight], hex(0, 3)).map((p) => p.id)
    expect(ids.sort()).toEqual(['n', 'r'])
  })

  it('names the attackers of a piece and of its destination', () => {
    const exposed: Piece = { ...bishop, at: hex(0, 2) }
    expect(attackersOf([rook, exposed], exposed).map((p) => p.id)).toEqual(['r'])
    const move = movesFor([rook, bishop], bishop).find((m) => m.to.q === 0)
    expect(move && attackersAfterMove([rook, bishop], move).map((p) => p.id)).toEqual(['r'])
  })
})
