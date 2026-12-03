type Tween = { start: number; duration: number; step: (k: number) => void; done: () => void }

const tweens = new Set<Tween>()
let clock = performance.now()
let lastTick = clock
let heldUntil = 0

export const tween = (duration: number, step: (k: number) => void): Promise<void> =>
  new Promise((resolve) => {
    tweens.add({ start: clock, duration, step, done: resolve })
  })

export const holdTweens = (ms: number): void => {
  heldUntil = Math.max(heldUntil, lastTick + ms)
}

export const wait = (ms: number): Promise<void> => tween(ms, () => {})

export const tickTweens = (now: number): void => {
  if (now >= heldUntil) clock += Math.max(0, now - lastTick)
  lastTick = now
  for (const t of tweens) {
    const k = t.duration > 0 ? Math.min(1, (clock - t.start) / t.duration) : 1
    t.step(k)
    if (k >= 1) {
      tweens.delete(t)
      t.done()
    }
  }
}

export const easeOutBack = (k: number): number => {
  const c = 1.70158
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2
}

export const easeInOut = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
