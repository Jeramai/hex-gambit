import * as THREE from 'three'
import type { Board } from '../rules/board'
import { fromPixel, type Hex, hexKey, onBoard } from '../rules/hex'
import type { Piece, PieceKind } from '../rules/pieces'
import { easeInOut, easeOutBack, tween } from './animate'
import { worldOf } from './boardView'
import { Carry } from './carry'
import { buildPiece, pieceScale } from './pieceModels'

type Entry = { piece: Piece; object: THREE.Group }

export type CarryEnd = 'place' | 'cancel'

const CARRY_FOOT = 0.5

const heightOf = (object: THREE.Object3D): number => {
  const box = new THREE.Box3().setFromObject(object)
  return box.max.y - box.min.y
}

export class PieceLayer {
  private readonly entries = new Map<string, Entry>()
  private ghost: THREE.Group | undefined
  private ghostKey: string | undefined
  private carry: Carry | undefined
  private carriedId: string | undefined
  private handoff: THREE.Vector3 | undefined
  private readonly gripPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0))
  private readonly grip = new THREE.Vector3()

  constructor(private readonly scene: THREE.Scene) {}

  objectOf(id: string): THREE.Group | undefined {
    return this.entries.get(id)?.object
  }

  hexOfObject(object: THREE.Object3D): Hex | undefined {
    let node: THREE.Object3D | null = object
    while (node) {
      const id = node.userData.pieceId as string | undefined
      if (id) return this.entries.get(id)?.piece.at
      node = node.parent
    }
    return undefined
  }

  pickables(): THREE.Object3D[] {
    return [...this.entries.values()].map((e) => e.object)
  }

  carryPiece(id: string): void {
    const entry = this.entries.get(id)
    if (!entry) return
    this.carriedId = id
    this.carry = new Carry(entry.object, heightOf(entry.object))
  }

  carryNew(kind: PieceKind): void {
    const object = buildPiece(kind, 'player')
    object.visible = false
    this.scene.add(object)
    this.carriedId = undefined
    this.carry = new Carry(object, heightOf(object))
  }

  showCarry(visible: boolean): void {
    if (this.carry) this.carry.object.visible = visible
  }

  carryTo(ray: THREE.Ray): Hex | undefined {
    const carry = this.carry
    if (!carry) return undefined
    this.gripPlane.constant = -(CARRY_FOOT + carry.hang)
    if (!ray.intersectPlane(this.gripPlane, this.grip)) return undefined
    carry.aim(this.grip)
    const cell = fromPixel(this.grip.x, this.grip.z)
    return onBoard(cell) ? cell : undefined
  }

  endCarry(end: CarryEnd): void {
    const carry = this.carry
    if (!carry) return
    this.carry = undefined
    const entry = this.carriedId ? this.entries.get(this.carriedId) : undefined
    if (entry && end === 'cancel') void this.flyHome(entry)
    if (entry) return
    if (end === 'cancel') {
      void this.vanish(carry.object)
      return
    }
    this.handoff = carry.object.position.clone()
    this.scene.remove(carry.object)
  }

  async drop(piece: Piece, delay = 0): Promise<void> {
    const object = this.add(piece)
    const home = worldOf(piece.at)
    const start = this.handoff ?? new THREE.Vector3(home.x, 6, home.z)
    const fast = this.handoff !== undefined
    this.handoff = undefined
    object.position.copy(start)
    object.visible = false
    await tween(delay, () => {})
    object.visible = true
    await tween(fast ? 140 : 260, (k) => {
      object.position.lerpVectors(start, home, k)
      object.position.y = start.y * (1 - k * k)
    })
    const size = pieceScale(piece.kind)
    await tween(160, (k) => {
      object.scale.set(
        size + 0.25 * Math.sin(Math.PI * k),
        size - 0.3 * Math.sin(Math.PI * k),
        size + 0.25 * Math.sin(Math.PI * k),
      )
    })
  }

  async hop(id: string, to: Hex, height: number): Promise<void> {
    const entry = this.entries.get(id)
    if (!entry) return
    const object = entry.object
    const from = object.position.clone()
    const tilt = { x: object.rotation.x, z: object.rotation.z }
    const target = worldOf(to)
    const distance = from.distanceTo(target)
    await tween(180 + distance * 30, (k) => {
      const e = easeInOut(k)
      object.position.lerpVectors(from, target, e)
      object.position.y = from.y * (1 - e) + Math.sin(Math.PI * k) * height
      object.rotation.x = tilt.x * (1 - e)
      object.rotation.z = tilt.z * (1 - e)
    })
    entry.piece = { ...entry.piece, at: to }
  }

  async pop(id: string): Promise<void> {
    const entry = this.entries.get(id)
    if (!entry) return
    this.entries.delete(id)
    const object = entry.object
    await tween(220, (k) => {
      object.scale.setScalar(pieceScale(entry.piece.kind) * (1 + 0.5 * k) * (1 - k))
      object.rotation.y += 0.4
    })
    this.scene.remove(object)
  }

  async promote(piece: Piece): Promise<void> {
    const old = this.entries.get(piece.id)
    if (old) this.scene.remove(old.object)
    const object = this.add(piece)
    await tween(300, (k) => object.scale.setScalar(pieceScale(piece.kind) * easeOutBack(k)))
  }

  showGhost(kind: PieceKind | undefined, at: Hex | undefined): void {
    const key = kind && at ? `${kind}@${hexKey(at)}` : undefined
    if (key === this.ghostKey) return
    this.ghostKey = key
    if (this.ghost) this.scene.remove(this.ghost)
    this.ghost = undefined
    if (!kind || !at) return
    const ghost = buildPiece(kind, 'player')
    ghost.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        const material = (node.material as THREE.Material).clone()
        material.transparent = true
        material.opacity = 0.5
        node.material = material
        node.castShadow = false
      }
    })
    ghost.position.copy(worldOf(at))
    this.ghost = ghost
    this.scene.add(ghost)
  }

  sync(board: Board): void {
    const ids = new Set(board.map((p) => p.id))
    for (const [id, entry] of this.entries) {
      if (!ids.has(id)) {
        this.scene.remove(entry.object)
        this.entries.delete(id)
      }
    }
    for (const piece of board) {
      const entry = this.entries.get(piece.id)
      if (!entry || entry.piece.kind !== piece.kind) {
        if (entry) this.scene.remove(entry.object)
        this.add(piece)
        continue
      }
      entry.piece = piece
      entry.object.position.copy(worldOf(piece.at))
      entry.object.scale.setScalar(pieceScale(piece.kind))
      entry.object.rotation.x = 0
      entry.object.rotation.z = 0
    }
  }

  idle(dt: number, now: number): void {
    this.carry?.update(dt)
    for (const entry of this.entries.values()) {
      if (entry.piece.side === 'enemy') {
        const phase = entry.piece.at.q * 0.7 + entry.piece.at.r * 0.3
        entry.object.rotation.z = Math.sin(now / 500 + phase) * 0.03
      }
    }
  }

  private async flyHome(entry: Entry): Promise<void> {
    const object = entry.object
    const from = object.position.clone()
    const tilt = { x: object.rotation.x, z: object.rotation.z }
    const home = worldOf(entry.piece.at)
    await tween(220, (k) => {
      const e = easeInOut(k)
      object.position.lerpVectors(from, home, e)
      object.rotation.x = tilt.x * (1 - e)
      object.rotation.z = tilt.z * (1 - e)
    })
  }

  private async vanish(object: THREE.Object3D): Promise<void> {
    const size = object.scale.x
    await tween(object.visible ? 140 : 0, (k) => object.scale.setScalar(size * (1 - k)))
    this.scene.remove(object)
  }

  private add(piece: Piece): THREE.Group {
    const object = buildPiece(piece.kind, piece.side)
    object.userData.pieceId = piece.id
    object.position.copy(worldOf(piece.at))
    this.entries.set(piece.id, { piece, object })
    this.scene.add(object)
    return object
  }
}
