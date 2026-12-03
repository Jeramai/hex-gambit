import * as THREE from 'three'
import { ALL_CELLS, type Hex, hexKey, RADIUS, tileColor, toPixel } from '../rules/hex'
import { ROLE, TILE } from '../theme'
import { easeInOut, tween } from './animate'

export type MarkKind =
  | 'move'
  | 'capture'
  | 'select'
  | 'deploy'
  | 'threat'
  | 'danger'
  | 'ready'
  | 'strong'

const TILE_HEIGHT = 0.5
const LIFT_STEP = 0.035
const PIECE_TOP = 2.4
const BEAM_Y = 2 * LIFT_STEP + 0.08

const tint = (color: number, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
const hint = (opacity: number): THREE.MeshBasicMaterial => tint(ROLE.hint, opacity)

export const worldOf = (h: Hex): THREE.Vector3 => {
  const p = toPixel(h)
  return new THREE.Vector3(p.x, 0, p.y)
}

const emissiveOf = (tile: THREE.Mesh): THREE.Color =>
  (tile.material as THREE.MeshStandardMaterial).emissive

export class BoardView {
  readonly group = new THREE.Group()
  readonly tiles: THREE.Mesh[] = []
  private readonly tileByKey = new Map<string, THREE.Mesh>()
  private readonly markGroup = new THREE.Group()
  private readonly previewGroup = new THREE.Group()
  private readonly markGeometry = {
    ring: new THREE.RingGeometry(0.72, 0.86, 6, 1),
    dot: new THREE.CircleGeometry(0.26, 6),
    disc: new THREE.CircleGeometry(0.86, 6),
  }
  private readonly markMaterials: Record<MarkKind, THREE.MeshBasicMaterial> = {
    move: tint(ROLE.move, 0.85),
    select: new THREE.MeshBasicMaterial({ color: ROLE.select, transparent: true, opacity: 0.45 }),
    deploy: hint(0.12),
    threat: new THREE.MeshBasicMaterial({ color: ROLE.danger, transparent: true, opacity: 0.85 }),
    danger: new THREE.MeshBasicMaterial({ color: ROLE.danger, transparent: true, opacity: 0.55 }),
    ready: hint(0.3),
    capture: tint(ROLE.capture, 0.45),
    strong: tint(ROLE.capture, 0.85),
  }
  private hovered: THREE.Mesh | undefined
  private readonly threatGroup = new THREE.Group()
  private readonly checkGroup = new THREE.Group()
  private readonly checkMaterial = new THREE.MeshBasicMaterial({
    color: ROLE.danger,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  })
  private readonly threatMaterial = new THREE.MeshBasicMaterial({
    color: ROLE.danger,
    transparent: true,
    opacity: 0.9,
  })
  private readonly beam = new THREE.BoxGeometry(0.16, 0.04, 1)
  private readonly cursor = new THREE.Group()
  private readonly cursorArrow: THREE.Mesh
  private readonly cursorMaterial = new THREE.MeshBasicMaterial({ color: ROLE.cursor })

  constructor(scene: THREE.Scene) {
    const tileGeometry = new THREE.CylinderGeometry(
      0.93,
      0.98,
      TILE_HEIGHT,
      6,
      1,
      false,
      Math.PI / 6,
    )
    for (const cell of ALL_CELLS) {
      const material = new THREE.MeshStandardMaterial({
        color: TILE[tileColor(cell)],
        roughness: 0.8,
        flatShading: true,
      })
      const tile = new THREE.Mesh(tileGeometry, material)
      const lift = ((cell.q * 7 + cell.r * 13) % 3) * LIFT_STEP
      tile.position.copy(worldOf(cell)).setY(-TILE_HEIGHT / 2 + lift)
      tile.receiveShadow = true
      tile.userData.hex = cell
      tile.userData.baseY = tile.position.y
      this.tiles.push(tile)
      this.tileByKey.set(hexKey(cell), tile)
      this.group.add(tile)
    }

    const outer = RADIUS * Math.sqrt(3) + 1.25
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(outer, outer - 0.6, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: ROLE.pedestal, roughness: 0.9, flatShading: true }),
    )
    pedestal.position.y = -TILE_HEIGHT - 0.7
    pedestal.receiveShadow = true
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(outer + 0.15, outer + 0.15, 0.25, 6),
      new THREE.MeshStandardMaterial({
        color: ROLE.pedestalRim,
        roughness: 0.7,
        flatShading: true,
      }),
    )
    rim.position.y = -TILE_HEIGHT - 0.05
    rim.receiveShadow = true
    const outline = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.86, 6, 1), hint(0.45))
    outline.rotation.x = -Math.PI / 2
    this.cursorArrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 4), this.cursorMaterial)
    this.cursorArrow.rotation.x = Math.PI
    this.cursor.add(outline, this.cursorArrow)
    this.cursor.visible = false
    this.group.add(
      pedestal,
      rim,
      this.markGroup,
      this.previewGroup,
      this.threatGroup,
      this.checkGroup,
      this.cursor,
    )
    scene.add(this.group)
  }

  /** Points that must stay on screen: the pedestal and the top of a piece on every cell. */
  bounds(): THREE.Vector3[] {
    const outer = RADIUS * Math.sqrt(3) + 1.4
    const corners = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3).flatMap((a) => [
      new THREE.Vector3(Math.sin(a) * outer, 0, Math.cos(a) * outer),
      new THREE.Vector3(Math.sin(a) * outer, -TILE_HEIGHT - 1.4, Math.cos(a) * outer),
    ])
    return [...corners, ...ALL_CELLS.map((cell) => worldOf(cell).setY(PIECE_TOP))]
  }

  tileAt(h: Hex): THREE.Mesh | undefined {
    return this.tileByKey.get(hexKey(h))
  }

  hover(h: Hex | undefined): void {
    const next = h ? this.tileAt(h) : undefined
    if (next === this.hovered) return
    if (this.hovered) emissiveOf(this.hovered).setScalar(0)
    this.hovered = next
    if (next) emissiveOf(next).setHex(ROLE.hoverGlow)
  }

  setMarks(marks: readonly { at: Hex; kind: MarkKind }[]): void {
    this.fillMarks(this.markGroup, marks)
  }

  setPreview(marks: readonly { at: Hex; kind: MarkKind }[]): void {
    this.fillMarks(this.previewGroup, marks)
  }

  private fillMarks(group: THREE.Group, marks: readonly { at: Hex; kind: MarkKind }[]): void {
    group.clear()
    for (const mark of marks) {
      const tile = this.tileAt(mark.at)
      if (!tile) continue
      const geometry = this.geometryFor(mark.kind)
      const mesh = new THREE.Mesh(geometry, this.markMaterials[mark.kind])
      mesh.rotation.x = -Math.PI / 2
      const onTop = (tile.userData.baseY as number) + TILE_HEIGHT / 2 + 0.02
      mesh.position.copy(tile.position).setY(onTop)
      mesh.userData.kind = mark.kind
      group.add(mesh)
    }
  }

  setCursor(at: Hex | undefined, arrowHeight: number): void {
    const tile = at && this.tileAt(at)
    this.cursor.visible = Boolean(tile)
    if (!tile) return
    this.cursor.position
      .copy(tile.position)
      .setY((tile.userData.baseY as number) + TILE_HEIGHT / 2 + 0.05)
    this.cursorArrow.userData.height = arrowHeight
  }

  showThreats(attackers: readonly Hex[], target: Hex | undefined): void {
    this.drawThreats(this.threatGroup, attackers, target)
  }

  showCheck(attackers: readonly Hex[], king: Hex | undefined): void {
    this.drawThreats(this.checkGroup, attackers, king)
    const tile = king && this.tileAt(king)
    if (!tile) return
    const disc = new THREE.Mesh(this.markGeometry.disc, this.checkMaterial)
    disc.rotation.x = -Math.PI / 2
    disc.position.copy(tile.position).setY((tile.userData.baseY as number) + TILE_HEIGHT / 2 + 0.03)
    this.checkGroup.add(disc)
  }

  private drawThreats(
    group: THREE.Group,
    attackers: readonly Hex[],
    target: Hex | undefined,
  ): void {
    group.clear()
    const end = target && this.tileAt(target)
    if (!end) return
    const lift = (tile: THREE.Mesh) => (tile.userData.baseY as number) + TILE_HEIGHT / 2 + 0.06
    for (const at of attackers) {
      const tile = this.tileAt(at)
      if (!tile) continue
      const ring = new THREE.Mesh(this.markGeometry.ring, this.threatMaterial)
      ring.rotation.x = -Math.PI / 2
      ring.position.copy(tile.position).setY(lift(tile))
      const from = tile.position.clone().setY(BEAM_Y)
      const to = end.position.clone().setY(BEAM_Y)
      const beam = new THREE.Mesh(this.beam, this.threatMaterial)
      beam.scale.z = from.distanceTo(to)
      beam.position.lerpVectors(from, to, 0.5)
      beam.lookAt(to)
      group.add(ring, beam)
    }
  }

  spin(dt: number): void {
    this.group.rotation.y = (this.group.rotation.y + dt * 0.18) % (Math.PI * 2)
  }

  async settle(): Promise<void> {
    const from = this.group.rotation.y
    const target = from > Math.PI ? Math.PI * 2 : 0
    if (from === target) return
    await tween(Math.abs(target - from) * 260, (k) => {
      this.group.rotation.y = from + (target - from) * easeInOut(k)
    })
    this.group.rotation.y = 0
  }

  pulse(now: number): void {
    const k = 0.5 + 0.5 * Math.sin(now / 180)
    this.markMaterials.threat.opacity = 0.45 + 0.5 * k
    this.markMaterials.capture.opacity = 0.5 + 0.22 * k
    this.markMaterials.deploy.opacity = 0.08 + 0.1 * k
    this.markMaterials.ready.opacity = 0.16 + 0.18 * k
    this.threatMaterial.opacity = 0.6 + 0.4 * k
    this.checkMaterial.opacity = 0.35 + 0.5 * k
    const height = (this.cursorArrow.userData.height as number | undefined) ?? 2.4
    this.cursorArrow.position.y = height + 0.25 * Math.abs(Math.sin(now / 160))
    this.cursorArrow.rotation.y = now / 400
  }

  private geometryFor(kind: MarkKind): THREE.BufferGeometry {
    if (kind === 'move' || kind === 'danger' || kind === 'strong') return this.markGeometry.dot
    if (kind === 'threat' || kind === 'ready') return this.markGeometry.ring
    return this.markGeometry.disc
  }
}
