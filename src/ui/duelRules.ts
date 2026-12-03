import { el } from './dom'

export const duelRules = (): HTMLElement =>
  el('ul', { class: 'rules' }, [
    el('li', {}, ['Checkmate their king to win.']),
    el('li', {}, ['Each turn, drop or move one piece. A drop draws a new card.']),
    el('li', {}, ['You cannot leave your king in check.']),
    el('li', {}, ['If you have no legal move on your turn, you lose.']),
  ])
