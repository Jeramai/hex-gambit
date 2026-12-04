export type Point = { readonly x: number; readonly y: number }
export type Box = {
  readonly left: number
  readonly right: number
  readonly bottom: number
  readonly top: number
}
/** The free screen area in CSS pixels, y down. */
export type Room = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}
/** Zoom is relative to the scale that fits the whole board; the center is in view units, y up. */
export type View = { readonly zoom: number; readonly cx: number; readonly cy: number }
export type Frame = {
  readonly board: Box
  readonly room: Room
  readonly base: number
  readonly maxZoom: number
  /** How far past the board edge a zoomed view may pan, in view units. */
  readonly slack: number
  /** The zoom at which the full slack applies; it grows from zero at zoom 1. */
  readonly slackZoom: number
}
export type Frustum = {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export const boxOf = (points: readonly Point[], pad = 0): Box => {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return {
    left: Math.min(...xs) - pad,
    right: Math.max(...xs) + pad,
    bottom: Math.min(...ys) - pad,
    top: Math.max(...ys) + pad,
  }
}

export const fitScale = (box: Box, room: Room): number =>
  Math.min(room.w / (box.right - box.left), room.h / (box.top - box.bottom))

const centerOf = (box: Box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 })

const roomCenter = (room: Room) => ({ x: room.x + room.w / 2, y: room.y + room.h / 2 })

const span = (frame: Frame, zoom: number) => {
  const scale = frame.base * zoom
  return { scale, hw: frame.room.w / 2 / scale, hh: frame.room.h / 2 / scale }
}

const clampAxis = (center: number, low: number, high: number, half: number, slack: number) => {
  const a = low + half
  const b = high - half
  return clamp(center, Math.min(a, b) - slack, Math.max(a, b) + slack)
}

export const clampView = (view: View, frame: Frame): View => {
  const zoom = clamp(view.zoom, 1, frame.maxZoom)
  const { hw, hh } = span(frame, zoom)
  const { board } = frame
  const slack = frame.slack * clamp((zoom - 1) / (frame.slackZoom - 1), 0, 1)
  return {
    zoom,
    cx: clampAxis(view.cx, board.left, board.right, hw, slack),
    cy: clampAxis(view.cy, board.bottom, board.top, hh, slack),
  }
}

export const fullView = (frame: Frame): View => {
  const c = centerOf(frame.board)
  return { zoom: 1, cx: c.x, cy: c.y }
}

export const focusView = (target: Box, frame: Frame, floor: number, cap: number): View => {
  const c = centerOf(target)
  const zoom = clamp(fitScale(target, frame.room) / frame.base, floor, cap)
  return clampView({ zoom, cx: c.x, cy: c.y }, frame)
}

/** Moves the view as little as it can so the target is on screen. */
export const revealView = (view: View, target: Box, frame: Frame): View => {
  const { hw, hh } = span(frame, view.zoom)
  const shift = (center: number, half: number, low: number, high: number) => {
    if (high - low >= 2 * half) return (low + high) / 2
    if (low < center - half) return low + half
    if (high > center + half) return high - half
    return center
  }
  return clampView(
    {
      zoom: view.zoom,
      cx: shift(view.cx, hw, target.left, target.right),
      cy: shift(view.cy, hh, target.bottom, target.top),
    },
    frame,
  )
}

/** Zooms by a factor and keeps the board point under the finger in place. */
export const zoomAround = (view: View, factor: number, at: Point, frame: Frame): View => {
  const c = roomCenter(frame.room)
  const before = span(frame, view.zoom).scale
  const zoom = clamp(view.zoom * factor, 1, frame.maxZoom)
  const after = span(frame, zoom).scale
  const vx = view.cx + (at.x - c.x) / before
  const vy = view.cy - (at.y - c.y) / before
  return clampView({ zoom, cx: vx - (at.x - c.x) / after, cy: vy + (at.y - c.y) / after }, frame)
}

export const panView = (view: View, dx: number, dy: number, frame: Frame): View => {
  const { scale } = span(frame, view.zoom)
  return clampView({ zoom: view.zoom, cx: view.cx - dx / scale, cy: view.cy + dy / scale }, frame)
}

export const easeView = (from: View, to: View, k: number): View => ({
  zoom: from.zoom * (to.zoom / from.zoom) ** k,
  cx: from.cx + (to.cx - from.cx) * k,
  cy: from.cy + (to.cy - from.cy) * k,
})

export const frustumOf = (view: View, frame: Frame, screen: { w: number; h: number }): Frustum => {
  const c = roomCenter(frame.room)
  const { scale } = span(frame, view.zoom)
  const left = view.cx - c.x / scale
  const top = view.cy + c.y / scale
  return { left, right: left + screen.w / scale, top, bottom: top - screen.h / scale }
}
