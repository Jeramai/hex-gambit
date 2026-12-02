import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(['../src/**/*.{ts,css}', '!../src/theme.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const COLOR = /0x[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,6}\b/g

describe('theme', () => {
  it('keeps every colour literal in src/theme.ts', () => {
    const strays = Object.entries(sources).flatMap(([path, text]) =>
      (text.match(COLOR) ?? []).map((color) => `${path}: ${color}`),
    )
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    expect(strays).toEqual([])
  })
})
