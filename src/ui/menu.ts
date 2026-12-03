import { sfx } from '../audio/sfx'
import { el } from './dom'
import { showOverlay } from './overlay'

export type MenuMode = 'run' | 'tutorial' | 'duel'

type Exit = { heading: string; label: string; ask: string; text: string }

const EXIT: Record<MenuMode, Exit> = {
  run: {
    heading: 'Paused',
    label: 'Abandon run',
    ask: 'Abandon run?',
    text: 'Your score, embers and relics are lost.',
  },
  tutorial: {
    heading: 'Paused',
    label: 'Quit tutorial',
    ask: 'Quit tutorial?',
    text: 'You can replay it from the title screen.',
  },
  duel: {
    heading: 'Menu',
    label: 'Leave match',
    ask: 'Leave match?',
    text: 'Your opponent wins the match.',
  },
}

export class Menu {
  private readonly button = el(
    'button',
    { class: 'btn menu-btn', 'aria-haspopup': 'dialog', 'aria-label': 'Menu' },
    [el('i', { 'aria-hidden': 'true' }), el('span', {}, ['Menu'])],
  )
  private closeOpen: (() => void) | undefined

  constructor(
    root: HTMLElement,
    private readonly modeOf: () => MenuMode,
    private readonly rulesOf: (mode: MenuMode) => HTMLElement,
    private readonly onExit: () => void,
  ) {
    this.button.addEventListener('click', () => this.toggle())
    root.append(this.button)
  }

  get isOpen(): boolean {
    return this.closeOpen !== undefined
  }

  toggle(): void {
    if (this.closeOpen) this.close()
    else this.open()
  }

  close(): void {
    this.closeOpen?.()
    this.closeOpen = undefined
  }

  private open(): void {
    const mode = this.modeOf()
    const exit = EXIT[mode]
    this.closeOpen = showOverlay(
      exit.heading,
      [this.rulesOf(mode)],
      [
        { label: exit.label, danger: true, onClick: () => this.confirm(exit) },
        {
          label: sfx.muted ? 'Sound off' : 'Sound on',
          onClick: (button) => {
            sfx.setMuted(!sfx.muted)
            button.textContent = sfx.muted ? 'Sound off' : 'Sound on'
          },
        },
        { label: 'Resume', primary: true, onClick: () => this.close() },
      ],
      'menu',
    )
  }

  private confirm(exit: Exit): void {
    this.close()
    this.closeOpen = showOverlay(
      exit.ask,
      [exit.text],
      [
        { label: 'Back', onClick: () => this.backToMenu() },
        {
          label: exit.label,
          danger: true,
          onClick: () => {
            this.close()
            this.onExit()
          },
        },
      ],
      'menu',
    )
  }

  private backToMenu(): void {
    this.close()
    this.open()
  }
}
