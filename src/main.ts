import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource-variable/nunito'
import './ui/styles.css'
import { Game } from './game'
import { applyThemeVars } from './ui/themeVars'

applyThemeVars(document.documentElement)

const canvas = document.querySelector<HTMLCanvasElement>('#stage')
const ui = document.querySelector<HTMLDivElement>('#ui')
if (!canvas || !ui) throw new Error('missing #stage or #ui')

const game = new Game(canvas, ui)
game.showTitle()
if (import.meta.env.DEV) Object.assign(window, { game })
