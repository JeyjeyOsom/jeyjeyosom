// Reticle (CONTEXT.md): four pixel corner brackets that follow the mouse
// around the World a step behind it, spread one art pixel over anything
// clickable and pinch in while pressed. This module is the geometry;
// components/PixelCursor.tsx draws it.
import { PX } from "./pixelBurst"

/** Art pixels from the reticle's center to each corner, at rest */
export const RETICLE_HALF = 4
/** Spread in art pixels: over something clickable, and while pressed */
export const SPREAD_HOVER = 1
export const SPREAD_PRESS = -1
/** Opacity at rest and over something clickable: an accent, not a cursor */
export const RETICLE_ALPHA = { idle: 0.45, active: 0.8 } as const
/** Share of the remaining distance closed per 60 Hz frame: the lag */
export const FOLLOW_RATE = 0.35

export interface Point {
  x: number
  y: number
}

/**
 * The reticle's pixels (top-left corners, viewport CSS px) around (cx, cy):
 * an L of three pixels at each corner, the arms pointing inward. The center
 * snaps to the PX grid, so the reticle moves in whole art pixels.
 */
export function reticlePixels(cx: number, cy: number, spread = 0): Point[] {
  const gx = Math.round(cx / PX) * PX
  const gy = Math.round(cy / PX) * PX
  // Cells -n..n-1 on each axis: the grid line through the center splits them
  const n = Math.max(2, RETICLE_HALF + spread)
  const pixels: Point[] = []
  for (const [ci, di] of [[-n, 1], [n - 1, -1]] as const) {
    for (const [cj, dj] of [[-n, 1], [n - 1, -1]] as const) {
      for (const [i, j] of [[ci, cj], [ci + di, cj], [ci, cj + dj]] as const) {
        pixels.push({ x: gx + i * PX, y: gy + j * PX })
      }
    }
  }
  return pixels
}

/**
 * One frame of following: close FOLLOW_RATE of the gap per 60 Hz frame,
 * scaled to the real frame time, and land exactly once within half a pixel.
 */
export function followStep(from: Point, to: Point, dtMs: number): Point {
  const k = 1 - Math.pow(1 - FOLLOW_RATE, dtMs / (1000 / 60))
  const x = from.x + (to.x - from.x) * k
  const y = from.y + (to.y - from.y) * k
  if (Math.abs(to.x - x) < 0.5 && Math.abs(to.y - y) < 0.5) return { x: to.x, y: to.y }
  return { x, y }
}
