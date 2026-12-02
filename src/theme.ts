import type { TileColor } from './rules/hex'
import type { PieceKind } from './rules/pieces'

export const SWATCH = {
  ink: 0x0b1d1c,
  deep: 0x0f2524,
  spruce: 0x14302f,
  teal: 0x24504c,
  sea: 0x24605a,
  seafoam: 0x8fbfa8,
  moss: 0x3d6656,
  walnut: 0x5a3a24,
  walnutRim: 0x7a5236,
  sandLight: 0xe8c48e,
  sandMid: 0xd1a46f,
  sandDark: 0xb68556,
  mist: 0xc6dcd4,
  cream: 0xfff3dc,
  white: 0xffffff,
  frost: 0xd6ecff,
  glow: 0xffd9a8,
  grape: 0x5a2fa8,
  gold: 0xf2b544,
  jade: 0x45c493,
  azure: 0x5b8fe0,
  tangerine: 0xf58a45,
  orchid: 0xb98ae8,
  rose: 0xf59bbb,
  coral: 0xe84e4e,
} as const

export type Swatch = keyof typeof SWATCH

export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`

export const TILE: Record<TileColor, number> = {
  0: SWATCH.sandLight,
  1: SWATCH.sandMid,
  2: SWATCH.sandDark,
}

export const KIND: Record<PieceKind, number> = {
  pawn: SWATCH.jade,
  knight: SWATCH.azure,
  bishop: SWATCH.gold,
  rook: SWATCH.rose,
  queen: SWATCH.orchid,
  king: SWATCH.tangerine,
}

export const ACCENTS = [
  SWATCH.gold,
  SWATCH.jade,
  SWATCH.azure,
  SWATCH.tangerine,
  SWATCH.orchid,
  SWATCH.rose,
]

export const ROLE = {
  hint: SWATCH.ink,
  move: SWATCH.azure,
  capture: SWATCH.jade,
  select: SWATCH.cream,
  cursor: SWATCH.tangerine,
  danger: SWATCH.coral,
  playerBody: SWATCH.cream,
  enemyBody: SWATCH.grape,
  pedestal: SWATCH.walnut,
  pedestalRim: SWATCH.walnutRim,
  groundLight: SWATCH.moss,
  skyLight: SWATCH.frost,
  sunLight: SWATCH.cream,
  rimLight: SWATCH.glow,
  hoverGlow: 0x2e2a1c,
} as const
