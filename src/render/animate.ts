type Tween = { start: number; duration: number; step: (k: number) => void; done: () => void }

const tweens = new Set<Tween>()

export const tween = (duration: number, step: (k: number) => void): Promise<void> =>
  new Promise((resolve) => {
    tweens.add({ start: performance.now(), duration, step, done: resolve })
  })

export const wait = (ms: number): Promise<void> => tween(ms, () => {})

export const tickTweens = (now: number): void => {
  for (const t of tweens) {
    const k = Math.min(1, (now - t.start) / t.duration)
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
