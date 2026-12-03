import type { Side } from './pieces'

export type SeatTokens = Readonly<Partial<Record<Side, string>>>

export const SEATS: readonly Side[] = ['player', 'enemy']
export const SEAT_TOKEN = /^[a-f0-9]{32}$/

export const pickSeat = (
  tokens: SeatTokens,
  token: string | undefined,
  online: (seat: Side) => boolean,
): Side | undefined =>
  SEATS.find((seat) => token !== undefined && tokens[seat] === token) ??
  SEATS.find((seat) => !online(seat))
