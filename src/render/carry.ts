import * as THREE from 'three'

const FOLLOW = 18
const STIFFNESS = 140
const DAMPING = 8
const TILT_PER_SPEED = 0.05
const MAX_TILT = 0.55

const clampTilt = (value: number): number => Math.max(-MAX_TILT, Math.min(MAX_TILT, value))

type Axis = { angle: number; speed: number }

const swing = (axis: Axis, target: number, dt: number): void => {
  axis.speed += (STIFFNESS * (target - axis.angle) - DAMPING * axis.speed) * dt
  axis.angle += axis.speed * dt
}

export class Carry {
  private readonly aimAt = new THREE.Vector3()
  private readonly pivot = new THREE.Vector3()
  private readonly before = new THREE.Vector3()
  private readonly hangVector = new THREE.Vector3()
  private readonly roll: Axis = { angle: 0, speed: 0 }
  private readonly pitch: Axis = { angle: 0, speed: 0 }
  private aimed = false

  constructor(
    readonly object: THREE.Object3D,
    readonly hang: number,
  ) {
    object.rotation.order = 'XZY'
  }

  aim(grip: THREE.Vector3): void {
    this.aimAt.copy(grip)
    if (this.aimed) return
    this.aimed = true
    this.pivot.copy(grip)
    this.place()
  }

  update(dt: number): void {
    if (!this.aimed || dt <= 0) return
    this.before.copy(this.pivot)
    this.pivot.lerp(this.aimAt, 1 - Math.exp(-FOLLOW * dt))
    const vx = (this.pivot.x - this.before.x) / dt
    const vz = (this.pivot.z - this.before.z) / dt
    swing(this.roll, clampTilt(-vx * TILT_PER_SPEED), dt)
    swing(this.pitch, clampTilt(vz * TILT_PER_SPEED), dt)
    this.place()
  }

  private place(): void {
    this.object.rotation.set(this.pitch.angle, this.object.rotation.y, this.roll.angle)
    this.hangVector.set(0, -this.hang, 0).applyEuler(this.object.rotation)
    this.object.position.copy(this.pivot).add(this.hangVector)
  }
}
