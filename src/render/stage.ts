import * as THREE from 'three'
import { ROLE } from '../theme'
import { tickTweens } from './animate'

const VIEW_HEIGHT = 25

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.OrthographicCamera()
  private readonly frameHooks: ((dt: number, now: number) => void)[] = []
  private shake = 0
  private readonly cameraHome = new THREE.Vector3(0, 20, 18.6)
  private last = performance.now()

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true })
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.BasicShadowMap
    this.camera.position.copy(this.cameraHome)
    this.camera.lookAt(0, 0, 2.2)
    this.addLights()
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.renderer.setAnimationLoop((now) => this.frame(now))
  }

  onFrame(hook: (dt: number, now: number) => void): void {
    this.frameHooks.push(hook)
  }

  kick(amount: number): void {
    this.shake = Math.max(this.shake, amount)
  }

  /** Canvas pixel scale: large screens get chunkier pixels so the look stays the same. */
  pixelScale(): number {
    return Math.max(2, Math.round(Math.min(window.innerWidth, window.innerHeight * 1.4) / 560))
  }

  ndc(event: { clientX: number; clientY: number }): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect()
    return new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
  }

  toScreen(world: THREE.Vector3): { x: number; y: number } {
    const p = world.clone().project(this.camera)
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: rect.left + ((p.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - p.y) / 2) * rect.height,
    }
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight(ROLE.skyLight, ROLE.groundLight, 2.2))
    const sun = new THREE.DirectionalLight(ROLE.sunLight, 3.2)
    sun.position.set(-7, 16, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(512, 512)
    const s = sun.shadow.camera
    s.left = -12
    s.right = 12
    s.top = 12
    s.bottom = -12
    s.near = 1
    s.far = 50
    sun.shadow.bias = -0.002
    this.scene.add(sun)
    const rim = new THREE.DirectionalLight(ROLE.rimLight, 1.6)
    rim.position.set(8, 6, -12)
    this.scene.add(rim)
  }

  private resize(): void {
    const scale = this.pixelScale()
    const w = Math.ceil(window.innerWidth / scale)
    const h = Math.ceil(window.innerHeight / scale)
    this.renderer.setSize(w, h, false)
    const aspect = w / h
    const height = aspect < 1 ? VIEW_HEIGHT / aspect / 1.15 : VIEW_HEIGHT
    this.camera.left = (-height * aspect) / 2
    this.camera.right = (height * aspect) / 2
    this.camera.top = height / 2
    this.camera.bottom = -height / 2
    this.camera.near = 0.1
    this.camera.far = 100
    this.camera.updateProjectionMatrix()
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    tickTweens(now)
    for (const hook of this.frameHooks) hook(dt, now)
    this.shake *= 0.86
    const jitter = this.shake > 0.01 ? this.shake : 0
    this.camera.position.set(
      this.cameraHome.x + (Math.random() - 0.5) * jitter,
      this.cameraHome.y,
      this.cameraHome.z + (Math.random() - 0.5) * jitter,
    )
    this.renderer.render(this.scene, this.camera)
  }
}
