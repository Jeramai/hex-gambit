import * as THREE from 'three'
import { ROLE } from '../theme'
import { tickTweens } from './animate'
import {
  boxOf,
  clampView,
  easeView,
  type Frame,
  focusView,
  frustumOf,
  fullView,
  panView,
  revealView,
  type View,
  zoomAround,
} from './viewport'

const VIEW_HEIGHT = 25

const LOOK_AT = new THREE.Vector3(0, 0, 2.2)
const WIDE_HOME = new THREE.Vector3(0, 20, 18.6)
// Phones have spare height but not width, so a steeper view makes cells taller.
const TALL_HOME = new THREE.Vector3(0, 24, 14.2)
const MAX_ZOOM = 2.4
const PAN_SLACK = 4.2
const SLACK_ZOOM = 1.35
const EASE_RATE = 9
const FOCUS_PAD = 1.1
const EDGE_PX = 44
const EDGE_SPEED = 420

const edgePush = (p: number, low: number, high: number) => {
  if (p < low + EDGE_PX) return Math.min(1, (low + EDGE_PX - p) / EDGE_PX)
  if (p > high - EDGE_PX) return -Math.min(1, (p - high + EDGE_PX) / EDGE_PX)
  return 0
}

const closeTo = (a: View, b: View) =>
  Math.abs(a.zoom - b.zoom) < 0.002 && Math.abs(a.cx - b.cx) < 0.01 && Math.abs(a.cy - b.cy) < 0.01

export type Insets = { readonly top: number; readonly bottom: number; readonly side: number }

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.OrthographicCamera()
  private readonly frameHooks: ((dt: number, now: number) => void)[] = []
  private shake = 0
  private cameraHome = WIDE_HOME
  private last = performance.now()
  private fitPoints: readonly THREE.Vector3[] = []
  private insets: Insets | undefined
  private readonly viewMatrix = new THREE.Matrix4()
  private framing: Frame | undefined
  private view: View | undefined
  private goal: View | undefined
  private manual = false

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true })
    this.renderer.setPixelRatio(1)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.BasicShadowMap
    this.aim(WIDE_HOME)
    this.addLights()
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.renderer.setAnimationLoop((now) => this.frame(now))
  }

  onFrame(hook: (dt: number, now: number) => void): void {
    this.frameHooks.push(hook)
  }

  /** Frames the points inside the screen minus the insets; no insets keeps the fixed view. */
  fit(points: readonly THREE.Vector3[], insets: Insets | undefined): void {
    this.fitPoints = points
    this.insets = insets
    this.resize()
  }

  /** True when the board is framed for a phone and can zoom and pan. */
  get zoomable(): boolean {
    return this.framing !== undefined
  }

  get zoom(): number {
    return this.goal?.zoom ?? 1
  }

  /** True after the player pans or pinches, until a focus or release. */
  get held(): boolean {
    return this.manual
  }

  release(): void {
    this.manual = false
  }

  focus(points: readonly THREE.Vector3[], floor: number, cap: number): void {
    if (!this.framing || points.length === 0) return
    this.manual = false
    this.goal = focusView(boxOf(this.toView(points), FOCUS_PAD), this.framing, floor, cap)
  }

  focusAll(): void {
    this.manual = false
    if (this.framing) this.goal = fullView(this.framing)
  }

  reveal(points: readonly THREE.Vector3[]): void {
    if (!this.framing || !this.goal || points.length === 0) return
    this.goal = revealView(this.goal, boxOf(this.toView(points), FOCUS_PAD), this.framing)
  }

  zoomAt(factor: number, x: number, y: number): void {
    if (!this.framing || !this.view) return
    this.manual = true
    this.view = this.goal = zoomAround(this.view, factor, { x, y }, this.framing)
    this.applyView(this.view)
  }

  panBy(dx: number, dy: number): void {
    if (!this.framing || !this.view) return
    this.manual = true
    this.view = this.goal = panView(this.view, dx, dy, this.framing)
    this.applyView(this.view)
  }

  /** True when the point is inside the free area, clear of the edge zones. */
  inRoom(x: number, y: number): boolean {
    if (!this.framing) return false
    const { room } = this.framing
    return edgePush(x, room.x, room.x + room.w) === 0 && edgePush(y, room.y, room.y + room.h) === 0
  }

  /** Pans toward a finger that holds near the edge of the free area. */
  nudge(x: number, y: number, dt: number): void {
    if (!this.framing || !this.view || !this.goal) return
    const { room } = this.framing
    const dx = edgePush(x, room.x, room.x + room.w) * EDGE_SPEED * dt
    const dy = edgePush(y, room.y, room.y + room.h) * EDGE_SPEED * dt
    if (dx === 0 && dy === 0) return
    this.view = panView(this.view, dx, dy, this.framing)
    this.goal = panView(this.goal, dx, dy, this.framing)
    this.applyView(this.view)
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
    if (!this.frameInsets()) {
      this.framing = undefined
      this.view = this.goal = undefined
      this.aim(WIDE_HOME)
      const aspect = w / h
      const height = aspect < 1 ? VIEW_HEIGHT / aspect / 1.15 : VIEW_HEIGHT
      this.camera.left = (-height * aspect) / 2
      this.camera.right = (height * aspect) / 2
      this.camera.top = height / 2
      this.camera.bottom = -height / 2
    }
    this.camera.near = 0.1
    this.camera.far = 100
    this.camera.updateProjectionMatrix()
  }

  private frameInsets(): boolean {
    const insets = this.insets
    if (!insets || this.fitPoints.length === 0) return false
    const width = window.innerWidth
    const height = window.innerHeight
    const room = { w: width - 2 * insets.side, h: height - insets.top - insets.bottom }
    if (room.w <= 0 || room.h <= 0) return false
    this.aim(TALL_HOME)
    const board = boxOf(this.toView(this.fitPoints))
    const area = { x: insets.side, y: insets.top, ...room }
    const base = Math.min(area.w / (board.right - board.left), area.h / (board.top - board.bottom))
    const framing: Frame = {
      board,
      room: area,
      base,
      maxZoom: MAX_ZOOM,
      slack: PAN_SLACK,
      slackZoom: SLACK_ZOOM,
    }
    this.framing = framing
    this.view = this.view ? clampView(this.view, framing) : fullView(framing)
    this.goal = this.goal ? clampView(this.goal, framing) : this.view
    this.applyView(this.view)
    return true
  }

  private applyView(view: View): void {
    if (!this.framing) return
    const f = frustumOf(view, this.framing, { w: window.innerWidth, h: window.innerHeight })
    this.camera.left = f.left
    this.camera.right = f.right
    this.camera.top = f.top
    this.camera.bottom = f.bottom
    this.camera.updateProjectionMatrix()
  }

  private toView(points: readonly THREE.Vector3[]): { x: number; y: number }[] {
    return points.map((p) => {
      const v = p.clone().applyMatrix4(this.viewMatrix)
      return { x: v.x, y: v.y }
    })
  }

  private aim(home: THREE.Vector3): void {
    this.cameraHome = home
    this.camera.position.copy(home)
    this.camera.lookAt(LOOK_AT)
    this.camera.updateMatrixWorld()
    this.viewMatrix.copy(this.camera.matrixWorldInverse)
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    tickTweens(now)
    for (const hook of this.frameHooks) hook(dt, now)
    if (this.view && this.goal && this.view !== this.goal) {
      const next = easeView(this.view, this.goal, 1 - Math.exp(-dt * EASE_RATE))
      this.view = closeTo(next, this.goal) ? this.goal : next
      this.applyView(this.view)
    }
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
