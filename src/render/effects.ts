import * as THREE from 'three'
import { ACCENTS, SWATCH } from '../theme'

const EMBERS = [SWATCH.gold, SWATCH.tangerine, SWATCH.coral, SWATCH.glow]
const EMBER_TOP = 10

type Bit = {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  spin: THREE.Vector3
  life: number
  max: number
}

export class Effects {
  private readonly bits: Bit[] = []
  private readonly geometry = new THREE.BoxGeometry(0.16, 0.16, 0.16)
  private readonly materials = ACCENTS.map((c) => new THREE.MeshBasicMaterial({ color: c }))
  private readonly motes: THREE.Mesh[] = []
  private readonly emberMaterials = EMBERS.map((c) => new THREE.MeshBasicMaterial({ color: c }))

  constructor(private readonly scene: THREE.Scene) {
    for (let i = 0; i < 48; i++) {
      const material = this.emberMaterials[i % this.emberMaterials.length]
      const mote = new THREE.Mesh(this.geometry, material)
      mote.userData.phase = Math.random() * Math.PI * 2
      this.resetMote(mote, Math.random() * 12)
      this.motes.push(mote)
      scene.add(mote)
    }
  }

  burst(at: THREE.Vector3, count = 28, power = 1): void {
    for (let i = 0; i < count; i++) {
      const material = this.materials[Math.floor(Math.random() * this.materials.length)]
      const mesh = new THREE.Mesh(this.geometry, material)
      mesh.position.copy(at).add(new THREE.Vector3(0, 0.6, 0))
      const angle = Math.random() * Math.PI * 2
      const speed = (2 + Math.random() * 4) * power
      this.bits.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          4 + Math.random() * 5 * power,
          Math.sin(angle) * speed,
        ),
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0),
        life: 0,
        max: 0.7 + Math.random() * 0.5,
      })
      this.scene.add(mesh)
    }
  }

  update(dt: number, now: number): void {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const bit = this.bits[i]
      if (!bit) continue
      bit.life += dt
      bit.velocity.y -= 18 * dt
      bit.mesh.position.addScaledVector(bit.velocity, dt)
      bit.mesh.rotation.x += bit.spin.x * dt
      bit.mesh.rotation.y += bit.spin.y * dt
      bit.mesh.scale.setScalar(Math.max(0, 1 - bit.life / bit.max))
      if (bit.life >= bit.max) {
        this.scene.remove(bit.mesh)
        this.bits.splice(i, 1)
      }
    }
    for (const mote of this.motes) {
      const phase = mote.userData.phase as number
      mote.position.y += dt * (mote.userData.speed as number)
      mote.position.x += Math.sin(now / 900 + phase) * dt * 0.6
      mote.rotation.y += dt * 2
      mote.rotation.x += dt
      const life = (mote.position.y + 3) / (EMBER_TOP + 3)
      const flicker = 0.75 + 0.25 * Math.sin(now / 90 + phase * 7)
      mote.scale.setScalar(Math.max(0.05, (1 - life) * 0.9 * flicker))
      if (mote.position.y > EMBER_TOP) this.resetMote(mote, 0)
    }
  }

  private resetMote(mote: THREE.Mesh, height: number): void {
    const angle = Math.random() * Math.PI * 2
    const radius = 9 + Math.random() * 7
    mote.position.set(Math.cos(angle) * radius, -3 + height, Math.sin(angle) * radius * 0.8)
    mote.userData.speed = 0.7 + Math.random() * 1.4
  }
}
