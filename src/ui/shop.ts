import { PIECE_HELP, PIECE_NAMES, type PieceKind } from '../rules/pieces'
import { relicById } from '../rules/relics'
import { MAX_RELICS } from '../rules/rounds'
import type { Offer, Run } from '../rules/run'
import { el } from './dom'

type Handlers = { onBuy: (id: string) => void; onReroll: () => void; onLeave: () => void }

export class ShopView {
  private node: HTMLElement | undefined

  constructor(private readonly icons: Record<PieceKind, string>) {}

  show(run: Run, handlers: Handlers): void {
    this.hide()
    const army = new Map<PieceKind, number>()
    for (const card of run.deck) army.set(card.kind, (army.get(card.kind) ?? 0) + 1)
    this.node = el('div', { class: 'overlay' }, [
      el('div', { class: 'panel modal shop' }, [
        el('h1', {}, ['Shop']),
        el('div', { class: 'embers-big' }, [`${run.embers} embers`]),
        el(
          'div',
          { class: 'offers' },
          run.offers.map((offer) => this.offer(run, offer, handlers.onBuy)),
        ),
        el(
          'div',
          { class: 'army' },
          [...army].map(([kind, count]) =>
            el('span', { title: PIECE_NAMES[kind] }, [
              el('img', { src: this.icons[kind], alt: PIECE_NAMES[kind] }),
              `${count}`,
            ]),
          ),
        ),
        el('div', { class: 'modal-actions' }, [
          el(
            'button',
            { class: 'btn', disabled: run.embers < run.rerollCost, onclick: handlers.onReroll },
            [`Reroll ${run.rerollCost}`],
          ),
          el('button', { class: 'btn primary', onclick: handlers.onLeave }, ['Next round']),
        ]),
      ]),
    ])
    document.body.append(this.node)
  }

  hide(): void {
    this.node?.remove()
    this.node = undefined
  }

  private offer(run: Run, offer: Offer, onBuy: (id: string) => void): HTMLElement {
    const relicsFull = offer.type === 'relic' && run.relics.length >= MAX_RELICS
    const buy = el(
      'button',
      {
        class: 'btn price',
        disabled: offer.sold || offer.cost > run.embers || relicsFull,
        onclick: () => onBuy(offer.id),
      },
      [offer.sold ? 'Sold' : `${offer.cost}`],
    )
    const card = offer.sold ? 'offer sold' : 'offer'
    if (offer.type === 'relic') {
      const relic = relicById(offer.relicId)
      return el('div', { class: card, style: `--relic:${relic.color}` }, [
        el('i', { class: 'gem' }),
        el('h2', {}, [relic.name]),
        el('p', {}, [relic.text]),
        buy,
      ])
    }
    return el('div', { class: `${card} is-piece` }, [
      el('img', { src: this.icons[offer.kind], alt: '' }),
      el('h2', {}, [PIECE_NAMES[offer.kind]]),
      el('p', {}, [PIECE_HELP[offer.kind]]),
      buy,
    ])
  }
}
