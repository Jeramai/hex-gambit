import { el } from './dom'

type Tone = 'primary' | 'duel' | 'danger'

type Button = {
  label: string
  primary?: boolean
  duel?: boolean
  danger?: boolean
  onClick: (button: HTMLButtonElement) => void
}

const toneOf = (b: Button): Tone | undefined => {
  if (b.danger) return 'danger'
  if (b.duel) return 'duel'
  return b.primary ? 'primary' : undefined
}

const open = new Set<HTMLElement>()

export const closeOverlays = (): void => {
  for (const overlay of open) overlay.remove()
  open.clear()
}

export const showOverlay = (
  title: string | Node,
  body: (Node | string)[],
  buttons: Button[],
  variant?: string,
): (() => void) => {
  const overlay = el('div', { class: variant ? `overlay is-${variant}` : 'overlay' }, [
    el('div', { class: 'panel modal' }, [
      el('h1', {}, [title]),
      el('div', { class: 'modal-body' }, body),
      el(
        'div',
        { class: 'modal-actions' },
        buttons.map((b) => {
          const tone = toneOf(b)
          return el(
            'button',
            {
              class: tone ? `btn ${tone}` : 'btn',
              onclick: (event) => b.onClick(event.currentTarget as HTMLButtonElement),
            },
            [b.label],
          )
        }),
      ),
    ]),
  ])
  document.body.append(overlay)
  open.add(overlay)
  return () => {
    overlay.remove()
    open.delete(overlay)
  }
}
