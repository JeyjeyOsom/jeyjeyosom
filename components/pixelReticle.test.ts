import { describe, expect, it } from "vitest"
import { PX } from "./pixelBurst"
import {
  LOCK_MAX,
  LOCK_PAD,
  RETICLE_HALF,
  SPREAD_HOVER,
  SPREAD_PRESS,
  canLock,
  followStep,
  frameBox,
  framePixels,
  frameStep,
  landed,
  lockBox,
  restingAt,
  reticleBox,
  reticlePixels,
  springStep,
  type Box,
} from "./pixelReticle"

function bounds(pixels: { x: number; y: number }[]) {
  const xs = pixels.map((p) => p.x)
  const ys = pixels.map((p) => p.y)
  return { left: Math.min(...xs), right: Math.max(...xs) + PX, top: Math.min(...ys), bottom: Math.max(...ys) + PX }
}

describe("reticlePixels", () => {
  it("draws four three-pixel corners, all distinct", () => {
    const pixels = reticlePixels(200, 120)
    expect(pixels).toHaveLength(12)
    expect(new Set(pixels.map((p) => `${p.x},${p.y}`)).size).toBe(12)
  })

  it("centers on the pointer, snapped to the PX grid", () => {
    const pixels = reticlePixels(201.3, 118.6)
    const b = bounds(pixels)
    expect((b.left + b.right) / 2).toBe(200)
    expect((b.top + b.bottom) / 2).toBe(120)
    for (const p of pixels) {
      expect(p.x % PX).toBe(0)
      expect(p.y % PX).toBe(0)
    }
  })

  it("leaves the middle open around the pointer", () => {
    for (const p of reticlePixels(200, 120)) {
      const inside = p.x > 200 - (RETICLE_HALF - 1) * PX && p.x < 200 + (RETICLE_HALF - 2) * PX
      const insideY = p.y > 120 - (RETICLE_HALF - 1) * PX && p.y < 120 + (RETICLE_HALF - 2) * PX
      expect(inside && insideY).toBe(false)
    }
  })

  it("spreads over clickable things and pinches while pressed", () => {
    const size = (spread: number) => {
      const b = bounds(reticlePixels(200, 120, spread))
      return b.right - b.left
    }
    expect(size(0)).toBe(2 * RETICLE_HALF * PX)
    expect(size(SPREAD_HOVER)).toBe(size(0) + 2 * SPREAD_HOVER * PX)
    expect(size(SPREAD_PRESS)).toBe(size(0) + 2 * SPREAD_PRESS * PX)
  })
})

describe("followStep", () => {
  it("trails the pointer and lands on it exactly", () => {
    let at = { x: 0, y: 0 }
    const to = { x: 300, y: -120 }
    let frames = 0
    while ((at.x !== to.x || at.y !== to.y) && frames < 200) {
      const next = followStep(at, to, 1000 / 60)
      expect(Math.abs(to.x - next.x)).toBeLessThan(Math.abs(to.x - at.x) + 1e-9)
      at = next
      frames++
    }
    expect(at).toEqual(to)
    // A step behind, not a crawl: settled within about a quarter second
    expect(frames).toBeGreaterThan(3)
    expect(frames).toBeLessThan(20)
  })

  it("covers the same ground per second at 60 Hz and at 120 Hz", () => {
    const to = { x: 100, y: 0 }
    const at60 = followStep({ x: 0, y: 0 }, to, 1000 / 60)
    let at120 = { x: 0, y: 0 }
    for (let i = 0; i < 2; i++) at120 = followStep(at120, to, 1000 / 120)
    expect(at120.x).toBeCloseTo(at60.x, 6)
  })
})

// A Press Start sized link, off the PX grid
const LINK = { left: 101.4, top: 50.6, width: 118, height: 17 }

describe("Target Lock", () => {
  it("frames the target with LOCK_PAD art pixels of room, on the PX grid", () => {
    const box = lockBox(LINK)
    for (const edge of [box.left, box.top, box.right, box.bottom]) expect(edge % PX).toBe(0)
    expect(LINK.left - box.left).toBeGreaterThanOrEqual(LOCK_PAD * PX)
    expect(LINK.left - box.left).toBeLessThan((LOCK_PAD + 1) * PX)
    expect(box.top).toBeLessThanOrEqual(LINK.top - LOCK_PAD * PX)
    expect(box.right).toBeGreaterThanOrEqual(LINK.left + LINK.width + LOCK_PAD * PX)
    expect(box.bottom).toBeGreaterThanOrEqual(LINK.top + LINK.height + LOCK_PAD * PX)
  })

  it("pinches in one art pixel per side while pressed", () => {
    const open = lockBox(LINK)
    const shut = lockBox(LINK, true)
    expect(shut.left - open.left).toBe(PX)
    expect(open.right - shut.right).toBe(PX)
    expect(shut.top - open.top).toBe(PX)
    expect(open.bottom - shut.bottom).toBe(PX)
  })

  it("locks onto buttons and links, not onto anything page-sized", () => {
    expect(canLock(LINK)).toBe(true)
    expect(canLock({ left: 0, top: 0, width: 280, height: 206 })).toBe(true)
    expect(canLock({ left: 0, top: 0, width: LOCK_MAX.width + 1, height: 40 })).toBe(false)
    expect(canLock({ left: 0, top: 0, width: 0, height: 0 })).toBe(false)
  })
})

describe("framePixels", () => {
  it("puts a three-pixel corner inside each corner of the box", () => {
    const box = lockBox(LINK)
    const pixels = framePixels(box)
    expect(pixels).toHaveLength(12)
    expect(new Set(pixels.map((p) => `${p.x},${p.y}`)).size).toBe(12)
    expect(bounds(pixels)).toEqual(box)
  })

  it("is the free reticle's shape around the pointer", () => {
    expect(framePixels(reticleBox(201.3, 118.6))).toEqual(reticlePixels(201.3, 118.6))
  })

  it("keeps its corners apart when squeezed", () => {
    const pixels = framePixels({ left: 100, top: 100, right: 102, bottom: 101 })
    expect(new Set(pixels.map((p) => `${p.x},${p.y}`)).size).toBe(12)
    for (const p of pixels) {
      expect(p.x % PX).toBe(0)
      expect(p.y % PX).toBe(0)
    }
  })
})

describe("springStep", () => {
  const swing = (from: Box, to: Box, dtMs: number) => {
    let frame = restingAt(from)
    let frames = 0
    let widest = 0
    while (!landed(frame, to) && frames < 1000) {
      frame = frameStep(frame, to, dtMs)
      const box = frameBox(frame)
      widest = Math.max(widest, box.right - box.left)
      frames++
    }
    return { frame, ms: frames * dtMs, widest }
  }
  const FROM = reticleBox(160, 60)
  const TO = lockBox(LINK)

  it("swings out to the target, overshoots a little, and lands on it exactly", () => {
    const { frame, ms, widest } = swing(FROM, TO, 1000 / 60)
    expect(frameBox(frame)).toEqual(TO)
    // a quick, springy lock: overshoots by an art pixel or two, no more
    const width = TO.right - TO.left
    expect(widest).toBeGreaterThan(width + PX / 2)
    expect(widest).toBeLessThan(width + 4 * PX)
    expect(ms).toBeLessThan(500)
  })

  it("swings the same at 60 Hz and at 120 Hz", () => {
    let a = { x: 0, v: 0 }
    let b = { x: 0, v: 0 }
    for (let t = 0; t < 6; t++) a = springStep(a, 100, 1000 / 60)
    for (let t = 0; t < 12; t++) b = springStep(b, 100, 1000 / 120)
    expect(b.x).toBeCloseTo(a.x, 6)
    expect(b.v).toBeCloseTo(a.v, 6)
  })

  it("stays put once landed", () => {
    expect(springStep({ x: 40, v: 0 }, 40, 16)).toEqual({ x: 40, v: 0 })
  })
})
