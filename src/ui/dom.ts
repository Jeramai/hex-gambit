type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: (Node | string | null | undefined)[] = [],
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue
    if (typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value)
    else if (key === 'class') node.className = String(value)
    else if (key === 'style') node.setAttribute('style', String(value))
    else node.setAttribute(key, value === true ? '' : String(value))
  }
  for (const child of children) if (child !== null && child !== undefined) node.append(child)
  return node
}

export const floatText = (x: number, y: number, text: string, className: string): void => {
  const node = el('div', { class: `float ${className}`, style: `left:${x}px;top:${y}px` }, [text])
  document.body.append(node)
  node.addEventListener('animationend', () => node.remove())
}
