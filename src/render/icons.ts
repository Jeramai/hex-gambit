import * as THREE from 'three'
import { ROLE } from '../theme'
import type { PieceKind, Side } from '../rules/pieces'
import { buildPiece } from './pieceModels'

const KINDS: PieceKind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const W = 28
const H = 36

export const renderIcons = (side: Side = 'player'): Record<PieceKind, string> => {
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(ROLE.skyLight, ROLE.groundLight, 2.4))
  const sun = new THREE.DirectionalLight(ROLE.sunLight, 3)
  sun.position.set(-3, 5, 4)
  scene.add(sun)
  const camera = new THREE.OrthographicCamera(-0.84, 0.84, 1.15, -1.0, 0.1, 20)
  camera.position.set(0, 1.4, 4)
  camera.lookAt(0, 1.0, 0)
  const icons = {} as Record<PieceKind, string>
  for (const kind of KINDS) {
    const piece = buildPiece(kind, side)
    piece.rotation.y += -0.6
    piece.scale.setScalar(1)
    scene.add(piece)
    renderer.render(scene, camera)
    icons[kind] = canvas.toDataURL()
    scene.remove(piece)
  }
  renderer.dispose()
  renderer.forceContextLoss()
  return icons
}
