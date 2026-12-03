import type { PieceKind } from '../rules/pieces'
import { el } from './dom'

const MATERIAL: Record<PieceKind, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
}

const ORDER: readonly PieceKind[] = ['queen', 'rook', 'bishop', 'knight', 'pawn', 'king']

const material = (kinds: readonly PieceKind[]): number =>
  kinds.reduce((sum, kind) => sum + MATERIAL[kind], 0)

const sorted = (kinds: readonly PieceKind[]): PieceKind[] =>
  [...kinds].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))

export class CapturesPanel {
  readonly node: HTMLElement
  private readonly yours = el('div', { class: 'capture-icons' })
  private readonly theirs = el('div', { class: 'capture-icons' })
  private readonly yourLead = el('b', { class: 'capture-lead' })
  private readonly theirLead = el('b', { class: 'capture-lead' })

  constructor(
    private readonly enemyIcons: Record<PieceKind, string>,
    private readonly playerIcons: Record<PieceKind, string>,
  ) {
    this.node = el('section', { class: 'panel captures' }, [
      el('div', { class: 'label' }, ['Captured']),
      el('div', { class: 'capture-row' }, [el('span', {}, ['You']), this.yours, this.yourLead]),
      el('div', { class: 'capture-row' }, [
        el('span', {}, ['Opponent']),
        this.theirs,
        this.theirLead,
      ]),
    ])
  }

  update(captured: readonly PieceKind[], lost: readonly PieceKind[]): void {
    this.yours.replaceChildren(...this.icons(captured, this.enemyIcons))
    this.theirs.replaceChildren(...this.icons(lost, this.playerIcons))
    const lead = material(captured) - material(lost)
    this.yourLead.textContent = lead > 0 ? `+${lead}` : ''
    this.theirLead.textContent = lead < 0 ? `+${-lead}` : ''
  }

  private icons(kinds: readonly PieceKind[], icons: Record<PieceKind, string>): HTMLElement[] {
    return sorted(kinds).map((kind) =>
      el('img', { src: icons[kind], alt: kind, draggable: 'false' }),
    )
  }
}
