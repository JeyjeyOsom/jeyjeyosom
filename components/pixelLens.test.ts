import { describe, expect, it } from "vitest"
import {
  LENS_MARGIN,
  LENS_PUSH,
  LENS_RADIUS,
  LENS_SCALE,
  LENS_SLOTS,
  LENS_STRENGTH,
  LENS_TILE,
  LENS_TILES,
  LENS_WINDOW,
  encodeOffset,
  layoutTiles,
  lensPush,
  rasterize,
  type LensLayout,
} from "./pixelLens"

const gaps = (layout: LensLayout) => rasterize(layout).filter((p) => p === null).length

/** The map pixel at page point (x, y) */
function at(layout: LensLayout, x: number, y: number) {
  return rasterize(layout)[(y - layout.origin.y) * LENS_WINDOW + (x - layout.origin.x)]
}

describe("lensPush", () => {
  it("starts from nothing at the cursor and is back to nothing at the edge", () => {
    expect(lensPush(0)).toBe(0)
    expect(lensPush(LENS_RADIUS - 0.5)).toBeLessThan(0.01)
    expect(lensPush(LENS_RADIUS)).toBe(0)
    expect(lensPush(LENS_RADIUS * 2)).toBe(0)
  })

  it("grows away from the cursor, so the tiles there spread apart", () => {
    expect(lensPush(4)).toBeLessThan(lensPush(12))
    expect(lensPush(12)).toBeLessThan(lensPush(20))
  })

  it("peaks at LENS_PUSH × strength", () => {
    for (const strength of [LENS_STRENGTH.idle, LENS_STRENGTH.press]) {
      let peak = 0
      for (let r = 0; r < LENS_RADIUS; r += 0.05) peak = Math.max(peak, lensPush(r, strength))
      expect(peak).toBeCloseTo(LENS_PUSH * strength, 2)
    }
  })
})

describe("LENS_SLOTS", () => {
  it("holds every tile of the lens once, painted from the middle outward", () => {
    expect(LENS_SLOTS).toHaveLength(LENS_TILES * LENS_TILES)
    expect(new Set(LENS_SLOTS.map(({ i, j }) => `${i},${j}`)).size).toBe(LENS_SLOTS.length)
    const mid = (LENS_TILES - 1) / 2
    const d = LENS_SLOTS.map(({ i, j }) => Math.hypot(i - mid, j - mid))
    for (let k = 1; k < d.length; k++) expect(d[k]).toBeGreaterThanOrEqual(d[k - 1])
  })
})

describe("layoutTiles", () => {
  it("keeps the tiles on the page grid wherever the cursor is", () => {
    for (const [cx, cy] of [[0, 0], [10, 3], [100, 57], [641, 380], [7, 1000]]) {
      const { origin } = layoutTiles(cx, cy)
      expect(Math.abs(origin.x % LENS_TILE)).toBe(0)
      expect(Math.abs(origin.y % LENS_TILE)).toBe(0)
      // and the lens holds the whole push and its margin, all the way
      // around, but for where it stops at the viewport's top or left edge
      const room = LENS_RADIUS + LENS_MARGIN
      if (origin.x > 0) expect(cx - origin.x).toBeGreaterThanOrEqual(room)
      expect(origin.x + LENS_WINDOW - cx).toBeGreaterThan(room)
      if (origin.y > 0) expect(cy - origin.y).toBeGreaterThanOrEqual(room)
      expect(origin.y + LENS_WINDOW - cy).toBeGreaterThan(room)
    }
  })

  it("never hangs past the viewport's top or left edge", () => {
    // Chromium shows a backdrop-filter that does as shifted and mirrored
    for (const [cx, cy] of [[0, 0], [10, 3], [30, 25], [100, 57], [7, 1000], [900, 12]]) {
      const { origin } = layoutTiles(cx, cy)
      expect(origin.x).toBeGreaterThanOrEqual(0)
      expect(origin.y).toBeGreaterThanOrEqual(0)
    }
    expect(layoutTiles(30, 25).origin).toEqual({ x: 0, y: 0 })
    expect(layoutTiles(900, 25).origin.x).toBe(layoutTiles(900, 400).origin.x)
  })

  it("still pushes away from the cursor against the edge", () => {
    const cx = 30, cy = 25
    const { origin, tiles } = layoutTiles(cx, cy, LENS_STRENGTH.idle)
    let pushed = 0
    tiles.forEach((tile, k) => {
      const { i, j } = LENS_SLOTS[k]
      const dx = origin.x + i * LENS_TILE + LENS_TILE / 2 - cx
      const dy = origin.y + j * LENS_TILE + LENS_TILE / 2 - cy
      expect((tile.x - i * LENS_TILE) * dx).toBeGreaterThanOrEqual(0)
      expect((tile.y - j * LENS_TILE) * dy).toBeGreaterThanOrEqual(0)
      if (tile.back.x || tile.back.y) pushed++
    })
    expect(pushed).toBeGreaterThan(20)
  })

  it("moves the gaps, not the tiles, as the cursor moves a pixel", () => {
    const a = layoutTiles(300, 200)
    const b = layoutTiles(301, 200)
    expect(b.origin).toEqual(a.origin)
    // the same tiles, shoved differently, so the gaps land elsewhere
    expect(b.tiles).not.toEqual(a.tiles)
    const ma = rasterize(a).map((p) => p === null)
    const mb = rasterize(b).map((p) => p === null)
    expect(mb).not.toEqual(ma)
  })

  it("only ever shoves a tile away from the cursor, by whole px", () => {
    const cx = 413, cy = 229
    const { origin, tiles } = layoutTiles(cx, cy, LENS_STRENGTH.press)
    tiles.forEach((tile, k) => {
      const { i, j } = LENS_SLOTS[k]
      expect(Number.isInteger(tile.x) && Number.isInteger(tile.y)).toBe(true)
      const dx = origin.x + i * LENS_TILE + LENS_TILE / 2 - cx
      const dy = origin.y + j * LENS_TILE + LENS_TILE / 2 - cy
      expect((tile.x - i * LENS_TILE) * dx).toBeGreaterThanOrEqual(0)
      expect((tile.y - j * LENS_TILE) * dy).toBeGreaterThanOrEqual(0)
      expect(tile.back).toEqual({ x: i * LENS_TILE - tile.x || 0, y: j * LENS_TILE - tile.y || 0 })
    })
  })

  it("opens a gap right at the cursor", () => {
    // on a tile corner, the four tiles around it part
    const cx = 320, cy = 160
    const layout = layoutTiles(cx, cy)
    for (const [x, y] of [[cx, cy], [cx - 1, cy - 1], [cx - 1, cy], [cx, cy - 1]]) expect(at(layout, x, y)).toBeNull()
  })

  it("shows every tile whole and in one piece where it lands", () => {
    // each visible pixel samples the page from the tile it belongs to, moved
    // by exactly that tile's shove: tiles are cut and spread, never stretched
    const layout = layoutTiles(333, 251, LENS_STRENGTH.hover)
    const byTile = new Map(LENS_SLOTS.map(({ i, j }, k) => [`${i},${j}`, layout.tiles[k]]))
    rasterize(layout).forEach((back, p) => {
      if (!back) return
      const x = (p % LENS_WINDOW) + back.x
      const y = Math.floor(p / LENS_WINDOW) + back.y
      const tile = byTile.get(`${Math.floor(x / LENS_TILE)},${Math.floor(y / LENS_TILE)}`)
      expect(tile?.back).toEqual(back)
    })
  })

  it("never moves the lens's own border, wherever in a tile the cursor sits", () => {
    // so the lens meets the page outside it without a seam: nothing past the
    // radius and its margin is shoved or gapped
    const moved: string[] = []
    for (let cx = 320; cx < 320 + LENS_TILE; cx++) {
      for (let cy = 160; cy < 160 + LENS_TILE; cy++) {
        for (const strength of Object.values(LENS_STRENGTH)) {
          const layout = layoutTiles(cx, cy, strength)
          rasterize(layout).forEach((back, p) => {
            if (back && !back.x && !back.y) return
            const x = layout.origin.x + (p % LENS_WINDOW) + 0.5
            const y = layout.origin.y + Math.floor(p / LENS_WINDOW) + 0.5
            const d = Math.hypot(x - cx, y - cy)
            if (d >= LENS_RADIUS + LENS_MARGIN) moved.push(`cursor ${cx},${cy} ×${strength}: ${x},${y} at ${d.toFixed(1)}`)
          })
        }
      }
    }
    expect(moved).toEqual([])
  })

  it("spreads wider the harder it pushes, and not at all at zero", () => {
    const spread = (strength: number) => gaps(layoutTiles(320, 160, strength))
    expect(spread(0)).toBe(0)
    expect(spread(0.25)).toBeGreaterThan(0)
    expect(spread(LENS_STRENGTH.idle)).toBeGreaterThan(spread(0.25))
    expect(spread(LENS_STRENGTH.hover)).toBeGreaterThan(spread(LENS_STRENGTH.idle))
    expect(spread(LENS_STRENGTH.press)).toBeGreaterThan(spread(LENS_STRENGTH.hover))
  })
})

describe("encodeOffset", () => {
  it("encodes every shove the push can make, decodable to within a byte", () => {
    const max = Math.ceil(LENS_PUSH * LENS_STRENGTH.press)
    for (let v = -max; v <= max; v++) {
      const [r, g, b] = encodeOffset({ x: v, y: -v }).match(/\d+/g)!.map(Number)
      for (const c of [r, g]) {
        expect(c).toBeGreaterThan(0)
        expect(c).toBeLessThan(255)
      }
      expect(Math.abs(LENS_SCALE * (r / 255 - 0.5) - v)).toBeLessThanOrEqual(LENS_SCALE / 255)
      expect(Math.abs(LENS_SCALE * (g / 255 - 0.5) + v)).toBeLessThanOrEqual(LENS_SCALE / 255)
      expect(b).toBe(0)
    }
  })
})
