import { deflateSync } from 'node:zlib'
import { SWATCH } from '../src/theme'

const GRID = 32
const OUT = new URL('../public/icons/', import.meta.url)

const PAWN = [
  '...xxx...',
  '..xxxxx..',
  '..xxxxx..',
  '...xxx...',
  '..xxxxx..',
  '...xxx...',
  '...xxx...',
  '..xxxxx..',
  '.xxxxxxx.',
  'xxxxxxxxx',
]

type Rgb = readonly [number, number, number]

const rgb = (color: number): Rgb => [(color >> 16) & 255, (color >> 8) & 255, color & 255]

const insideHex = (x: number, y: number, radius: number): boolean => {
  const ax = Math.abs(x)
  return ax <= (radius * Math.sqrt(3)) / 2 && Math.abs(y) <= radius - ax / Math.sqrt(3)
}

const pawnAt = (gx: number, gy: number): boolean => {
  const width = PAWN[0]?.length ?? 0
  const left = Math.floor((GRID - width) / 2)
  const top = Math.floor((GRID - PAWN.length) / 2)
  return PAWN[gy - top]?.[gx - left] === 'x'
}

const edgeOfPawn = (gx: number, gy: number): boolean =>
  pawnAt(gx, gy - 1) || pawnAt(gx, gy + 1) || pawnAt(gx - 1, gy) || pawnAt(gx + 1, gy)

const cellColor = (gx: number, gy: number, radius: number): Rgb => {
  const x = gx + 0.5 - GRID / 2
  const y = gy + 0.5 - GRID / 2
  if (!insideHex(x, y, radius)) return rgb(SWATCH.spruce)
  if (!insideHex(x, y, radius - 1.6)) return rgb(SWATCH.ink)
  if (pawnAt(gx, gy)) return rgb(SWATCH.cream)
  if (edgeOfPawn(gx, gy)) return rgb(SWATCH.ink)
  return rgb(y > radius * 0.35 ? SWATCH.tangerine : SWATCH.gold)
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff
  for (const b of bytes) c = (crcTable[(c ^ b) & 255] ?? 0) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  out.set(new TextEncoder().encode(type), 4)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

const png = (size: number, radius: number): Uint8Array => {
  const raw = new Uint8Array(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = cellColor(
        Math.floor((x * GRID) / size),
        Math.floor((y * GRID) / size),
        radius,
      )
      raw.set([r, g, b], y * (size * 3 + 1) + 1 + x * 3)
    }
  }
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, size)
  view.setUint32(4, size)
  header.set([8, 2, 0, 0, 0], 8)
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const ICONS: readonly { name: string; size: number; radius: number }[] = [
  { name: 'icon-192.png', size: 192, radius: 15 },
  { name: 'icon-512.png', size: 512, radius: 15 },
  { name: 'icon-maskable-512.png', size: 512, radius: 11.5 },
  { name: 'apple-touch-icon.png', size: 180, radius: 13.5 },
  { name: 'favicon-32.png', size: 32, radius: 15.5 },
]

for (const icon of ICONS) {
  await Bun.write(new URL(icon.name, OUT), png(icon.size, icon.radius))
  console.log(`wrote public/icons/${icon.name}`)
}
