import { describe, expect, it } from 'vitest'
import type { Side } from '../src/rules/pieces'
import { pickSeat } from '../src/rules/seats'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const C = 'c'.repeat(32)
const onlineOnly =
  (...seats: Side[]) =>
  (seat: Side) =>
    seats.includes(seat)

describe('pickSeat', () => {
  it('gives a returning player their own seat while the old socket is still open', () => {
    expect(pickSeat({ player: A, enemy: B }, A, onlineOnly('player', 'enemy'))).toBe('player')
    expect(pickSeat({ player: A, enemy: B }, B, onlineOnly('player', 'enemy'))).toBe('enemy')
  })

  it('keeps seats when both players come back in the other order', () => {
    expect(pickSeat({ player: A, enemy: B }, B, onlineOnly())).toBe('enemy')
  })

  it('turns away a stranger while both seats are online', () => {
    expect(pickSeat({ player: A, enemy: B }, C, onlineOnly('player', 'enemy'))).toBe(undefined)
    expect(pickSeat({}, undefined, onlineOnly('player', 'enemy'))).toBe(undefined)
  })

  it('fills the first free seat for a new player', () => {
    expect(pickSeat({}, A, onlineOnly())).toBe('player')
    expect(pickSeat({ player: A }, B, onlineOnly('player'))).toBe('enemy')
  })
})
