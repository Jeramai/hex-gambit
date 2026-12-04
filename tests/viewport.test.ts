import { describe, expect, it } from 'vitest'
import {
  clampView,
  type Frame,
  focusView,
  frustumOf,
  fullView,
  panView,
  revealView,
  zoomAround,
} from '../src/render/viewport'

const frame: Frame = {
  board: { left: -10, right: 10, bottom: -10, top: 10 },
  room: { x: 0, y: 100, w: 200, h: 400 },
  base: 10,
  maxZoom: 2.4,
  slack: 2,
  slackZoom: 2,
}
const tight: Frame = { ...frame, slack: 0 }

describe('viewport', () => {
  it('shows the whole board centered in the room at zoom 1', () => {
    const f = frustumOf(fullView(frame), frame, { w: 200, h: 600 })
    expect(f.left).toBe(-10)
    expect(f.right).toBe(10)
    expect(f.top).toBe(30)
  })

  it('keeps the view inside the board plus the slack when zoomed', () => {
    const v = clampView({ zoom: 2, cx: 100, cy: -100 }, frame)
    expect(v.cx).toBe(7)
    expect(v.zoom).toBe(2)
    expect(clampView({ zoom: 2, cx: 100, cy: 0 }, tight).cx).toBe(5)
  })

  it('grows the slack from none at the full board to all of it at the slack zoom', () => {
    expect(clampView({ zoom: 1, cx: 100, cy: 0 }, frame).cx).toBe(0)
    expect(clampView({ zoom: 1.5, cx: 100, cy: 0 }, frame).cx).toBeCloseTo(10 - 10 / 1.5 + 1)
  })

  it('clamps the zoom between the full board and the maximum', () => {
    expect(clampView({ zoom: 0.5, cx: 0, cy: 0 }, frame).zoom).toBe(1)
    expect(clampView({ zoom: 9, cx: 0, cy: 0 }, frame).zoom).toBe(2.4)
  })

  it('zooms around the finger so the board point under it stays put', () => {
    const v = zoomAround(fullView(frame), 2, { x: 150, y: 300 }, frame)
    expect(v.zoom).toBe(2)
    expect(v.cx).toBeCloseTo(2.5)
  })

  it('pans by screen pixels and stops at the board edge', () => {
    const zoomed = { zoom: 2, cx: 0, cy: 0 }
    expect(panView(zoomed, -20, 0, frame).cx).toBeCloseTo(1)
    expect(panView(zoomed, -1000, 0, frame).cx).toBe(7)
    expect(panView(zoomed, -1000, 0, tight).cx).toBe(5)
  })

  it('frames a small target with the cap and a wide target with the floor', () => {
    const small = { left: 2, right: 3, bottom: 2, top: 3 }
    const wide = { left: -10, right: 10, bottom: -2, top: 2 }
    expect(focusView(small, frame, 1.35, 1.8).zoom).toBe(1.8)
    expect(focusView(wide, frame, 1.35, 1.8).zoom).toBe(1.35)
  })

  it('moves only as far as needed to show a target', () => {
    const v = { zoom: 2, cx: 0, cy: 0 }
    expect(revealView(v, { left: 0, right: 1, bottom: 0, top: 1 }, frame)).toEqual(v)
    expect(revealView(v, { left: 6, right: 7, bottom: 0, top: 1 }, tight).cx).toBe(2)
  })
})
