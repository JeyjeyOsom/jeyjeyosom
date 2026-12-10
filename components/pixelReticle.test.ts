import { describe, expect, it } from "vitest"
import { PX } from "./pixelBurst"
import { RETICLE_HALF, SPREAD_HOVER, SPREAD_PRESS, followStep, reticlePixels } from "./pixelReticle"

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
