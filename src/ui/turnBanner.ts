import { sfx } from '../audio/sfx'
import { el } from './dom'

export type Turn = 'yours' | 'theirs' | 'left'

const TEXT: Record<Turn, string> = {
  yours: 'Your turn',
  theirs: 'Their turn',
  left: 'Opponent away',
}

type Sweep = 'yours' | 'theirs' | 'check'

const SWEEP_TEXT: Record<Sweep, string> = { ...TEXT, check: 'Check' }

const TITLE = 'Hex Gambit'
const SWEEP_MS = 1400

export class TurnBanner {
  private readonly node = el('div', { class: 'turn-banner', role: 'status', 'aria-live': 'polite' })
  private readonly frame = el('div', { class: 'turn-frame', 'aria-hidden': 'true' })
  private readonly sweepText = el('span')
  private readonly sweep = el('div', { class: 'turn-sweep', 'aria-hidden': 'true' }, [
    this.sweepText,
  ])
  private turn: Turn | undefined
  private checkKey: string | undefined
  private sweptKey: string | undefined
  private sweepTimer: number | undefined

  constructor(root: HTMLElement) {
    this.node.hidden = true
    this.sweep.hidden = true
    root.append(this.frame, this.sweep, this.node)
  }

  show(turn: Turn | undefined): void {
    if (turn === this.turn) return
    this.turn = turn
    this.sweptKey = undefined
    document.title = turn === 'yours' ? `${TEXT.yours} - ${TITLE}` : TITLE
    this.node.hidden = turn === undefined
    if (turn) document.body.dataset.turn = turn
    else delete document.body.dataset.turn
    if (!turn) {
      this.endSweep()
      return
    }
    this.node.textContent = TEXT[turn]
    this.node.className = `turn-banner is-${turn}`
    void this.node.offsetWidth
    this.node.classList.add('is-new')
    if (turn === 'left') this.endSweep()
    else this.playSweep(turn)
  }

  check(key: string | undefined): void {
    if (key === this.checkKey) return
    this.checkKey = key
    if (!key) {
      delete document.body.dataset.check
      return
    }
    document.body.dataset.check = ''
    if (key === this.sweptKey) return
    this.sweptKey = key
    this.playSweep('check')
  }

  private playSweep(kind: Sweep): void {
    window.clearTimeout(this.sweepTimer)
    if (kind === 'check') sfx.check()
    if (kind === 'yours') sfx.turn()
    this.sweepText.textContent = SWEEP_TEXT[kind]
    this.sweep.className = `turn-sweep is-${kind}`
    this.sweep.hidden = false
    void this.sweep.offsetWidth
    this.sweep.classList.add('is-playing')
    this.sweepTimer = window.setTimeout(() => this.endSweep(), SWEEP_MS)
  }

  private endSweep(): void {
    window.clearTimeout(this.sweepTimer)
    this.sweep.hidden = true
  }
}
