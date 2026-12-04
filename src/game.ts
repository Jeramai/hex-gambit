import * as THREE from 'three'
import { sfx } from './audio/sfx'
import { holdTweens, wait } from './render/animate'
import { BoardView, type MarkKind, worldOf } from './render/boardView'
import { Effects } from './render/effects'
import { renderIcons } from './render/icons'
import { PieceLayer } from './render/pieceLayer'
import { Stage } from './render/stage'
import { pieceAt } from './rules/board'
import { checkers, dropKeepsKingSafe, kingOf } from './rules/check'
import { type Hex, hexKey, sameHex } from './rules/hex'
import {
  attackersAfterMove,
  attackersOf,
  attackersOfDeploy,
  deployIsUnsafe,
  moveIsUnsafe,
} from './rules/danger'
import type { DuelAction, DuelEnding } from './rules/duel'
import type { DuelStatus, DuelView } from './rules/duelView'
import { allMoves } from './rules/moves'
import { type Piece, PIECE_NAMES, type PieceKind } from './rules/pieces'
import { dropCanCapture, movesFromDrop } from './rules/preview'
import { type Card, type LossReason, type Reward, Run, type RunEvent } from './rules/run'
import { markTutorialSeen, tutorialSeen } from './tutorial/seen'
import { clearRun, loadRun, saveRun } from './runStore'
import type { RunSave } from './rules/runSave'
import { type StepProgress, TUTORIAL } from './tutorial/steps'
import { DUEL_SERVER, DuelLink, matchLink, newMatchCode, normalizeCode } from './duel/link'
import { Coach } from './ui/coach'
import { CapturesPanel } from './ui/captures'
import { el, floatText } from './ui/dom'
import { type DragSession, onDrag } from './ui/drag'
import { onPinch } from './ui/pinch'
import { DragAvatar } from './ui/dragAvatar'
import { copyText } from './ui/copy'
import { Menu, type MenuMode } from './ui/menu'
import { alertTurn, askTurnAlerts } from './ui/turnAlert'
import { duelRules, runRules } from './ui/rules'
import { type Turn, TurnBanner } from './ui/turnBanner'
import { PieceLabel } from './ui/pieceLabel'
import { HandView } from './ui/hand'
import { Hud } from './ui/hud'
import { closeOverlays, showOverlay } from './ui/overlay'
import { ShopView } from './ui/shop'

type Selection = { type: 'card'; id: string } | { type: 'piece'; id: string } | undefined

const PHONE = window.matchMedia('(max-width: 760px)')
const FRAME_GAP = 8
const TOUCH = window.matchMedia('(pointer: coarse)')
const SNAP_REACH = 0.6
const REST_ZOOM = 1.35
const LEAD_S = 0.35
const LEAD_SPEED = 120
const LEAD_DECAY = 8
const CLOSE_ZOOM = 1.8
const PHONE_PIECES = 1.2
const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_PX = 30

const turnOf = (view: DuelView): Turn | undefined => {
  if (view.status !== 'playing') return undefined
  if (view.opponentOnline === false) return 'left'
  return view.yourTurn ? 'yours' : 'theirs'
}

type DuelEnd = DuelEnding | 'king'

const DUEL_END_TEXT: Record<DuelEnd, { readonly won: string; readonly lost: string }> = {
  mate: {
    won: 'Checkmate. Their king has no way out.',
    lost: 'Checkmate. Your king has no way out.',
  },
  stalemate: { won: 'They have no legal move left.', lost: 'You have no legal move left.' },
  king: { won: 'Their king fell.', lost: 'Your king fell.' },
  forfeit: { won: 'Your opponent left the match.', lost: 'You were away too long.' },
}

const LOSS_TEXT: Record<LossReason, string> = {
  king: 'Your king fell.',
  mate: 'Checkmate. Your king has no way out.',
  moves: 'Out of moves. Their king survived.',
}

export class Game {
  private readonly stage: Stage
  private readonly board: BoardView
  private readonly pieces: PieceLayer
  private readonly effects: Effects
  private readonly hud: Hud
  private readonly hand: HandView
  private readonly shop: ShopView
  private readonly icons: Record<PieceKind, string>
  private readonly captures: CapturesPanel
  private readonly raycaster = new THREE.Raycaster()
  private run = new Run(Date.now())
  private selection: Selection
  private busy = true
  private shownScore = 0
  private hoverKey: string | undefined
  private readonly coach: Coach
  private readonly label = new PieceLabel()
  private tutorialStep: number | undefined
  private dragging = false
  private framedFor: string | undefined
  private lastTap:
    | { at: number; x: number; y: number; zoom: number; selection: Selection }
    | undefined
  private dragTick: ((dt: number) => void) | undefined
  private readonly pinch: { readonly active: () => boolean }
  private duel: DuelLink | undefined
  private duelQueue: Promise<void> = Promise.resolve()
  private duelStatus: DuelStatus | undefined
  private duelLastKey: string | undefined
  private duelYourTurn = false
  private closeDuelOverlay: (() => void) | undefined
  private rulesOnStart = false
  private readonly avatar: DragAvatar
  private readonly turnBanner: TurnBanner
  private progress: StepProgress = { captures: 0, deploys: 0, moves: 0 }
  private readonly menu: Menu
  private epoch = 0
  private onTitle = true

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.stage = new Stage(canvas)
    this.board = new BoardView(this.stage.scene)
    this.pieces = new PieceLayer(this.stage.scene)
    this.effects = new Effects(this.stage.scene)
    this.icons = renderIcons()
    this.captures = new CapturesPanel(renderIcons('enemy'), this.icons)
    this.hud = new Hud(ui, this.captures)
    this.avatar = new DragAvatar(ui)
    this.turnBanner = new TurnBanner(ui)
    this.hand = new HandView(
      ui,
      this.icons,
      (id) => this.selectCard(id),
      () => this.redraw(),
      () => this.endTurn(),
      (id, down) => this.dragCard(id, down),
    )
    this.shop = new ShopView(this.icons)
    this.coach = new Coach(() => this.skipTutorial())
    this.menu = new Menu(
      ui,
      () => this.menuMode(),
      (mode) => (mode === 'duel' ? duelRules() : runRules()),
      () => this.exitToTitle(),
    )
    this.stage.onFrame((dt, now) => {
      this.effects.update(dt, now)
      if (this.onTitle) this.board.spin(dt)
      this.board.pulse(now)
      this.pieces.idle(dt, now)
      this.dragTick?.(dt)
    })
    const reframe = () => this.reframe()
    new ResizeObserver(reframe).observe(this.hud.node)
    new ResizeObserver(reframe).observe(this.hand.node)
    new ResizeObserver(reframe).observe(this.coach.node)
    new ResizeObserver(reframe).observe(this.hud.relics)
    window.addEventListener('resize', reframe)
    PHONE.addEventListener('change', reframe)
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e))
    canvas.addEventListener('click', (e) => this.onClick(e))
    onDrag(canvas, (down) => this.dragPiece(down) ?? this.dragView(down))
    this.pinch = onPinch(canvas, (p) => {
      this.stage.zoomAt(p.factor, p.mid.x, p.mid.y)
      this.stage.panBy(p.dx, p.dy)
    })
    canvas.addEventListener('pointerleave', () => this.label.show(undefined, 0, 0))
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.onEscape()
    })
    this.refresh()
  }

  private onEscape(): void {
    if (this.menu.isOpen) this.menu.close()
    else if (this.selection) this.select(undefined)
    else if (!this.onTitle) this.menu.toggle()
  }

  private menuMode(): MenuMode {
    if (this.duel) return 'duel'
    return this.tutorialStep === undefined ? 'run' : 'tutorial'
  }

  private enterPlay(): Promise<void> {
    this.onTitle = false
    document.body.dataset.screen = 'play'
    this.reframe()
    return this.board.settle()
  }

  private resetToTitle(): void {
    this.epoch++
    this.menu.close()
    closeOverlays()
    this.shop.hide()
    this.leaveDuel()
    this.tutorialStep = undefined
    this.coach.hide()
    this.run = new Run(Date.now())
    this.selection = undefined
    this.busy = true
    this.shownScore = 0
    this.hud.clearTally()
    this.pieces.sync([])
    this.refresh()
    this.onTitle = true
    document.body.dataset.screen = 'title'
    this.reframe()
  }

  private exitToTitle(): void {
    if (this.menuMode() === 'run') clearRun()
    this.showTitle()
  }

  showTitle(): void {
    this.resetToTitle()
    const save = loadRun()
    const logo = el('span', { class: 'logo' }, [
      el('span', { class: 'logo-hex' }, ['Hex']),
      el('span', { class: 'logo-gambit' }, ['Gambit']),
    ])
    const close = showOverlay(
      logo,
      [runRules()],
      [
        {
          label: 'How to play',
          onClick: () => {
            close()
            void this.startTutorial()
          },
        },
        ...(DUEL_SERVER
          ? [
              {
                label: 'Play a friend',
                duel: true,
                onClick: () => {
                  close()
                  this.showDuelMenu()
                },
              },
            ]
          : []),
        {
          label: save ? 'New run' : 'Start run',
          primary: !save,
          onClick: () => {
            close()
            void (tutorialSeen() ? this.newRun() : this.startTutorial())
          },
        },
        ...(save
          ? [
              {
                label: 'Continue run',
                primary: true,
                onClick: () => {
                  close()
                  void this.newRun(save)
                },
              },
            ]
          : []),
      ],
      'title',
    )
  }

  private async startTutorial(): Promise<void> {
    this.leaveDuel()
    this.run = new Run(Date.now())
    this.pieces.sync([])
    const epoch = this.epoch
    await this.enterPlay()
    if (epoch === this.epoch) await this.enterStep(0)
  }

  private async enterStep(index: number): Promise<void> {
    this.freeFrame()
    const step = TUTORIAL[index]
    if (!step) return this.finishTutorial()
    this.tutorialStep = index
    this.progress = { captures: 0, deploys: 0, moves: 0 }
    this.busy = true
    const before = this.run.board
    step.setup(this.run)
    this.shownScore = this.run.score
    this.coach.show(index, TUTORIAL.length, step.text, step.coach)
    this.selection = undefined
    this.refresh()
    if (this.run.board !== before) {
      const epoch = this.epoch
      this.pieces.sync([])
      await Promise.all(this.run.board.map((p, i) => this.pieces.drop(p, i * 70)))
      if (epoch !== this.epoch) return
    }
    this.busy = false
    this.selection = this.firstCard() ?? this.onlyMover()
    this.refresh()
  }

  private onlyMover(): Selection {
    const movers = this.run.board.filter(
      (p) => p.side === 'player' && this.run.legalMoves(p.id).length > 0,
    )
    const [mover] = movers
    return movers.length === 1 && mover ? { type: 'piece', id: mover.id } : undefined
  }

  private async advanceTutorial(events: readonly RunEvent[]): Promise<void> {
    const index = this.tutorialStep
    const step = index === undefined ? undefined : TUTORIAL[index]
    if (index === undefined || !step) return
    for (const e of events) {
      if (e.type === 'deploy')
        this.progress = { ...this.progress, deploys: this.progress.deploys + 1 }
      if (e.type === 'move' && e.by === 'player') {
        const captures = this.progress.captures + (e.move.capture ? 1 : 0)
        this.progress = { ...this.progress, captures, moves: this.progress.moves + 1 }
      }
    }
    const epoch = this.epoch
    if (step.done(this.run, this.progress)) {
      this.busy = true
      this.refresh()
      await wait(700)
      if (epoch === this.epoch) await this.enterStep(index + 1)
      return
    }
    const lost = events.find((e) => e.type === 'lost')
    if (lost) {
      this.coach.show(
        index,
        TUTORIAL.length,
        `${LOSS_TEXT[lost.reason]} Try that again.`,
        step.coach,
      )
      await wait(1400)
      if (epoch !== this.epoch) return
      this.pieces.sync([])
      await this.enterStep(index)
    }
  }

  private finishTutorial(): void {
    this.endTutorial()
    const close = showOverlay(
      'You know the basics',
      ['Between rounds you spend embers on relics and new pieces in the shop.'],
      [
        {
          label: 'Start run',
          primary: true,
          onClick: () => {
            close()
            void this.newRun()
          },
        },
      ],
    )
  }

  private skipTutorial(): void {
    this.endTutorial()
    void this.newRun()
  }

  private endTutorial(): void {
    this.tutorialStep = undefined
    this.coach.hide()
    markTutorialSeen()
  }

  private async newRun(save?: RunSave): Promise<void> {
    this.leaveDuel()
    this.run = save ? Run.resume(save) : new Run(Date.now())
    const epoch = this.epoch
    await this.enterPlay()
    if (epoch !== this.epoch) return
    if (this.run.phase === 'shop') this.openShop()
    else await this.enterRound()
  }

  private async enterRound(): Promise<void> {
    this.freeFrame()
    const epoch = this.epoch
    saveRun(this.run)
    this.hud.clearTally()
    this.busy = true
    this.shownScore = this.run.score
    this.select(undefined)
    this.pieces.sync([])
    this.refresh()
    const boss = this.run.round.boss
    if (boss) {
      await new Promise<void>((resolve) => {
        const close = showOverlay(
          boss.name,
          [boss.text],
          [
            {
              label: 'Begin',
              primary: true,
              onClick: () => {
                close()
                resolve()
              },
            },
          ],
        )
      })
    }
    if (epoch !== this.epoch) return
    await Promise.all(this.run.board.map((p, i) => this.pieces.drop(p, i * 70)))
    if (epoch !== this.epoch) return
    this.busy = false
    this.selection = this.firstCard()
    this.refresh()
  }

  private reframe(): void {
    const hud = this.hud.node.getBoundingClientRect()
    const below = [this.hand.node, this.coach.node, this.hud.relics]
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.height > 0)
    const floor = Math.min(window.innerHeight, ...below.map((rect) => rect.top))
    const insets =
      PHONE.matches && !this.onTitle
        ? {
            top: (hud.height > 0 ? hud.bottom : 0) + FRAME_GAP,
            bottom: window.innerHeight - floor + FRAME_GAP,
            side: FRAME_GAP,
          }
        : undefined
    this.pieces.boost(insets ? PHONE_PIECES : 1)
    this.stage.fit(this.board.bounds(), insets)
  }

  private dragView(down: PointerEvent): DragSession | undefined {
    if (!this.stage.zoomable) return
    let last = { x: down.clientX, y: down.clientY }
    return {
      move: (e) => {
        if (!this.pinch.active()) this.stage.panBy(e.clientX - last.x, e.clientY - last.y)
        last = { x: e.clientX, y: e.clientY }
      },
      end: () => {},
    }
  }

  /** A second quick tap on an empty spot switches between the whole board and your side. */
  private doubleTap(event: MouseEvent, at: Hex | undefined): boolean {
    const tap = {
      at: event.timeStamp,
      x: event.clientX,
      y: event.clientY,
      zoom: this.stage.zoom,
      selection: this.selection,
    }
    const prev = this.lastTap
    this.lastTap = tap
    if (!this.stage.zoomable || !prev || (at && this.isActionable(at))) return false
    const quick = tap.at - prev.at < DOUBLE_TAP_MS
    if (!quick || Math.hypot(tap.x - prev.x, tap.y - prev.y) > DOUBLE_TAP_PX) return false
    this.lastTap = undefined
    this.freeFrame()
    this.select(this.stillThere(prev.selection))
    if (prev.zoom > 1.05) this.stage.focusAll()
    return true
  }

  private stillThere(selection: Selection): Selection {
    if (selection?.type === 'card')
      return this.run.hand.some((c) => c.id === selection.id) ? selection : undefined
    const id = selection?.id
    return this.run.board.some((p) => p.id === id && p.side === 'player') ? selection : undefined
  }

  private hexAt(event: PointerEvent | MouseEvent, throughPieces = true): Hex | undefined {
    this.raycaster.setFromCamera(this.stage.ndc(event), this.stage.camera)
    const hits = this.raycaster.intersectObjects(
      [...this.pieces.pickables(), ...this.board.tiles],
      true,
    )
    const cells: Hex[] = []
    for (const hit of hits) {
      const piece = this.pieces.hexOfObject(hit.object)
      const tile = hit.object.userData.hex as Hex | undefined
      if (piece) cells.push(piece)
      else if (tile) {
        cells.push(tile)
        break
      }
    }
    if (!throughPieces) return cells[0]
    return cells.find((cell) => this.isTarget(cell)) ?? cells[0]
  }

  private onPointerMove(event: PointerEvent): void {
    this.hoverAt(this.busy ? undefined : this.hexAt(event), event)
  }

  private carryAt(event: PointerEvent, targets: readonly Hex[]): Hex | undefined {
    this.raycaster.setFromCamera(this.stage.ndc(event), this.stage.camera)
    return this.pieces.carryTo(this.raycaster.ray, targets)
  }

  private canStartDrag(down: PointerEvent): boolean {
    return down.isPrimary && !this.dragging && !this.pinch.active()
  }

  private dragCard(id: string, down: PointerEvent): DragSession | undefined {
    const card = this.run.hand.find((c) => c.id === id)
    if (this.busy || this.run.phase !== 'round' || !card || !this.canStartDrag(down)) return
    this.dragging = true
    this.select({ type: 'card', id })
    this.pieces.carryNew(card.kind)
    const targets = this.run.deployCells()
    const follow = (e: PointerEvent): Hex | undefined => {
      const at = this.carryAt(e, targets)
      this.pieces.showCarry(at !== undefined)
      if (at) this.avatar.hide()
      else this.avatar.show(this.icons[card.kind], e.clientX, e.clientY)
      return at
    }
    const show = (e: PointerEvent) => {
      this.hoverAt(follow(e), e)
      this.stage.canvas.style.cursor = 'grabbing'
    }
    const steer = this.steerDrag(targets, show)
    return {
      move: (e) => {
        steer.see(e)
        show(e)
      },
      end: (e) => {
        steer.stop()
        const at = follow(e)
        this.avatar.hide()
        this.dragging = false
        const placed = at !== undefined && this.run.deployCells().some((h) => sameHex(h, at))
        this.pieces.endCarry(placed ? 'place' : 'cancel')
        if (placed) {
          this.deploy(id, at)
          return
        }
        this.hoverAt(undefined, e)
      },
    }
  }

  private dragPiece(down: PointerEvent): DragSession | undefined {
    if (this.busy || this.run.phase !== 'round' || !this.canStartDrag(down)) return
    const from = this.hexAt(down, false)
    const own = from && pieceAt(this.run.board, from)
    if (own?.side !== 'player') return
    const moves = this.run.legalMoves(own.id)
    if (moves.length === 0) {
      sfx.deny()
      void this.pieces.shake(own.id)
      return
    }
    this.dragging = true
    this.select({ type: 'piece', id: own.id })
    this.pieces.carryPiece(own.id)
    const targets = moves.map((m) => m.to)
    const legal = (at: Hex | undefined) => at !== undefined && targets.some((h) => sameHex(h, at))
    const show = (e: PointerEvent) => {
      const over = this.carryAt(e, targets)
      this.hoverAt(over, e)
      const empty = over !== undefined && !pieceAt(this.run.board, over)
      this.pieces.showGhost(legal(over) && empty ? own.kind : undefined, over)
      this.stage.canvas.style.cursor = 'grabbing'
    }
    const steer = this.steerDrag(targets, show)
    return {
      move: (e) => {
        steer.see(e)
        show(e)
      },
      end: (e) => {
        steer.stop()
        const over = this.carryAt(e, targets)
        this.dragging = false
        this.pieces.showGhost(undefined, undefined)
        const placed = over !== undefined && legal(over)
        this.pieces.endCarry(placed ? 'place' : 'cancel')
        if (placed) {
          this.moveTo(own.id, over)
          return
        }
        this.hoverAt(undefined, e)
      },
    }
  }

  /** While a drag runs on a phone, leads the camera to the cell the finger heads for. */
  private steerDrag(
    targets: readonly Hex[],
    show: (e: PointerEvent) => void,
  ): { see: (e: PointerEvent) => void; stop: () => void } {
    let last: PointerEvent | undefined
    let vel = { x: 0, y: 0 }
    let armed = false
    const spots = targets.map(worldOf)
    let shown = ''
    const tick = (dt: number) => {
      if (!last || !this.stage.zoomable) return
      armed ||= this.stage.inRoom(last.clientX, last.clientY)
      if (armed) this.stage.nudge(last.clientX, last.clientY, dt)
      if (Math.hypot(vel.x, vel.y) > LEAD_SPEED) {
        const ahead = { x: last.clientX + vel.x * LEAD_S, y: last.clientY + vel.y * LEAD_S }
        const goal = this.nearestOnScreen(spots, ahead)
        if (goal) this.stage.reveal([goal])
      }
      const decay = Math.exp(-dt * LEAD_DECAY)
      vel = { x: vel.x * decay, y: vel.y * decay }
      const { left, top, right } = this.stage.camera
      const camera = `${left},${top},${right}`
      if (camera === shown) return
      shown = camera
      show(last)
    }
    this.dragTick = tick
    return {
      see: (e) => {
        if (last) {
          const t = Math.max(0.008, (e.timeStamp - last.timeStamp) / 1000)
          const step = { x: (e.clientX - last.clientX) / t, y: (e.clientY - last.clientY) / t }
          vel = { x: vel.x * 0.6 + step.x * 0.4, y: vel.y * 0.6 + step.y * 0.4 }
        }
        last = e
      },
      stop: () => {
        if (this.dragTick === tick) this.dragTick = undefined
      },
    }
  }

  private nearestOnScreen(
    spots: readonly THREE.Vector3[],
    at: { x: number; y: number },
  ): THREE.Vector3 | undefined {
    let best: THREE.Vector3 | undefined
    let bestGap = Number.POSITIVE_INFINITY
    for (const spot of spots) {
      const p = this.stage.toScreen(spot)
      const gap = Math.hypot(p.x - at.x, p.y - at.y)
      if (gap < bestGap) {
        best = spot
        bestGap = gap
      }
    }
    return best
  }

  private hoverAt(at: Hex | undefined, event: PointerEvent): void {
    this.board.hover(at)
    const reveal = at && (this.dragging || this.isTarget(at)) ? at : undefined
    this.pieces.uncover(reveal, this.stage.camera)
    const capture = at ? this.captureAt(at) : false
    this.label.show(
      at ? pieceAt(this.run.board, at) : undefined,
      event.clientX,
      event.clientY,
      capture,
    )
    this.stage.canvas.style.cursor = at && this.isActionable(at) ? 'pointer' : 'default'
    this.board.setCursor(!this.dragging && at && this.isTarget(at) ? at : undefined, 2.6)
    const key = at ? hexKey(at) : undefined
    if (key === this.hoverKey) return
    this.hoverKey = key
    this.board.showThreats(
      (at ? this.attackersAt(at) : []).map((p) => p.at),
      at,
    )
    this.showDropPreview(at)
  }

  private showDropPreview(at: Hex | undefined): void {
    const card = this.selectedCard()
    const valid = at && card && !this.busy && this.run.deployCells().some((h) => sameHex(h, at))
    if (!valid) {
      this.pieces.showGhost(undefined, undefined)
      this.board.setPreview([])
      return
    }
    this.pieces.showGhost(card.kind, at)
    this.board.setPreview(
      movesFromDrop(this.run.board, card.kind, at).map((m) => ({
        at: m.to,
        kind: m.capture && !this.run.enemyReplies ? 'capture' : 'move',
      })),
    )
  }

  private selectedCard() {
    const sel = this.selection
    return sel?.type === 'card' ? this.run.hand.find((c) => c.id === sel.id) : undefined
  }

  private attackersAt(at: Hex): Piece[] {
    if (this.busy || this.run.phase !== 'round') return []
    const board = this.run.board
    const sel = this.selection
    if (sel?.type === 'piece') {
      const move = this.run.legalMoves(sel.id).find((m) => sameHex(m.to, at))
      if (move) return attackersAfterMove(board, move)
    }
    if (sel?.type === 'card' && this.run.deployCells().some((h) => sameHex(h, at))) {
      return attackersOfDeploy(board, at)
    }
    const own = pieceAt(board, at)
    return own?.side === 'player' ? attackersOf(board, own) : []
  }

  private captureAt(at: Hex): boolean {
    const sel = this.selection
    if (sel?.type !== 'piece') return false
    return this.run.legalMoves(sel.id).some((m) => m.capture && sameHex(m.to, at))
  }

  private targets(): readonly Hex[] {
    const sel = this.selection
    if (sel?.type === 'card') return this.run.deployCells()
    if (sel?.type === 'piece') return this.run.legalMoves(sel.id).map((m) => m.to)
    return []
  }

  private isTarget(at: Hex): boolean {
    return this.targets().some((h) => sameHex(h, at))
  }

  /** On touch, a tap that just misses a legal cell lands on it. */
  private snapTap(event: MouseEvent, at: Hex | undefined): Hex | undefined {
    if (!TOUCH.matches || (at && this.isActionable(at))) return at
    const origin = this.stage.toScreen(worldOf({ q: 0, r: 0 }))
    const next = this.stage.toScreen(worldOf({ q: 1, r: 0 }))
    const reach = Math.hypot(next.x - origin.x, next.y - origin.y) * SNAP_REACH
    let best: { at: Hex; d: number } | undefined
    for (const cell of this.targets()) {
      const p = this.stage.toScreen(worldOf(cell))
      const d = Math.hypot(p.x - event.clientX, p.y - event.clientY)
      if (d <= reach && (!best || d < best.d)) best = { at: cell, d }
    }
    return best?.at ?? at
  }

  private isActionable(at: Hex): boolean {
    return pieceAt(this.run.board, at)?.side === 'player' || this.isTarget(at)
  }

  private onClick(event: MouseEvent): void {
    if (this.busy || this.run.phase !== 'round') return
    const hit = this.hexAt(event)
    if (this.doubleTap(event, hit)) return
    const at = this.snapTap(event, hit)
    if (!at) {
      this.select(undefined)
      return
    }
    const sel = this.selection
    if (sel?.type === 'card' && this.run.deployCells().some((h) => sameHex(h, at))) {
      this.deploy(sel.id, at)
      return
    }
    if (sel?.type === 'piece' && this.run.legalMoves(sel.id).some((m) => sameHex(m.to, at))) {
      this.moveTo(sel.id, at)
      return
    }
    const own = pieceAt(this.run.board, at)
    if (own?.side === 'player' && this.run.legalMoves(own.id).length === 0) {
      sfx.deny()
      void this.pieces.shake(own.id)
      this.select(undefined)
      return
    }
    if (own?.side === 'player' && !(sel?.type === 'piece' && sel.id === own.id)) {
      this.select({ type: 'piece', id: own.id })
      return
    }
    this.select(undefined)
  }

  private selectCard(id: string): void {
    if (this.busy) return
    const same = this.selection?.type === 'card' && this.selection.id === id
    sfx.select()
    this.select(same ? undefined : { type: 'card', id })
  }

  private redraw(): void {
    if (this.busy || !this.run.redraw()) return
    this.select(this.firstCard())
  }

  private endTurn(): void {
    if (this.busy) return
    void this.act(() => this.run.endTurn())
  }

  private select(selection: Selection): void {
    this.selection = selection
    this.refresh()
  }

  private deploy(cardId: string, at: Hex): void {
    void this.perform({ type: 'deploy', cardId, at }, () => this.run.deploy(cardId, at))
  }

  private moveTo(pieceId: string, to: Hex): void {
    void this.perform({ type: 'move', pieceId, to }, () => this.run.move(pieceId, to))
  }

  private perform(action: DuelAction, apply: () => RunEvent[]): Promise<void> {
    const duel = this.duel
    if (!duel) return this.act(apply)
    return this.queueDuel(() =>
      this.act(() => {
        if (!duel.open) return []
        const events = apply()
        if (events.length > 0) duel.send(action)
        return events
      }),
    )
  }

  private async act(action: () => RunEvent[]): Promise<void> {
    const scoreBefore = this.run.score
    const events = action()
    if (events.length === 0) return
    this.hud.clearTally()
    const epoch = this.epoch
    this.busy = true
    this.selection = undefined
    this.refresh()
    await this.play(events, scoreBefore)
    if (epoch !== this.epoch) return
    this.shownScore = this.run.score
    this.pieces.sync(this.run.board)
    this.busy = this.duel !== undefined || this.run.phase !== 'round'
    this.selection = this.nextSelection(events)
    this.refresh()
    if (this.tutorialStep !== undefined) await this.advanceTutorial(events)
  }

  private firstCard(): Selection {
    const card = this.run.hand[0]
    return card ? { type: 'card', id: card.id } : undefined
  }

  private nextSelection(events: readonly RunEvent[]): Selection {
    if (this.run.phase !== 'round') return undefined
    const placed = events.some((e) => e.type === 'deploy' || e.type === 'refill')
    const onBoard = this.run.board.some((p) => p.side === 'player')
    if (placed || !onBoard) return this.firstCard()
    return undefined
  }

  private async play(events: readonly RunEvent[], scoreBefore: number): Promise<void> {
    let shown = scoreBefore
    const epoch = this.epoch
    const endings = new Set(['roundWon', 'lost', 'won'])
    for (const event of events) {
      if (epoch !== this.epoch) return
      const scripted = this.tutorialStep !== undefined || this.duel !== undefined
      if (scripted && endings.has(event.type)) continue
      switch (event.type) {
        case 'deploy':
          await this.pieces.drop(event.piece)
          sfx.drop()
          this.effects.burst(worldOf(event.piece.at), 8, 0.4)
          break
        case 'move': {
          const { move } = event
          if (event.by === 'enemy') {
            this.stage.reveal([worldOf(move.piece.at), worldOf(move.to)])
            await wait(220)
          } else this.followMove(move.to)
          sfx.move(event.by === 'enemy')
          await this.pieces.hop(move.piece.id, move.to, move.piece.kind === 'knight' ? 2.4 : 0.8)
          const spot = worldOf(move.to)
          if (move.capture) {
            const big = event.by === 'player'
            holdTweens(big ? 110 : 60)
            sfx.capture(big ? 0.4 + (event.score?.total ?? 0) / 600 : 0.2)
            void this.pieces.pop(move.capture.id)
            this.effects.burst(spot, big ? 30 : 14, big ? 1 + (event.score?.total ?? 0) / 400 : 0.6)
            this.stage.kick(big ? Math.min(0.8, 0.25 + (event.score?.total ?? 0) / 600) : 0.2)
          }
          if (event.promoted) {
            await this.pieces.promote({ ...move.piece, at: move.to, kind: 'queen' })
          }
          const screen = this.stage.toScreen(spot.setY(1.6))
          if (this.duel && move.capture) {
            const verb = event.by === 'player' ? 'Took' : 'Lost'
            floatText(screen.x, screen.y, `${verb} ${PIECE_NAMES[move.capture.kind]}`, 'small')
          } else if (event.score) {
            floatText(screen.x, screen.y, `+${event.score.total}`, 'big')
            await this.hud.tallyLines(event.score.lines)
            shown += event.score.total
            await this.hud.countTo(shown)
          } else if (event.by === 'enemy' && move.capture) {
            floatText(screen.x, screen.y, `Lost ${PIECE_NAMES[move.capture.kind]}`, 'small')
          }
          break
        }
        case 'roundWon':
          await wait(300)
          sfx.win()
          this.showReward(event.reward)
          break
        case 'lost':
          await wait(300)
          sfx.lose()
          this.showEnd('Run over', LOSS_TEXT[event.reason])
          break
        case 'pass':
          sfx.turn()
          break
        case 'refill':
          sfx.select()
          break
        case 'won':
          await wait(300)
          sfx.win()
          this.effects.burst(new THREE.Vector3(0, 0, 0), 80, 2)
          this.showEnd('Watch cleared', `You beat ${this.run.round.name}.`)
          break
      }
    }
  }

  private showReward(reward: Reward): void {
    saveRun(this.run)
    const row = (label: string, value: number) =>
      el('div', { class: 'row' }, [el('span', {}, [label]), el('b', {}, [`+${value}`])])
    const close = showOverlay(
      'Round cleared',
      [
        row('Reward', reward.base),
        row(`Score ${this.run.score}`, reward.loot),
        row('Moves left', reward.movesLeft),
        row('Interest', reward.interest),
        el('div', { class: 'embers-big' }, [`+${reward.total} embers`]),
      ],
      [
        {
          label: 'Shop',
          primary: true,
          onClick: () => {
            close()
            this.openShop()
          },
        },
      ],
    )
  }

  private openShop(): void {
    saveRun(this.run)
    this.refresh()
    this.shop.show(this.run, {
      onBuy: (id) => {
        if (!this.run.buy(id)) return
        sfx.buy()
        this.openShop()
      },
      onReroll: () => {
        if (this.run.reroll()) this.openShop()
      },
      onLeave: () => {
        this.shop.hide()
        this.run.leaveShop()
        void this.enterRound()
      },
    })
  }

  private showEnd(title: string, text: string): void {
    clearRun()
    const close = showOverlay(
      title,
      [text],
      [
        { label: 'Title screen', onClick: () => this.showTitle() },
        {
          label: 'New run',
          primary: true,
          onClick: () => {
            close()
            void this.newRun()
          },
        },
      ],
    )
  }

  private showDuelMenu(): void {
    const field = el('input', {
      class: 'duel-code-input',
      placeholder: 'Code',
      maxlength: 12,
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': 'Match code',
    })
    const join = () => {
      const code = normalizeCode(field.value)
      if (!code) {
        field.focus()
        return
      }
      close()
      askTurnAlerts()
      this.joinDuel(code, { host: false, rulesOnStart: false })
    }
    const joinButton = el('button', { class: 'btn code-join', disabled: true, onclick: join }, [
      'Join',
    ])
    field.addEventListener('input', () => {
      field.value = field.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
      joinButton.disabled = !normalizeCode(field.value)
    })
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') join()
    })
    const close = showOverlay(
      'Play a friend',
      [duelRules(), el('div', { class: 'duel-join' }, [field, joinButton])],
      [
        {
          label: 'Back',
          onClick: () => {
            close()
            this.showTitle()
          },
        },
        {
          label: 'New match',
          duel: true,
          onClick: () => {
            close()
            askTurnAlerts()
            this.joinDuel(newMatchCode(), { host: true, rulesOnStart: false })
          },
        },
      ],
    )
    field.focus()
  }

  joinDuel(code: string, options: { host: boolean; rulesOnStart: boolean }): void {
    const server = DUEL_SERVER
    if (!server) return
    this.leaveDuel()
    this.rulesOnStart = options.rulesOnStart
    if (this.tutorialStep !== undefined) {
      this.tutorialStep = undefined
      this.coach.hide()
    }
    void this.enterPlay()
    window.history.replaceState(null, '', `?duel=${code}`)
    this.duel = new DuelLink(server, code, {
      onView: (view) => void this.queueDuel(() => this.showDuelView(view)),
      onLost: () => void this.queueDuel(async () => this.duelLost()),
    })
    this.run = new Run(Date.now())
    this.applyDuelView({
      status: 'waiting',
      board: [],
      hand: [],
      pile: 0,
      theirHand: 0,
      yourTurn: false,
    })
    this.pieces.sync([])
    this.refresh()
    this.showLobby(code, options.host)
  }

  private leaveDuel(): void {
    this.turnBanner.show(undefined)
    this.duel?.close()
    this.duel = undefined
    this.duelStatus = undefined
    this.duelLastKey = undefined
    this.duelYourTurn = false
    this.closeDuelOverlay?.()
    this.closeDuelOverlay = undefined
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }

  private queueDuel(task: () => Promise<void>): Promise<void> {
    this.duelQueue = this.duelQueue.then(task).catch((error: unknown) => console.error(error))
    return this.duelQueue
  }

  private applyDuelView(view: DuelView): void {
    const run = this.run
    run.phase = view.status === 'playing' ? 'round' : 'lost'
    run.label = 'Duel'
    this.turnBanner.show(turnOf(view))
    run.board = view.board
    run.hand = [...view.hand]
    run.drawPile = Array.from(
      { length: view.pile },
      (_, i): Card => ({ id: `pile-${i}`, kind: 'pawn' }),
    )
    run.redrawsLeft = 0
    run.movesLeft = 99
    run.relics = []
    run.enemyReplies = false
    run.waiting = []
    run.deployFilter = (at) => dropKeepsKingSafe(run.board, 'player', at)
    run.moveFilter = undefined
    this.captures.update(view.captured ?? [], view.lost ?? [])
    if (view.yourTurn && !this.duelYourTurn) alertTurn()
    this.duelYourTurn = view.yourTurn
    this.busy = !view.yourTurn
  }

  private async showDuelView(view: DuelView): Promise<void> {
    if (!this.duel || view.status === 'waiting') return
    const epoch = this.epoch
    const previous = this.duelStatus
    const fresh = previous === undefined || (previous === 'over' && view.status === 'playing')
    const key = view.last ? JSON.stringify(view.last) : undefined
    const last = view.last
    const theirs = !fresh && last?.by === 'enemy' && key !== this.duelLastKey
    this.duelLastKey = key
    this.duelStatus = view.status
    if (fresh) {
      this.closeDuelOverlay?.()
      this.closeDuelOverlay = undefined
      this.shownScore = 0
      this.run.score = 0
      this.applyDuelView(view)
      this.busy = true
      this.selection = undefined
      this.pieces.sync([])
      this.refresh()
      await Promise.all(view.board.map((p, i) => this.pieces.drop(p, i * 70)))
      if (epoch !== this.epoch) return
      if (this.rulesOnStart) this.showDuelRules()
      this.rulesOnStart = false
    } else if (theirs && last) {
      this.busy = true
      this.selection = undefined
      this.refresh()
      const event: RunEvent =
        last.type === 'deploy'
          ? { type: 'deploy', piece: last.piece }
          : { type: 'move', by: 'enemy', move: last.move, promoted: last.promoted }
      await this.play([event], this.run.score)
      if (epoch !== this.epoch) return
    }
    this.applyDuelView(view)
    this.pieces.sync(this.run.board)
    this.selection = undefined
    this.refresh()
    if (view.status === 'over' && previous !== 'over') {
      this.showDuelEnd(view.youWon === true, view.ending ?? 'king')
    }
  }

  private showDuelRules(): void {
    this.closeDuelOverlay = showOverlay(
      'Duel',
      [duelRules()],
      [
        {
          label: 'Play',
          primary: true,
          onClick: () => {
            askTurnAlerts()
            this.closeDuelOverlay?.()
            this.closeDuelOverlay = undefined
          },
        },
      ],
    )
  }

  private showLobby(code: string, host: boolean): void {
    const link = matchLink(code)
    const field = el('input', { class: 'duel-link', value: link, readonly: true })
    const body = host
      ? ['Send the code or the link to a friend.', el('div', { class: 'duel-code' }, [code]), field]
      : [`Joining match ${code}.`]
    this.closeDuelOverlay = showOverlay(host ? 'Waiting for a friend' : 'Joining', body, [
      {
        label: 'Cancel',
        onClick: () => {
          this.leaveDuel()
          this.showTitle()
        },
      },
      ...(host
        ? [
            {
              label: 'Copy link',
              primary: true,
              onClick: (button: HTMLButtonElement) => {
                void copyText(link, field).then((copied) => {
                  button.textContent = copied ? 'Copied' : 'Select and copy'
                })
              },
            },
          ]
        : []),
    ])
  }

  private showDuelEnd(won: boolean, ending: DuelEnd): void {
    if (won) this.effects.burst(new THREE.Vector3(0, 0, 0), 80, 2)
    if (won) sfx.win()
    else sfx.lose()
    const text = DUEL_END_TEXT[ending]
    this.closeDuelOverlay = showOverlay(
      won ? 'You win' : 'You lose',
      [won ? text.won : text.lost],
      [
        {
          label: 'Leave',
          onClick: () => {
            this.leaveDuel()
            this.showTitle()
          },
        },
        {
          label: 'Rematch',
          primary: true,
          onClick: () => this.duel?.send({ type: 'rematch' }),
        },
      ],
    )
  }

  private duelLost(): void {
    if (!this.duel) return
    const { code } = this.duel
    this.turnBanner.show(undefined)
    this.duel = undefined
    this.duelStatus = undefined
    this.closeDuelOverlay?.()
    this.closeDuelOverlay = showOverlay(
      'Disconnected',
      ['The match is full or the server is not reachable.'],
      [
        {
          label: 'Back',
          onClick: () => {
            this.leaveDuel()
            this.showTitle()
          },
        },
        {
          label: 'Reconnect',
          primary: true,
          onClick: () => this.joinDuel(code, { host: false, rulesOnStart: false }),
        },
      ],
    )
  }

  private showCheck(): void {
    const live = this.run.phase === 'round' && !this.busy
    const attackers = live ? checkers(this.run.board, 'player') : []
    const king = attackers.length > 0 ? kingOf(this.run.board, 'player') : undefined
    this.board.showCheck(
      attackers.map((p) => p.at),
      king?.at,
    )
    this.pieces.alarm(king?.id)
    this.turnBanner.check(
      king && `${this.run.movesLeft}:${attackers.map((p) => `${p.id}@${hexKey(p.at)}`).join()}`,
    )
  }

  private freeFrame(): void {
    this.framedFor = undefined
    this.stage.release()
  }

  /** On phones, frames the selected piece and its moves, or your side of the board. */
  private autoFrame(): void {
    if (!this.stage.zoomable) return
    const sel = this.selection
    const key = sel ? `${sel.type}:${sel.id}` : 'rest'
    if (key === this.framedFor) return
    this.framedFor = key
    const piece = sel?.type === 'piece' ? this.run.board.find((p) => p.id === sel.id) : undefined
    if (piece) {
      const reach = [piece.at, ...this.run.legalMoves(piece.id).map((m) => m.to)]
      this.stage.focus(reach.map(worldOf), REST_ZOOM, CLOSE_ZOOM)
      return
    }
    if (this.dragging || this.stage.held) return
    this.stage.focus(this.restSpots(), REST_ZOOM, REST_ZOOM)
  }

  private restSpots(): THREE.Vector3[] {
    const mine = this.run.board.filter((p) => p.side === 'player').map((p) => p.at)
    return [...mine, ...this.run.deployCells()].map(worldOf)
  }

  /** After your move, shows the piece in its new cell together with your side. */
  private followMove(to: Hex): void {
    if (!this.stage.zoomable) return
    this.framedFor = 'rest'
    this.stage.focus(this.restSpots(), REST_ZOOM, REST_ZOOM)
    this.stage.reveal([worldOf(to)])
  }

  private refresh(): void {
    this.autoFrame()
    this.pieces.uncover(undefined, this.stage.camera)
    this.hoverKey = undefined
    this.board.setCursor(undefined, 0)
    this.board.showThreats([], undefined)
    this.showDropPreview(undefined)
    this.hud.update(this.run, this.shownScore, this.duel !== undefined)
    const sel = this.selection
    this.hand.update(
      this.run,
      sel?.type === 'card' ? sel.id : undefined,
      this.busy,
      this.duel !== undefined,
      this.duel === undefined && this.run.enemyReplies,
    )
    this.showCheck()
    this.pieces.rest(this.run.phase === 'round' ? this.run.waiting : [])
    const marks: { at: Hex; kind: MarkKind }[] = []
    if (this.run.phase === 'round' && !this.busy) {
      for (const m of allMoves(this.run.board, 'enemy')) {
        if (m.capture) marks.push({ at: m.capture.at, kind: 'threat' })
      }
      if (!sel) {
        for (const p of this.run.board) {
          if (p.side === 'player' && this.run.legalMoves(p.id).length > 0) {
            marks.push({ at: p.at, kind: 'ready' })
          }
        }
      }
      if (sel?.type === 'card') {
        const card = this.selectedCard()
        for (const at of this.run.deployCells()) {
          marks.push({ at, kind: 'deploy' })
          const instant = card && !this.run.enemyReplies
          if (instant && dropCanCapture(this.run.board, card.kind, at))
            marks.push({ at, kind: 'strong' })
          if (deployIsUnsafe(this.run.board, at)) marks.push({ at, kind: 'danger' })
        }
      }
      if (sel?.type === 'piece') {
        const piece = this.run.board.find((p) => p.id === sel.id)
        if (piece) marks.push({ at: piece.at, kind: 'select' })
        for (const m of this.run.legalMoves(sel.id)) {
          if (m.capture) marks.push({ at: m.to, kind: 'capture' })
          const unsafe = moveIsUnsafe(this.run.board, m)
          marks.push({ at: m.to, kind: unsafe ? 'danger' : 'move' })
        }
      }
    }
    this.board.setMarks(marks)
  }
}
