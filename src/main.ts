import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource-variable/nunito'
import './ui/styles.css'
import { DUEL_SERVER, matchCodeFromUrl } from './duel/link'
import { Game } from './game'
import { applyThemeVars } from './ui/themeVars'

applyThemeVars(document.documentElement)

const canvas = document.querySelector<HTMLCanvasElement>('#stage')
const ui = document.querySelector<HTMLDivElement>('#ui')
if (!canvas || !ui) throw new Error('missing #stage or #ui')

const game = new Game(canvas, ui)
const code = matchCodeFromUrl()
if (code && DUEL_SERVER) game.joinDuel(code, { host: false, rulesOnStart: true })
else game.showTitle()
if (import.meta.env.DEV) Object.assign(window, { game })
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined)
}
