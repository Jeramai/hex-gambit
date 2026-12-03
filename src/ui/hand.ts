import { css, KIND } from '../theme'
import { PIECE_HELP, PIECE_NAMES, type PieceKind } from '../rules/pieces'
import type { Run } from '../rules/run'
import { el } from './dom'
import { type DragSession, onDrag } from './drag'

export class HandView {
  private readonly cards = el('div', { class: 'cards', 'data-coach': 'hand' })
  private readonly redraw = el('button', { class: 'btn redraw' })
  private readonly pile = el('div', { class: 'pile' })

  constructor(
    root: HTMLElement,
    private readonly icons: Record<PieceKind, string>,
    private readonly onSelect: (cardId: string) => void,
    onRedraw: () => void,
    onCardDrag: (cardId: string) => DragSession | undefined,
  ) {
    this.redraw.addEventListener('click', onRedraw)
    onDrag(this.cards, (down) => {
      const id = (down.target as Element).closest<HTMLElement>('[data-card-id]')?.dataset.cardId
      return id ? onCardDrag(id) : undefined
    })
    root.append(
      el('footer', { class: 'hand' }, [
        this.cards,
        el('div', { class: 'hand-side' }, [this.redraw, this.pile]),
      ]),
    )
  }

  update(run: Run, selected: string | undefined, busy: boolean, duel: boolean): void {
    this.cards.replaceChildren(
      ...run.hand.map((card, i) =>
        el(
          'button',
          {
            class: `card${card.id === selected ? ' is-selected' : ''}`,
            'data-card-id': card.id,
            style: `--card-face:${css(KIND[card.kind])};--off:${i - (run.hand.length - 1) / 2}`,
            title: PIECE_HELP[card.kind],
            disabled: busy || run.phase !== 'round',
            onclick: () => this.onSelect(card.id),
          },
          [
            el('span', { class: 'card-face' }, [
              el('img', { src: this.icons[card.kind], alt: '', draggable: 'false' }),
              el('span', {}, [PIECE_NAMES[card.kind]]),
            ]),
          ],
        ),
      ),
    )
    this.redraw.hidden = duel
    this.redraw.textContent = `Redraw ${run.redrawsLeft}`
    this.redraw.disabled =
      busy || run.redrawsLeft === 0 || run.drawPile.length === 0 || run.phase !== 'round'
    this.pile.textContent = `Deck ${run.drawPile.length}`
  }
}
