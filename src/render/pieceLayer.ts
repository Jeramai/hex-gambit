import * as THREE from 'three'
import type { Board } from '../rules/board'
import { type Hex, hexKey, onBoard, sameHex, snapToTarget } from '../rules/hex'
import type { Piece, PieceKind } from '../rules/pieces'
import { easeInOut, easeOutBack, tween } from './animate'
import { worldOf } from './boardView'
import { Carry } from './carry'
import { buildPiece, pieceScale, setPieceBoost } from './pieceModels'

type Entry = { piece: Piece; object: THREE.Group }

export type CarryEnd = 'place' | 'cancel'

const CARRY_FOOT = 0.5
const CLEARANCE = 0.15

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
  private alarmId: string | undefined
  private faded = new Set<string>()
  private resting = new Set<string>()
  private readonly box = new THREE.Box3()
  private readonly corner = new THREE.Vector3()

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

  carryTo(ray: THREE.Ray, targets: readonly Hex[]): Hex | undefined {
    const carry = this.carry
    if (!carry) return undefined
    this.gripPlane.constant = -(CARRY_FOOT + carry.hang)
    if (!ray.intersectPlane(this.gripPlane, this.grip)) return undefined
    const cell = snapToTarget(this.grip.x, this.grip.z, targets)
    const below = this.occupantAt(cell)
    const lift = below ? Math.max(0, heightOf(below.object) + CLEARANCE - CARRY_FOOT) : 0
    carry.aim(this.grip.clone().setY(this.grip.y + lift))
    return onBoard(cell) ? cell : undefined
  }

  private occupantAt(cell: Hex): Entry | undefined {
    for (const entry of this.entries.values()) {
      if (entry.piece.id !== this.carriedId && sameHex(entry.piece.at, cell)) return entry
    }
    return undefined
  }

  endCarry(end: CarryEnd): void {
    const carry = this.carry
    if (!carry) return
    this.carry = undefined
    const entry = this.carriedId ? this.entries.get(this.carriedId) : undefined
    this.carriedId = undefined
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
    await tween(160, (k) => {
      const size = pieceScale(piece.kind)
      object.scale.set(
        size + 0.25 * Math.sin(Math.PI * k),
        size - 0.3 * Math.sin(Math.PI * k),
        size + 0.25 * Math.sin(Math.PI * k),
      )
    })
  }

  boost(factor: number): void {
    setPieceBoost(factor)
    for (const entry of this.entries.values())
      entry.object.scale.setScalar(pieceScale(entry.piece.kind))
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

  uncover(cell: Hex | undefined, camera: THREE.Camera): void {
    const next = new Set<string>()
    if (cell) {
      const ground = worldOf(cell)
      const spot = ground.clone().project(camera)
      for (const [id, entry] of this.entries) {
        if (id === this.carriedId || sameHex(entry.piece.at, cell)) continue
        if (entry.object.position.z <= ground.z) continue
        if (this.covers(entry.object, spot, camera)) next.add(id)
      }
    }
    const changed = [
      ...[...this.faded].filter((id) => !next.has(id)),
      ...[...next].filter((id) => !this.faded.has(id)),
    ]
    this.faded = next
    for (const id of changed) this.look(id)
  }

  rest(ids: readonly string[]): void {
    const next = new Set(ids)
    const changed = [
      ...[...this.resting].filter((id) => !next.has(id)),
      ...ids.filter((id) => !this.resting.has(id)),
    ]
    this.resting = next
    for (const id of changed) this.look(id)
  }

  private look(id: string): void {
    if (this.faded.has(id)) this.setOpacity(id, 0.25)
    else this.setOpacity(id, this.resting.has(id) ? 0.55 : 1)
  }

  private covers(object: THREE.Object3D, spot: THREE.Vector3, camera: THREE.Camera): boolean {
    this.box.setFromObject(object)
    const { min, max } = this.box
    let left = Infinity
    let right = -Infinity
    let bottom = Infinity
    let top = -Infinity
    for (let i = 0; i < 8; i++) {
      this.corner
        .set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)
        .project(camera)
      left = Math.min(left, this.corner.x)
      right = Math.max(right, this.corner.x)
      bottom = Math.min(bottom, this.corner.y)
      top = Math.max(top, this.corner.y)
    }
    return spot.x >= left && spot.x <= right && spot.y >= bottom && spot.y <= top
  }

  private setOpacity(id: string, opacity: number): void {
    this.entries.get(id)?.object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const solid = node.userData.solid as THREE.Material | undefined
      if (opacity < 1) {
        if (!solid) {
          node.userData.solid = node.material
          node.material = (node.material as THREE.Material).clone()
        }
        const material = node.material as THREE.Material
        material.transparent = true
        material.opacity = opacity
        material.depthWrite = false
      } else if (solid) {
        ;(node.material as THREE.Material).dispose()
        node.material = solid
        delete node.userData.solid
      }
    })
  }

  alarm(id: string | undefined): void {
    if (id === this.alarmId) return
    const previous = this.alarmId && this.entries.get(this.alarmId)
    if (previous) previous.object.rotation.z = 0
    this.alarmId = id
  }

  async shake(id: string): Promise<void> {
    const object = this.entries.get(id)?.object
    if (!object) return
    await tween(360, (k) => {
      object.rotation.z = Math.sin(k * Math.PI * 6) * 0.16 * (1 - k)
    })
    object.rotation.z = 0
  }

  idle(dt: number, now: number): void {
    this.carry?.update(dt)
    const alarmed = this.alarmId !== this.carriedId && this.alarmId
    const shaking = alarmed && this.entries.get(alarmed)
    if (shaking) {
      const t = now % 1100
      shaking.object.rotation.z = t < 420 ? Math.sin(t / 22) * 0.12 * (1 - t / 420) : 0
    }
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
    this.look(piece.id)
    return object
  }
}
