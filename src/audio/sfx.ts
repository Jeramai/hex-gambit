type Wave = OscillatorType

type Tone = {
  readonly freq: number
  readonly to?: number
  readonly dur: number
  readonly wave?: Wave
  readonly gain?: number
  readonly at?: number
}

const MUTE_KEY = 'hex-gambit.muted'
const MASTER = 0.22

const readMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

class Sfx {
  private ctx: AudioContext | undefined
  private master: GainNode | undefined
  private noise: AudioBuffer | undefined
  muted = readMuted()

  constructor() {
    const unlock = () => this.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
    } catch {
      // Blocked storage: the choice lasts for this visit only.
    }
  }

  drop(): void {
    this.tones([
      { freq: 220, to: 110, dur: 0.12, wave: 'triangle', gain: 0.9 },
      { freq: 660, dur: 0.05, wave: 'square', gain: 0.15, at: 0.02 },
    ])
  }

  move(enemy: boolean): void {
    const base = enemy ? 180 : 300
    this.tones([{ freq: base, to: base * 1.5, dur: 0.09, wave: 'triangle', gain: 0.6 }])
  }

  capture(power: number): void {
    const p = Math.min(1, power)
    this.burst(0.18 + p * 0.2, 0.5 + p * 0.5)
    this.tones([
      { freq: 160, to: 50, dur: 0.25 + p * 0.15, wave: 'square', gain: 0.5 + p * 0.4 },
      { freq: 520 + p * 300, to: 260, dur: 0.12, wave: 'sawtooth', gain: 0.2 },
    ])
  }

  tick(step: number): void {
    const freq = 520 * 2 ** (Math.min(step, 12) / 12)
    this.tones([{ freq, dur: 0.06, wave: 'square', gain: 0.25 }])
  }

  score(): void {
    this.tones([{ freq: 400, to: 1200, dur: 0.35, wave: 'triangle', gain: 0.35 }])
  }

  select(): void {
    this.tones([{ freq: 880, dur: 0.04, wave: 'square', gain: 0.15 }])
  }

  deny(): void {
    this.tones([
      { freq: 140, dur: 0.07, wave: 'square', gain: 0.35 },
      { freq: 110, dur: 0.09, wave: 'square', gain: 0.35, at: 0.08 },
    ])
  }

  turn(): void {
    this.tones([
      { freq: 523, dur: 0.08, wave: 'triangle', gain: 0.4 },
      { freq: 784, dur: 0.12, wave: 'triangle', gain: 0.4, at: 0.08 },
    ])
  }

  check(): void {
    this.tones(
      [0, 0.16, 0.32].map((at) => ({
        freq: 880,
        to: 620,
        dur: 0.12,
        wave: 'sawtooth',
        gain: 0.3,
        at,
      })),
    )
  }

  buy(): void {
    this.tones([
      { freq: 988, dur: 0.06, wave: 'square', gain: 0.25 },
      { freq: 1319, dur: 0.14, wave: 'square', gain: 0.25, at: 0.06 },
    ])
  }

  win(): void {
    this.tones(
      [523, 659, 784, 1047].map((freq, i) => ({
        freq,
        dur: i === 3 ? 0.45 : 0.12,
        wave: 'triangle',
        gain: 0.45,
        at: i * 0.11,
      })),
    )
  }

  lose(): void {
    this.tones(
      [392, 330, 262, 196].map((freq, i) => ({
        freq,
        to: freq * 0.97,
        dur: i === 3 ? 0.6 : 0.16,
        wave: 'triangle',
        gain: 0.45,
        at: i * 0.17,
      })),
    )
  }

  private unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    try {
      this.ctx = new AudioContext()
    } catch {
      return
    }
    this.master = this.ctx.createGain()
    this.master.gain.value = MASTER
    this.master.connect(this.ctx.destination)
    const length = Math.floor(this.ctx.sampleRate * 0.5)
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  }

  private ready(): { ctx: AudioContext; out: GainNode } | undefined {
    const { ctx, master } = this
    if (this.muted || !ctx || !master) return undefined
    if (ctx.state === 'suspended') void ctx.resume()
    return { ctx, out: master }
  }

  private tones(tones: readonly Tone[]): void {
    const live = this.ready()
    if (!live) return
    const { ctx, out } = live
    for (const tone of tones) {
      const start = ctx.currentTime + (tone.at ?? 0)
      const end = start + tone.dur
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = tone.wave ?? 'sine'
      osc.frequency.setValueAtTime(tone.freq, start)
      if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, end)
      env.gain.setValueAtTime(0.0001, start)
      env.gain.exponentialRampToValueAtTime(tone.gain ?? 0.5, start + 0.008)
      env.gain.exponentialRampToValueAtTime(0.0001, end)
      osc.connect(env).connect(out)
      osc.start(start)
      osc.stop(end + 0.02)
    }
  }

  private burst(dur: number, gain: number): void {
    const live = this.ready()
    if (!live || !this.noise) return
    const { ctx, out } = live
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(3000, ctx.currentTime)
    filter.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + dur)
    const env = ctx.createGain()
    env.gain.setValueAtTime(gain, ctx.currentTime)
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur)
    source.connect(filter).connect(env).connect(out)
    source.start()
    source.stop(ctx.currentTime + dur)
  }
}

export const sfx = new Sfx()
