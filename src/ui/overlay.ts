import { el } from './dom'

type Button = { label: string; primary?: boolean; onClick: () => void }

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
          el('button', { class: `btn${b.primary ? ' primary' : ''}`, onclick: () => b.onClick() }, [
            b.label,
          ]),
        ),
      ),
    ]),
  ])
  document.body.append(overlay)
  return () => overlay.remove()
}
