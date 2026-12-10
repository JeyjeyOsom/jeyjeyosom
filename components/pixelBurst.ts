// Pixel Burst (CONTEXT.md): the World's hover. When the pointer enters
// something interactive, a sparse ring of pixels breaks off its outline and
// steps outward on the 16-bit grid, fading as it goes. A quiet accent, not a
// firework: few pixels, short travel, gone in about a fifth of a second.
// This module is the geometry; components/PixelCursor.tsx draws it.

/** One art pixel at CSS scale (index.css --px) */
export const PX = 4
/** How long one frame of the burst holds, in ms: stepped, not smooth */
export const FRAME_MS = 70
/** Frames in a burst; every pixel is gone after the last */
export const FRAMES = 3
/** Opacity per frame: the ring fades in steps as it moves out */
export const FRAME_ALPHA = [0.7, 0.45, 0.2] as const

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export interface BurstPixel {
  /** Top-left at frame 0, in viewport CSS px */
  x: number
  y: number
  /** Grid steps per frame along each axis: the outward direction */
  dx: number
  dy: number
  /** Frames this pixel stays visible, 2..FRAMES */
  life: number
  /** Index into BURST_PALETTE */
  color: number
}

/** CSS custom properties the pixels are colored from: theme-aware tokens.
 *  Warm accents only; cream would flash white at Dusk and navy at Dawn. */
export const BURST_PALETTE = ["--gold-400", "--sunset-400"] as const

function pickColor(r: number): number {
  return r < 0.7 ? 0 : 1
}

/**
 * The pixels of one burst around `rect`. They start one art pixel outside
 * the outline, clear of any .pixel-border, which draws one PX outside the
 * box, and are snapped to the PX grid from the rect's (rounded) corner.
 */
export function spawnBurst(rect: Rect, rand: () => number = Math.random): BurstPixel[] {
  const left = Math.round(rect.left)
  const top = Math.round(rect.top)
  // The grid cells the box covers, rounded up so the ring always clears it
  const cols = Math.max(1, Math.ceil(rect.width / PX))
  const rows = Math.max(1, Math.ceil(rect.height / PX))
  const right = left + cols * PX
  const bottom = top + rows * PX

  // Space the pixels by the perimeter, so a burst stays near 20 pixels
  // whether it rings a one-line link or a full-width card
  const perimeter = 2 * (cols + rows) * PX
  const spacing = Math.min(160, Math.max(24, perimeter / 16))

  const pixels: BurstPixel[] = []
  const add = (x: number, y: number, dx: number, dy: number) => {
    pixels.push({
      x,
      y,
      dx,
      dy,
      life: 2 + Math.floor(rand() * (FRAMES - 1)),
      color: pickColor(rand()),
    })
  }

  // Cells along an edge of `len` grid cells, jittered by up to one cell
  const along = (len: number) => {
    const count = Math.max(1, Math.round((len * PX) / spacing))
    const cells: number[] = []
    for (let i = 0; i < count; i++) {
      const center = ((i + 0.5) * len) / count
      const cell = Math.floor(center + (rand() - 0.5) * 2)
      cells.push(Math.min(len - 1, Math.max(0, cell)))
    }
    return cells
  }

  for (const c of along(cols)) {
    add(left + c * PX, top - 2 * PX, 0, -1)
    add(left + c * PX, bottom + PX, 0, 1)
  }
  for (const r of along(rows)) {
    add(left - 2 * PX, top + r * PX, -1, 0)
    add(right + PX, top + r * PX, 1, 0)
  }
  // The corners fly out diagonally
  add(left - 2 * PX, top - 2 * PX, -1, -1)
  add(right + PX, top - 2 * PX, 1, -1)
  add(left - 2 * PX, bottom + PX, -1, 1)
  add(right + PX, bottom + PX, 1, 1)

  return pixels
}

/** Where a pixel is drawn at `frame`, or null once it has gone out */
export function pixelAt(pixel: BurstPixel, frame: number): { x: number; y: number } | null {
  if (frame < 0 || frame >= pixel.life) return null
  return { x: pixel.x + pixel.dx * frame * PX, y: pixel.y + pixel.dy * frame * PX }
}
