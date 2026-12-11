// Reticle (CONTEXT.md): four pixel corner brackets that follow the mouse
// around the World a step behind it, lock onto anything clickable by
// springing out to frame it, and pinch in while pressed. This module is the
// geometry; components/PixelCursor.tsx draws it.
import { PX, type Rect } from "./pixelBurst"

/** Art pixels from the reticle's center to each corner, at rest */
export const RETICLE_HALF = 4
/** Spread in art pixels: over a card (or anything too big to lock onto), and while pressed */
export const SPREAD_HOVER = 1
export const SPREAD_PRESS = -1
/** Opacity at rest and over something clickable: an accent, not a cursor */
export const RETICLE_ALPHA = { idle: 0.45, active: 0.8 } as const
/** Share of the remaining distance closed per 60 Hz frame: the lag */
export const FOLLOW_RATE = 0.35
/** Art pixels of room the Target Lock leaves around what it frames */
export const LOCK_PAD = 2
/** The biggest thing the Reticle locks onto, in CSS px: past it, it spreads */
export const LOCK_MAX = { width: 480, height: 320 } as const
/**
 * The Target Lock's spring: how fast it swings (rad/s) and how damped it is.
 * Under 1, so it overshoots by about a tenth, an art pixel or so, and settles
 * within a quarter second
 */
export const LOCK_SPRING = { omega: 30, zeta: 0.6 } as const

export interface Point {
  x: number
  y: number
}

/** A frame's edges, viewport CSS px */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const EDGES = ["left", "top", "right", "bottom"] as const

/** The free reticle's box around (cx, cy): its center snapped to the PX grid */
export function reticleBox(cx: number, cy: number, spread = 0): Box {
  const gx = Math.round(cx / PX) * PX
  const gy = Math.round(cy / PX) * PX
  const half = Math.max(2, RETICLE_HALF + spread) * PX
  return { left: gx - half, top: gy - half, right: gx + half, bottom: gy + half }
}

/** Whether the Reticle locks onto something this size, or only spreads over it */
export function canLock(rect: Rect): boolean {
  return rect.width > 0 && rect.height > 0 && rect.width <= LOCK_MAX.width && rect.height <= LOCK_MAX.height
}

/**
 * The Target Lock's box around `rect`: LOCK_PAD art pixels clear of it on
 * every side, rounded outward onto the PX grid; one pixel closer while pressed
 */
export function lockBox(rect: Rect, pressed = false): Box {
  const pad = (LOCK_PAD - (pressed ? 1 : 0)) * PX
  return {
    left: Math.floor((rect.left - pad) / PX) * PX,
    top: Math.floor((rect.top - pad) / PX) * PX,
    right: Math.ceil((rect.left + rect.width + pad) / PX) * PX,
    bottom: Math.ceil((rect.top + rect.height + pad) / PX) * PX,
  }
}

/**
 * The reticle's pixels (top-left corners, viewport CSS px) for a frame: an L
 * of three pixels at each corner, the arms pointing inward. Each edge snaps
 * to the PX grid, so the frame moves and stretches in whole art pixels, and
 * it never squeezes under four pixels across, so the corners stay apart.
 */
export function framePixels(box: Box): Point[] {
  const snap = (v: number) => Math.round(v / PX) * PX
  const span = (a: number, b: number): [number, number] => {
    let lo = snap(a)
    let hi = snap(b)
    if (hi - lo < 4 * PX) {
      const mid = snap((a + b) / 2)
      lo = mid - 2 * PX
      hi = mid + 2 * PX
    }
    return [lo, hi]
  }
  const [left, right] = span(box.left, box.right)
  const [top, bottom] = span(box.top, box.bottom)
  const pixels: Point[] = []
  for (const [x, di] of [[left, 1], [right - PX, -1]] as const) {
    for (const [y, dj] of [[top, 1], [bottom - PX, -1]] as const) {
      pixels.push({ x, y }, { x: x + di * PX, y }, { x, y: y + dj * PX })
    }
  }
  return pixels
}

/** The free reticle's pixels around (cx, cy) */
export function reticlePixels(cx: number, cy: number, spread = 0): Point[] {
  return framePixels(reticleBox(cx, cy, spread))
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

/** One edge of a springing frame: where it is and how fast it's going (px/s) */
export interface Spring {
  x: number
  v: number
}

/** A frame whose four edges spring on their own, so it stretches as it swings */
export type FrameSprings = Record<keyof Box, Spring>

/** A frame at rest on `box` */
export function restingAt(box: Box): FrameSprings {
  return {
    left: { x: box.left, v: 0 },
    top: { x: box.top, v: 0 },
    right: { x: box.right, v: 0 },
    bottom: { x: box.bottom, v: 0 },
  }
}

/**
 * One frame of an edge springing toward `to`, in small fixed steps so it
 * moves the same at any frame rate; it lands exactly once it is within half
 * a pixel and nearly still.
 */
export function springStep(s: Spring, to: number, dtMs: number): Spring {
  const { omega, zeta } = LOCK_SPRING
  let { x, v } = s
  for (let left = dtMs / 1000; left > 1e-9; left -= 1 / 240) {
    const h = Math.min(left, 1 / 240)
    v += (-omega * omega * (x - to) - 2 * zeta * omega * v) * h
    x += v * h
  }
  if (Math.abs(to - x) < 0.5 && Math.abs(v) < 30) return { x: to, v: 0 }
  return { x, v }
}

/** One frame of every edge of a frame springing toward `to` */
export function frameStep(frame: FrameSprings, to: Box, dtMs: number): FrameSprings {
  const next = {} as FrameSprings
  for (const edge of EDGES) next[edge] = springStep(frame[edge], to[edge], dtMs)
  return next
}

/** Where a springing frame's edges are now */
export function frameBox(frame: FrameSprings): Box {
  return { left: frame.left.x, top: frame.top.x, right: frame.right.x, bottom: frame.bottom.x }
}

/** Whether every edge has landed on `to` */
export function landed(frame: FrameSprings, to: Box): boolean {
  return EDGES.every((edge) => frame[edge].x === to[edge] && frame[edge].v === 0)
}
