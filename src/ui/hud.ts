import { sfx } from '../audio/sfx'
import { tween } from '../render/animate'
import { relicById } from '../rules/relics'
import type { Run } from '../rules/run'
import type { ScoreLine } from '../rules/score'
import type { CapturesPanel } from './captures'
import { el } from './dom'

export class Hud {
  private readonly roundName = el('div', { class: 'round-name' })
  private readonly bossText = el('div', { class: 'boss-text' })
  private readonly target = el('div', { class: 'target', 'data-coach': 'target' })
  private readonly score = el('div', { class: 'score' })
  private readonly spark = el('div', { class: 'spark', 'data-coach': 'spark' }, ['0'])
  private readonly flame = el('div', { class: 'flame', 'data-coach': 'flame' }, ['0'])
  private readonly tally = el('ul', { class: 'tally' })
  private readonly moves = el('b')
  private readonly embers = el('b')
  private readonly relics = el('div', { class: 'relics' })
  private readonly stats: HTMLElement
  private readonly scorePanel: HTMLElement
  readonly node: HTMLElement
  private shownScore = 0

  constructor(
    root: HTMLElement,
    private readonly captures: CapturesPanel,
  ) {
    this.stats = el('section', { class: 'panel stats' }, [
      el('div', { 'data-coach': 'moves' }, [el('span', { class: 'label' }, ['Moves']), this.moves]),
      el('div', {}, [el('span', { class: 'label' }, ['Embers']), this.embers]),
    ])
    this.scorePanel = el('section', { class: 'panel score-panel' }, [
      el('div', { class: 'label' }, ['Score']),
      this.score,
      el('div', { class: 'formula' }, [
        this.spark,
        el('span', { class: 'times' }, ['x']),
        this.flame,
      ]),
      this.tally,
    ])
    this.node = el('aside', { class: 'hud' }, [
      el('section', { class: 'panel round' }, [this.roundName, this.bossText, this.target]),
      this.scorePanel,
      this.stats,
      captures.node,
    ])
    root.append(this.node, this.relics)
  }

  update(run: Run, score: number, duel: boolean): void {
    const boss = run.label ? undefined : run.round.boss
    this.stats.hidden = duel
    this.scorePanel.hidden = duel
    this.captures.node.hidden = !duel
    this.roundName.textContent = run.label ?? run.round.name
    this.bossText.textContent = boss?.text ?? ''
    this.bossText.hidden = !boss
    this.target.textContent = duel ? 'Checkmate' : 'Take the king'
    this.target.hidden = !run.board.some((p) => p.side === 'enemy' && p.kind === 'king')
    this.setScore(score)
    this.moves.textContent = String(run.movesLeft)
    this.embers.textContent = String(run.embers)
    this.relics.replaceChildren(
      ...run.relics.map((id) => {
        const relic = relicById(id)
        return el('div', { class: 'relic', title: relic.text, style: `--relic:${relic.color}` }, [
          el('i'),
          el('span', {}, [relic.name]),
        ])
      }),
    )
  }

  async tallyLines(lines: readonly ScoreLine[]): Promise<void> {
    let spark = 0
    let flame = 1
    let step = 0
    this.tally.replaceChildren()
    for (const line of lines) {
      sfx.tick(step++)
      if (line.spark !== undefined) spark += line.spark
      if (line.flame !== undefined) flame += line.flame
      if (line.times !== undefined) flame *= line.times
      this.spark.textContent = String(spark)
      this.flame.textContent = String(flame)
      this.tally.append(
        el('li', { style: line.color ? `--line:${line.color}` : undefined }, [
          el('span', {}, [line.label]),
          el('b', { class: lineClass(line) }, [lineValue(line)]),
        ]),
      )
      for (const node of [this.spark, this.flame]) node.classList.remove('bump')
      void this.spark.offsetWidth
      ;(line.spark !== undefined ? this.spark : this.flame).classList.add('bump')
      await tween(260, () => {})
    }
  }

  async countTo(score: number): Promise<void> {
    const from = this.shownScore
    this.score.classList.add('is-hot')
    sfx.score()
    await tween(420, (k) => this.setScore(Math.round(from + (score - from) * k)))
    this.score.classList.remove('is-hot')
  }

  clearTally(): void {
    this.spark.textContent = '0'
    this.flame.textContent = '0'
    this.tally.replaceChildren()
  }

  private setScore(value: number): void {
    this.shownScore = value
    this.score.textContent = String(value)
  }
}

const lineClass = (line: ScoreLine): string => (line.spark !== undefined ? 'is-spark' : 'is-flame')

const lineValue = (line: ScoreLine): string => {
  if (line.spark !== undefined) return `+${line.spark}`
  if (line.times !== undefined) return `x${line.times}`
  return `+${line.flame ?? 0}`
}
