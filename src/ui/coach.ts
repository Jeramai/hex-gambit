import type { CoachTarget } from '../tutorial/steps'
import { el } from './dom'

export class Coach {
  private readonly counter = el('span', { class: 'coach-step' })
  private readonly text = el('p')
  private readonly node: HTMLElement

  constructor(onSkip: () => void) {
    this.node = el('div', { class: 'panel coach', hidden: true }, [
      this.counter,
      this.text,
      el('button', { class: 'btn coach-skip', onclick: onSkip }, ['Skip']),
    ])
    document.body.append(this.node)
  }

  show(index: number, total: number, text: string, target: CoachTarget | undefined): void {
    this.node.hidden = false
    this.counter.textContent = `${index + 1}/${total}`
    this.text.textContent = text
    this.node.classList.remove('is-new')
    void this.node.offsetWidth
    this.node.classList.add('is-new')
    this.highlight(target)
  }

  hide(): void {
    this.node.hidden = true
    this.highlight(undefined)
  }

  private highlight(target: CoachTarget | undefined): void {
    for (const node of document.querySelectorAll('.coach-target'))
      node.classList.remove('coach-target')
    if (target) document.querySelector(`[data-coach="${target}"]`)?.classList.add('coach-target')
  }
}
