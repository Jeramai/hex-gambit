import { el } from './dom'

type Button = {
  label: string
  primary?: boolean
  duel?: boolean
  onClick: (button: HTMLButtonElement) => void
}

const buttonClass = (b: Button): string => {
  if (b.duel) return 'btn duel'
  return b.primary ? 'btn primary' : 'btn'
}

export const showOverlay = (
  title: string,
  body: (Node | string)[],
  buttons: Button[],
): (() => void) => {
  const overlay = el('div', { class: 'overlay' }, [
    el('div', { class: 'panel modal' }, [
      el('h1', {}, [title]),
      el('div', { class: 'modal-body' }, body),
      el(
        'div',
        { class: 'modal-actions' },
        buttons.map((b) =>
          el(
            'button',
            {
              class: buttonClass(b),
              onclick: (event) => b.onClick(event.currentTarget as HTMLButtonElement),
            },
            [b.label],
          ),
        ),
      ),
    ]),
  ])
  document.body.append(overlay)
  return () => overlay.remove()
}
