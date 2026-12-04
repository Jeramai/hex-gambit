type Spot = { readonly x: number; readonly y: number }
type Span = { readonly gap: number; readonly mid: Spot }

export type PinchStep = {
  readonly factor: number
  readonly mid: Spot
  readonly dx: number
  readonly dy: number
}

/** Reports two-finger pinch steps on the element; `active` is true while two fingers are down. */
export const onPinch = (
  element: HTMLElement,
  step: (pinch: PinchStep) => void,
): { readonly active: () => boolean } => {
  const fingers = new Map<number, Spot>()
  let last: Span | undefined
  const measure = (): Span | undefined => {
    const [a, b] = [...fingers.values()]
    if (!a || !b) return undefined
    return {
      gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }
  element.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    last = fingers.size === 2 ? measure() : undefined
  })
  window.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = last && measure()
    if (!last || !now) return
    step({
      factor: now.gap / last.gap,
      mid: now.mid,
      dx: now.mid.x - last.mid.x,
      dy: now.mid.y - last.mid.y,
    })
    last = now
  })
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId)
    if (fingers.size < 2) last = undefined
  }
  window.addEventListener('pointerup', lift)
  window.addEventListener('pointercancel', lift)
  return { active: () => last !== undefined }
}
