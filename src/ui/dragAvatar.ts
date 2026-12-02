import { el } from './dom'

export class DragAvatar {
  private readonly node = el('img', { class: 'drag-avatar', alt: '', draggable: 'false' })

  constructor(root: HTMLElement) {
    this.node.hidden = true
    root.append(this.node)
  }

  show(src: string, x: number, y: number): void {
    if (this.node.getAttribute('src') !== src) this.node.src = src
    this.node.style.left = `${x}px`
    this.node.style.top = `${y}px`
    this.node.hidden = false
  }

  hide(): void {
    this.node.hidden = true
  }
}
