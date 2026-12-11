// Pixel Cube (CONTEXT.md): the page under the Pixel Lens as a Rubik's cube.
// The page is cut into faces of CUBE_N × CUBE_N cubelets, fixed to the page;
// moving the pointer across a face turns the layer it crosses into along
// with it (sideways, the row; up or down, the column), its cubelets wrapping
// round the face, and scrolling turns the column under the pointer the way
// the page moves. A face undoes its turns, in reverse, once the pointer rests
// or leaves it. Only the lens shows the turns: the tiles it pushes apart are
// the ones that shift around.
//
// This module is the cube's logic: which turns a crossing makes, what each
// turn does to a face, the pieces a face draws mid-turn, and where they land
// in the lens. components/PixelCursor.tsx paints them into the lens's filter,
// one feOffset per piece, before the lens pushes its tiles apart.
import { PX } from "./pixelBurst"
import { LENS_TILE } from "./pixelLens"

/** Cubelets per side of a face: a 3×3 cube */
export const CUBE_N = 3
/** A cubelet's side in CSS px: three of the lens's tiles, so it splits along their gaps */
export const CUBELET = 3 * LENS_TILE
/** A face's side in CSS px */
export const FACE = CUBE_N * CUBELET
/** Faces that can be turned or solving at once: a few primitives in the lens's filter each */
export const CUBE_POOL = 4
/**
 * The square around the pointer the turns show in, in CSS px: well inside
 * the lens, where its tiles stand apart, so a turned patch never meets the
 * page outside the lens
 */
export const CUBE_WINDOW = 8 * LENS_TILE
/** How long one turn takes, in ms: snappy, like a speedcuber's */
export const TURN_MS = 110
/** How long the pointer rests on a face before it solves itself, in ms */
export const SOLVE_AFTER_MS = 450
/** The longest a solve takes, in ms: a face turned a lot undoes faster */
export const SOLVE_BUDGET_MS = 660
/** Cubelet crossings one pointer event or scroll can turn: a flick isn't a scramble */
export const MAX_CROSSINGS = 4
/** How far a turning layer moves per step, in CSS px: a whole lens tile, so its edges stay on the gaps */
export const TURN_STEP = LENS_TILE
/** Pieces a face draws at most: every cubelet, and the one wrapping round mid-turn */
export const PIECES = CUBE_N * CUBE_N + 1
/**
 * The seams between cubelets, in CSS px: half an art pixel, inside the
 * lens's own gaps. While a face is turned, each cubelet shows its patch
 * inset by half a seam, over the seam color, like the plastic between a
 * cube's stickers
 */
export const SEAM = PX / 2
/**
 * The Palette role the seams are: the panels' border color, which shows on
 * the bright Title sky and the dark Zones alike, and follows Dusk and Dawn
 */
export const SEAM_COLOR = "--dusk-700"

export interface Cell {
  x: number
  y: number
}

/**
 * A layer turn: a row (sliding sideways) or a column (sliding up and down),
 * by its index in the face, turned `by` cubelets (positive: right or down)
 */
export interface Move {
  axis: "row" | "col"
  index: number
  by: number
}

/** A turn of one face, by the face's own coordinates on the page */
export interface Turn {
  face: Cell
  move: Move
}

const mod = (a: number, n: number) => ((a % n) + n) % n

/** The cubelet at a point on the page (document px, not viewport) */
export function cellAt(x: number, y: number): Cell {
  return { x: Math.floor(x / CUBELET), y: Math.floor(y / CUBELET) }
}

/** The face a cubelet belongs to */
export function faceOf(cell: Cell): Cell {
  return { x: Math.floor(cell.x / CUBE_N), y: Math.floor(cell.y / CUBE_N) }
}

export const faceKey = (face: Cell) => `${face.x},${face.y}`

/** A turn amount as the shortest way round: for a 3×3 cube, one cubelet either way */
export function normalize(by: number): number {
  const m = mod(by, CUBE_N)
  return m > CUBE_N / 2 ? m - CUBE_N : m
}

/**
 * The turns made by the pointer crossing from one cubelet to another: each
 * step sideways turns the row it steps along, each step up or down the
 * column, the way it stepped; `sense` flips that per axis (a scroll turns
 * the column the way the page moves, against the pointer's way through it).
 * A step into another face turns nothing: it's a new face. Only the last
 * MAX_CROSSINGS steps count.
 */
export function crossings(from: Cell, to: Cell, sense: Cell = { x: 1, y: 1 }): Turn[] {
  const steps: { from: Cell; to: Cell }[] = []
  let at = { ...from }
  const step = (dx: number, dy: number) => {
    const next = { x: at.x + dx, y: at.y + dy }
    steps.push({ from: at, to: next })
    at = next
  }
  while (at.x !== to.x) step(Math.sign(to.x - at.x), 0)
  while (at.y !== to.y) step(0, Math.sign(to.y - at.y))

  const turns: Turn[] = []
  for (const s of steps.slice(-MAX_CROSSINGS)) {
    const face = faceOf(s.to)
    if (faceKey(face) !== faceKey(faceOf(s.from))) continue
    const sideways = s.to.x !== s.from.x
    const move: Move = sideways
      ? { axis: "row", index: mod(s.to.y, CUBE_N), by: Math.sign(s.to.x - s.from.x) * sense.x }
      : { axis: "col", index: mod(s.to.x, CUBE_N), by: Math.sign(s.to.y - s.from.y) * sense.y }
    turns.push({ face, move })
  }
  return turns
}

/** A face as it was cut: each cubelet showing its own patch of the page */
export const SOLVED: readonly number[] = Array.from({ length: CUBE_N * CUBE_N }, (_, k) => k)

/**
 * A face after a turn. A face is the patch of page each of its cubelets
 * shows, as an index into the face read row by row: `face[k]` is where the
 * patch now at cubelet k was cut from.
 */
export function turn(face: readonly number[], move: Move): number[] {
  const next = [...face]
  for (let r = 0; r < CUBE_N; r++) {
    for (let c = 0; c < CUBE_N; c++) {
      if (move.axis === "row" && r === move.index) next[r * CUBE_N + c] = face[r * CUBE_N + mod(c - move.by, CUBE_N)]
      if (move.axis === "col" && c === move.index) next[r * CUBE_N + c] = face[mod(r - move.by, CUBE_N) * CUBE_N + c]
    }
  }
  return next
}

/** The turn that takes a move back */
export const undo = (move: Move): Move => ({ ...move, by: -move.by })

/** Whether a face shows every patch where it was cut */
export const isSolved = (face: readonly number[]) => face.every((k, i) => k === i)

/**
 * A face's turns so far, with `move` added: a turn of the layer just turned
 * folds into it, so a solve never undoes more than it must
 */
export function record(history: readonly Move[], move: Move): Move[] {
  const last = history[history.length - 1]
  if (!last || last.axis !== move.axis || last.index !== move.index) return [...history, move]
  const by = normalize(last.by + move.by)
  return by ? [...history.slice(0, -1), { ...last, by }] : history.slice(0, -1)
}

/** One piece of a face: where it lands in the face, clipped to it, and how far its patch moved to get there */
export interface Piece {
  x: number
  y: number
  w: number
  h: number
  dx: number
  dy: number
}

/**
 * The pieces a face draws, `progress` (0 to 1) through `turning`, its latest
 * turn, already applied to `face`. The turning layer slides into place from
 * a turn back, a lens tile at a time; the cubelet sliding off one edge comes
 * back round the other, in two pieces. Every piece is clipped to the face;
 * with no `inset` they cover it exactly once, and with one, each cubelet
 * leaves a seam that much wide round its edge, which slides along with it.
 */
export function facePieces(face: readonly number[], turning: Move | null, progress = 1, inset = 0): Piece[] {
  const left = 1 - Math.min(1, Math.max(0, progress))
  const lag = turning ? Math.round((-turning.by * CUBELET * left) / TURN_STEP) * TURN_STEP || 0 : 0
  const pieces: Piece[] = []
  face.forEach((from, k) => {
    const r = Math.floor(k / CUBE_N)
    const c = k % CUBE_N
    const sx = (from % CUBE_N) * CUBELET
    const sy = Math.floor(from / CUBE_N) * CUBELET
    const slidesX = turning?.axis === "row" && turning.index === r
    const slidesY = turning?.axis === "col" && turning.index === c
    const x0 = c * CUBELET + (slidesX ? lag : 0)
    const y0 = r * CUBELET + (slidesY ? lag : 0)
    // where it lands, and again a face over when it wraps round an edge
    for (const wrap of [0, -FACE, FACE]) {
      const x = x0 + (slidesX ? wrap : 0)
      const y = y0 + (slidesY ? wrap : 0)
      if (wrap && !slidesX && !slidesY) continue
      const left = Math.max(0, x + inset)
      const top = Math.max(0, y + inset)
      const w = Math.min(FACE, x + CUBELET - inset) - left
      const h = Math.min(FACE, y + CUBELET - inset) - top
      if (w <= 0 || h <= 0) continue
      pieces.push({ x: left, y: top, w, h, dx: x - sx, dy: y - sy })
    }
  })
  return pieces
}

/** How long each turn of a solve takes, with `left` turns to undo */
export function solveTurnMs(left: number): number {
  return Math.min(TURN_MS, SOLVE_BUDGET_MS / Math.max(1, left))
}

/** A turn's progress, eased out: it starts fast and settles into place */
export function easeTurn(t: number): number {
  const p = Math.min(1, Math.max(0, t))
  return 1 - (1 - p) ** 3
}

/** A rectangle in CSS px */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** The square the turns show in, around a pointer at (x, y) on the page: on the lens's tile grid */
export function cubeWindow(x: number, y: number): Rect {
  const half = CUBE_WINDOW / 2
  const cx = Math.round(x / LENS_TILE) * LENS_TILE
  const cy = Math.round(y / LENS_TILE) * LENS_TILE
  return { x: cx - half, y: cy - half, w: CUBE_WINDOW, h: CUBE_WINDOW }
}

function clip(r: Rect, to: Rect): Rect | null {
  const x = Math.max(r.x, to.x)
  const y = Math.max(r.y, to.y)
  const w = Math.min(r.x + r.w, to.x + to.w) - x
  const h = Math.min(r.y + r.h, to.y + to.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

/** A turned face as the lens draws it: the seams' ground under it, and its pieces */
export interface FaceInLens {
  ground: Rect | null
  pieces: Piece[]
}

/**
 * A turned face's ground and pieces moved into the lens, whose top-left is
 * at `origin` on the page, and clipped to `window` (on the page too). Each
 * piece keeps its offset: the lens shifts where it's drawn and where its
 * patch comes from alike.
 */
export function faceInLens(face: Cell, pieces: Piece[], origin: Cell, window: Rect): FaceInLens {
  const fx = face.x * FACE - origin.x
  const fy = face.y * FACE - origin.y
  const win = { ...window, x: window.x - origin.x, y: window.y - origin.y }
  const ground = clip({ x: fx, y: fy, w: FACE, h: FACE }, win)
  const shown: Piece[] = []
  for (const p of pieces) {
    const r = clip({ x: fx + p.x, y: fy + p.y, w: p.w, h: p.h }, win)
    if (r) shown.push({ ...r, dx: p.dx, dy: p.dy })
  }
  return { ground, pieces: shown }
}
