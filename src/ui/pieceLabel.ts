import { css, KIND } from '../theme'
import { type Piece, PIECE_NAMES, SPARK_VALUE } from '../rules/pieces'
import { el } from './dom'

export class PieceLabel {
  private readonly node = el('div', { class: 'piece-label', hidden: true })

  constructor() {
    document.body.append(this.node)
  }

  show(piece: Piece | undefined, x: number, y: number, capture = false): void {
    this.node.hidden = !piece
    if (!piece) return
    const name = PIECE_NAMES[piece.kind].toLowerCase()
    const owner = piece.side === 'enemy' ? 'Enemy' : 'Your'
    this.node.textContent = capture
      ? `Capture enemy ${name} +${SPARK_VALUE[piece.kind]}`
      : `${owner} ${name}`
    this.node.classList.toggle('is-capture', capture)
    this.node.style.setProperty('--kind', css(KIND[piece.kind]))
    this.node.style.left = `${x + 16}px`
    this.node.style.top = `${y + 16}px`
  }
}
