import { css, SWATCH } from '../theme'

export const applyThemeVars = (root: HTMLElement): void => {
  for (const [name, color] of Object.entries(SWATCH))
    root.style.setProperty(`--${name}`, css(color))
}
