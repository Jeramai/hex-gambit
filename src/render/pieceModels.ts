import * as THREE from 'three'
import type { PieceKind, Side } from '../rules/pieces'
import { KIND, ROLE } from '../theme'

const SEGMENTS = 8
const PIECE_SCALE = 1.45

type Vec3 = [number, number, number]

const bodyMaterials: Record<Side, THREE.MeshStandardMaterial> = {
  player: new THREE.MeshStandardMaterial({
    color: ROLE.playerBody,
    roughness: 0.6,
    flatShading: true,
  }),
  enemy: new THREE.MeshStandardMaterial({
    color: ROLE.enemyBody,
    roughness: 0.55,
    flatShading: true,
  }),
}

const trimCache = new Map<string, THREE.MeshStandardMaterial>()
const trimMaterial = (kind: PieceKind, side: Side): THREE.MeshStandardMaterial => {
  const key = `${kind}-${side}`
  const cached = trimCache.get(key)
  if (cached) return cached
  const color = KIND[kind]
  const material = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: side === 'enemy' ? 0.45 : 0.15,
    roughness: 0.5,
    flatShading: true,
  })
  trimCache.set(key, material)
  return material
}

const HEX_SIDES = 6
const HEX_START = Math.PI / 6

const lathe = (profile: [number, number][], segments = SEGMENTS, start = 0) =>
  new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    segments,
    start,
  )

const footGeometry = lathe(
  [
    [0, 0],
    [0.48, 0],
    [0.5, 0.1],
    [0.4, 0.16],
    [0.36, 0.2],
    [0, 0.2],
  ],
  HEX_SIDES,
  HEX_START,
)
const bandGeometry = new THREE.CylinderGeometry(0.505, 0.505, 0.07, HEX_SIDES, 1, false, HEX_START)

const BASE: [number, number][] = [
  [0, 0.2],
  [0.3, 0.2],
]

const geometries: Record<PieceKind, THREE.BufferGeometry> = {
  pawn: lathe([...BASE, [0.22, 0.36], [0.16, 0.46], [0, 0.46]]),
  rook: lathe([...BASE, [0.36, 0.3], [0.34, 0.8], [0.46, 0.86], [0.46, 1.0], [0, 1.0]]),
  knight: lathe([...BASE, [0.32, 0.34], [0.28, 0.46], [0, 0.46]]),
  bishop: lathe([...BASE, [0.22, 0.52], [0.16, 0.84], [0, 0.84]]),
  queen: lathe([...BASE, [0.26, 0.56], [0.18, 1.0], [0.34, 1.1], [0, 1.1]]),
  king: lathe([...BASE, [0.3, 0.56], [0.22, 1.12], [0.38, 1.22], [0, 1.22]]),
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const gem = (r: number) => new THREE.IcosahedronGeometry(r, 0)
const ring = (count: number, radius: number, y: number): Vec3[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count
    return [Math.cos(a) * radius, y, Math.sin(a) * radius]
  })

type Part = { geometry: THREE.BufferGeometry; trim?: boolean; at: Vec3; tilt?: number }

const PARTS: Record<PieceKind, Part[]> = {
  pawn: [
    { geometry: gem(0.26), at: [0, 0.68, 0] },
    { geometry: box(0.34, 0.08, 0.34), trim: true, at: [0, 0.44, 0] },
  ],
  rook: [
    ...ring(6, 0.34, 1.1).map((at) => ({ geometry: box(0.2, 0.22, 0.2), trim: true, at })),
    { geometry: box(0.5, 0.1, 0.5), trim: true, at: [0, 0.56, 0] },
  ],
  knight: [
    { geometry: box(0.36, 0.56, 0.4), at: [0, 0.72, 0.04], tilt: -0.3 },
    { geometry: box(0.3, 0.28, 0.6), at: [0, 1.0, -0.26], tilt: 0.25 },
    { geometry: box(0.1, 0.24, 0.1), trim: true, at: [0.11, 1.2, 0.04] },
    { geometry: box(0.1, 0.24, 0.1), trim: true, at: [-0.11, 1.2, 0.04] },
    { geometry: box(0.1, 0.6, 0.12), trim: true, at: [0, 0.86, 0.26], tilt: -0.3 },
    { geometry: box(0.08, 0.08, 0.08), trim: true, at: [0.16, 1.04, -0.36] },
    { geometry: box(0.08, 0.08, 0.08), trim: true, at: [-0.16, 1.04, -0.36] },
  ],
  bishop: [
    { geometry: new THREE.ConeGeometry(0.3, 0.7, SEGMENTS), at: [0, 1.18, 0] },
    { geometry: box(0.08, 0.5, 0.64), trim: true, at: [0, 1.14, 0], tilt: 0.35 },
    { geometry: gem(0.12), trim: true, at: [0, 1.58, 0] },
    { geometry: box(0.44, 0.08, 0.44), trim: true, at: [0, 0.84, 0] },
  ],
  queen: [
    ...ring(6, 0.3, 1.24).map((at) => ({
      geometry: new THREE.ConeGeometry(0.08, 0.32, 4),
      trim: true,
      at,
    })),
    { geometry: gem(0.16), trim: true, at: [0, 1.32, 0] },
    { geometry: box(0.46, 0.08, 0.46), trim: true, at: [0, 0.6, 0] },
  ],
  king: [
    { geometry: box(0.14, 0.62, 0.14), trim: true, at: [0, 1.52, 0] },
    { geometry: box(0.46, 0.14, 0.14), trim: true, at: [0, 1.6, 0] },
    { geometry: box(0.5, 0.08, 0.5), trim: true, at: [0, 0.6, 0] },
  ],
}

const SIZE: Record<PieceKind, number> = {
  pawn: 0.88,
  knight: 1,
  bishop: 1,
  rook: 1,
  queen: 1.04,
  king: 1.08,
}

const FACING: Record<PieceKind, number> = {
  pawn: 0,
  knight: Math.PI / 2,
  bishop: 0.5,
  rook: Math.PI / 6,
  queen: 0,
  king: 0,
}

let boost = 1

/** Phones draw pieces larger inside their cells. */
export const setPieceBoost = (factor: number): void => {
  boost = factor
}

export const pieceScale = (kind: PieceKind): number => PIECE_SCALE * SIZE[kind] * boost

export const buildPiece = (kind: PieceKind, side: Side): THREE.Group => {
  const group = new THREE.Group()
  const body = bodyMaterials[side]
  const trim = trimMaterial(kind, side)
  const base = new THREE.Mesh(geometries[kind], body)
  base.castShadow = true
  group.add(base)
  const foot = new THREE.Group()
  const footMesh = new THREE.Mesh(footGeometry, body)
  footMesh.castShadow = true
  const band = new THREE.Mesh(bandGeometry, trim)
  band.position.y = 0.06
  foot.add(footMesh, band)
  group.add(foot)
  for (const part of PARTS[kind]) {
    const mesh = new THREE.Mesh(part.geometry, part.trim ? trim : body)
    mesh.position.set(...part.at)
    if (part.tilt) mesh.rotation.x = part.tilt
    mesh.castShadow = true
    group.add(mesh)
  }
  group.rotation.y = FACING[kind] + (side === 'enemy' ? Math.PI : 0)
  foot.rotation.y = -group.rotation.y
  group.scale.setScalar(pieceScale(kind))
  return group
}
