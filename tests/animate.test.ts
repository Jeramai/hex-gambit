import { describe, expect, it } from 'vitest'
import { holdTweens, tickTweens, tween } from '../src/render/animate'

describe('tween clock', () => {
  it('freezes tweens during a hold and resumes without a jump', () => {
    const start = performance.now() + 1000
    tickTweens(start)
    const seen: number[] = []
    void tween(100, (k) => seen.push(k))
    holdTweens(50)
    tickTweens(start + 40)
    tickTweens(start + 100)
    expect(seen).toEqual([0, 0.6])
  })

  it('finishes a zero-length tween on the next tick', async () => {
    let done = false
    const finished = tween(0, () => {}).then(() => {
      done = true
    })
    tickTweens(performance.now() + 5000)
    await finished
    expect(done).toBe(true)
  })
})
