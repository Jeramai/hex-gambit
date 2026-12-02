export type DragSession = {
  readonly move: (event: PointerEvent) => void
  readonly end: (event: PointerEvent) => void
}

const THRESHOLD = 6

const swallowNextClick = (): void => {
  const stop = (event: MouseEvent) => {
    event.stopPropagation()
    event.preventDefault()
  }
  window.addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
}

export const onDrag = (
  element: HTMLElement,
  begin: (down: PointerEvent) => DragSession | undefined,
): void => {
  element.addEventListener('pointerdown', (down) => {
    if (down.button !== 0) return
    let session: DragSession | undefined
    let started = false
    const move = (event: PointerEvent) => {
      if (event.pointerId !== down.pointerId) return
      if (!started) {
        const distance = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY)
        if (distance < THRESHOLD) return
        started = true
        session = begin(down)
      }
      session?.move(event)
    }
    const stop = (event: PointerEvent) => {
      if (event.pointerId !== down.pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      if (!session) return
      swallowNextClick()
      session.end(event)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  })
}
