import { describe, expect, it } from "vitest"
import { FRAME_ALPHA, FRAMES, PX, pixelAt, spawnBurst, type Rect } from "./pixelBurst"

// A small seeded generator so every run lays the same burst
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const LINK: Rect = { left: 101.4, top: 50.6, width: 118, height: 17 }
const CARD: Rect = { left: 40, top: 900, width: 1120, height: 380 }

// The box a burst must clear: the rect plus the one-PX .pixel-border ring
function outsideBorder(rect: Rect, x: number, y: number) {
  const left = Math.round(rect.left) - PX
  const top = Math.round(rect.top) - PX
  const right = Math.round(rect.left) + Math.ceil(rect.width / PX) * PX + PX
  const bottom = Math.round(rect.top) + Math.ceil(rect.height / PX) * PX + PX
  return x + PX <= left || x >= right || y + PX <= top || y >= bottom
}

describe("spawnBurst", () => {
  it("starts every pixel clear of the element and its pixel border", () => {
    for (const rect of [LINK, CARD]) {
      for (const p of spawnBurst(rect, seeded(7))) {
        expect(outsideBorder(rect, p.x, p.y)).toBe(true)
      }
    }
  })

  it("keeps every pixel on the PX grid from the element's corner", () => {
    const left = Math.round(LINK.left)
    const top = Math.round(LINK.top)
    for (const p of spawnBurst(LINK, seeded(3))) {
      for (let frame = 0; frame < FRAMES; frame++) {
        const at = pixelAt(p, frame)
        if (!at) continue
        expect(Math.abs(at.x - left) % PX).toBe(0)
        expect(Math.abs(at.y - top) % PX).toBe(0)
      }
    }
  })

  it("only ever moves pixels away from the element", () => {
    const cx = CARD.left + CARD.width / 2
    const cy = CARD.top + CARD.height / 2
    for (const p of spawnBurst(CARD, seeded(11))) {
      let last = -Infinity
      for (let frame = 0; frame < p.life; frame++) {
        const at = pixelAt(p, frame)!
        const dist = Math.abs(at.x - cx) + Math.abs(at.y - cy)
        expect(dist).toBeGreaterThan(last)
        last = dist
      }
    }
  })

  it("rings all four sides and corners, even on a one-line link", () => {
    const pixels = spawnBurst(LINK, seeded(5))
    const dirs = new Set(pixels.map((p) => `${Math.sign(p.dx)},${Math.sign(p.dy)}`))
    expect(dirs).toEqual(new Set(["0,-1", "0,1", "-1,0", "1,0", "-1,-1", "1,-1", "-1,1", "1,1"]))
  })

  it("stays a sparse ring, from a link to a full-width card", () => {
    for (const rect of [LINK, CARD]) {
      const n = spawnBurst(rect, seeded(9)).length
      expect(n).toBeGreaterThanOrEqual(12)
      expect(n).toBeLessThanOrEqual(24)
    }
  })

  it("moves each pixel one grid step per frame", () => {
    for (const p of spawnBurst(CARD, seeded(13))) {
      expect(Math.abs(p.dx)).toBeLessThanOrEqual(1)
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(1)
    }
  })
})

describe("FRAME_ALPHA", () => {
  it("has a step for every frame, each fainter than the last", () => {
    expect(FRAME_ALPHA).toHaveLength(FRAMES)
    for (let f = 1; f < FRAMES; f++) expect(FRAME_ALPHA[f]).toBeLessThan(FRAME_ALPHA[f - 1])
  })
})

describe("pixelAt", () => {
  it("shows a pixel for its life, then never again", () => {
    const [p] = spawnBurst(LINK, seeded(1))
    for (let frame = 0; frame < p.life; frame++) expect(pixelAt(p, frame)).not.toBeNull()
    for (let frame = p.life; frame <= FRAMES + 2; frame++) expect(pixelAt(p, frame)).toBeNull()
    expect(p.life).toBeGreaterThanOrEqual(2)
    expect(p.life).toBeLessThanOrEqual(FRAMES)
  })
})
