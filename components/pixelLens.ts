// Pixel Lens (CONTEXT.md): the page around the Reticle cut into two-art-pixel
// tiles that spread apart from the cursor, with gaps opening between them.
// The tiles sit still on the page's own grid; only the push follows the
// cursor, so as it moves, every tile it passes is shoved aside and settles
// back, and the gaps travel with it a pixel at a time.
//
// This module lays the tiles out for one cursor position; components/
// PixelCursor.tsx paints that layout as an SVG filter on a backdrop-filter
// element. The filter's displacement map is one flood per tile: drawn where
// the tile lands, in a color that encodes how far back it came from, since
// feDisplacementMap reads each pixel from (x + s·(R − ½), y + s·(G − ½)).
// Where no tile lands, the map stays gap-colored (B set) and the filter
// fills that pixel with the gap color.
import { PX } from "./pixelBurst"

/** How far from the cursor the push reaches, in CSS px */
export const LENS_RADIUS = 64
/** The page breaks into tiles this many CSS px wide: two art pixels */
export const LENS_TILE = PX * 2
/**
 * Room the lens leaves past LENS_RADIUS: a shove of under a pixel near the
 * rim still rounds to one and can spill a little past it, and the lens's own
 * border must never move, or it would show a seam against the page outside
 */
export const LENS_MARGIN = PX
/** Tiles per side of the lens: enough to hold the push and its margin wherever in a tile the cursor sits */
export const LENS_TILES = Math.ceil((2 * (LENS_RADIUS + LENS_MARGIN) + LENS_TILE - 1) / LENS_TILE)
/** The lens's width and height in CSS px */
export const LENS_WINDOW = LENS_TILES * LENS_TILE
/** How far the push shoves a tile at its peak, at idle strength, in CSS px */
export const LENS_PUSH = 8
/**
 * Push strength: at rest, over a card, while the Reticle is locked onto
 * something clickable (closed, so its label reads clearly inside the frame),
 * and while pressed
 */
export const LENS_STRENGTH = { idle: 1, hover: 1.25, locked: 0, press: 1.75 } as const
/** The feDisplacementMap scale: room for the farthest shove at full press */
export const LENS_SCALE = 2 * Math.ceil(LENS_PUSH * LENS_STRENGTH.press) + 2
/** The Palette role the gaps are filled with, so they follow Dusk and Dawn */
export const LENS_GAP = "--dusk-950"
/** The map's color where no tile lands: no offset, gap flag (B) set */
export const GAP_COLOR = "rgb(128, 128, 255)"

// x·(1 − x²)² peaks at x = 1/√5; this scales that peak to 1
const PEAK = 1 / ((1 / Math.sqrt(5)) * (1 - 1 / 5) ** 2)

/**
 * How far outward a tile whose center sits r px from the cursor is shoved.
 * It grows from nothing at the cursor, so the tiles there spread evenly apart,
 * peaks at LENS_PUSH × strength, and eases back to nothing at LENS_RADIUS, so
 * the lens meets the page beyond it without a seam.
 */
export function lensPush(r: number, strength = 1): number {
  if (r <= 0 || r >= LENS_RADIUS) return 0
  const x = r / LENS_RADIUS
  return LENS_PUSH * strength * PEAK * x * (1 - x * x) ** 2
}

export interface Offset {
  x: number
  y: number
}

/** A tile's column and row in the lens */
export interface Slot {
  i: number
  j: number
}

/**
 * The order tiles are painted in, from the middle of the lens outward (where
 * the cursor always is, give or take half a tile). Where the push gathers
 * toward the rim and two tiles meet, the outer one, nearer its own place,
 * covers the inner. The filter keeps one flood per slot, in this order.
 */
export const LENS_SLOTS: readonly Slot[] = (() => {
  const mid = (LENS_TILES - 1) / 2
  const slots: Slot[] = []
  for (let j = 0; j < LENS_TILES; j++) for (let i = 0; i < LENS_TILES; i++) slots.push({ i, j })
  return slots.sort((a, b) => Math.hypot(a.i - mid, a.j - mid) - Math.hypot(b.i - mid, b.j - mid))
})()

/** A tile where it lands, in lens px, and the offset back to where it came from */
export interface PlacedTile {
  x: number
  y: number
  back: Offset
}

export interface LensLayout {
  /** The lens's top-left on the page: always on the tile grid */
  origin: Offset
  /** One per LENS_SLOTS entry, in the same order */
  tiles: PlacedTile[]
}

// Halves round away from the cursor, so the spread stays symmetric about it
// (and -0 comes out as 0)
const roundOut = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v)) || 0

/**
 * Lay the tiles out for a cursor at (cx, cy) on the page (document px, so
 * the tiles scroll with it). The lens snaps to the page's tile grid, so a
 * tile always covers the same patch of page; the push is measured from the
 * cursor itself, so moving it a pixel changes how far each tile is shoved.
 */
export function layoutTiles(cx: number, cy: number, strength = 1, edge: Offset = { x: 0, y: 0 }): LensLayout {
  // Never past the viewport's top or left edge (`edge`, where the viewport
  // starts in the coordinates given): Chromium crops the backdrop there and
  // lays the filter out from the cropped corner, so a lens hanging over
  // either edge shows the page shifted, and mirrored past the edge (over the
  // navbar, its labels vanished). Nothing past those edges is seen anyway, so
  // the lens stops at the first grid line inside them.
  const onGrid = (v: number) => Math.floor(v / LENS_TILE) * LENS_TILE
  const inside = (v: number) => Math.ceil(v / LENS_TILE) * LENS_TILE
  const origin = {
    x: Math.max(inside(edge.x), onGrid(cx - LENS_RADIUS - LENS_MARGIN)) || 0,
    y: Math.max(inside(edge.y), onGrid(cy - LENS_RADIUS - LENS_MARGIN)) || 0,
  }
  const tiles = LENS_SLOTS.map(({ i, j }) => {
    const dx = origin.x + i * LENS_TILE + LENS_TILE / 2 - cx
    const dy = origin.y + j * LENS_TILE + LENS_TILE / 2 - cy
    const r = Math.hypot(dx, dy)
    const push = lensPush(r, strength)
    const sx = push ? roundOut((dx / r) * push) : 0
    const sy = push ? roundOut((dy / r) * push) : 0
    return { x: i * LENS_TILE + sx, y: j * LENS_TILE + sy, back: { x: -sx || 0, y: -sy || 0 } }
  })
  return { origin, tiles }
}

/** A tile's flood color: its offset back, as R and G around ½ */
export function encodeOffset(back: Offset): string {
  const channel = (v: number) => Math.round((0.5 + v / LENS_SCALE) * 255)
  return `rgb(${channel(back.x)}, ${channel(back.y)}, 0)`
}

/**
 * The displacement map the filter builds from a layout, pixel by pixel:
 * each pixel's offset back, or null for a gap (for tests and debugging)
 */
export function rasterize(layout: LensLayout): (Offset | null)[] {
  const size = LENS_WINDOW
  const map: (Offset | null)[] = new Array(size * size).fill(null)
  for (const tile of layout.tiles) {
    for (let y = Math.max(0, tile.y); y < Math.min(size, tile.y + LENS_TILE); y++) {
      for (let x = Math.max(0, tile.x); x < Math.min(size, tile.x + LENS_TILE); x++) {
        map[y * size + x] = tile.back
      }
    }
  }
  return map
}
