import { el } from './dom'

const list = (lines: string[]): HTMLElement =>
  el(
    'ul',
    { class: 'rules' },
    lines.map((line) => el('li', {}, [line])),
  )

export const runRules = (): HTMLElement =>
  list([
    'Take the enemy king before your moves run out.',
    'You cannot leave your king in check. Checkmate ends the run.',
    'Drop pieces from your hand for free. Every move costs 1.',
    'Captures score Spark x Flame. Score buys relics.',
  ])

export const duelRules = (): HTMLElement =>
  list([
    'Checkmate their king to win.',
    'Each turn, drop or move one piece. A drop draws a new card.',
    'You cannot leave your king in check.',
    'If you have no legal move on your turn, you lose.',
  ])
