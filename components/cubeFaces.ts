// The Pixel Cube's turned faces (CONTEXT.md): a few at a time, each holding
// its turns until it has solved itself. components/pixelCube.ts is the
// cube's logic; this keeps each turned face's state, lands its turns, starts
// its solve once the pointer rests on it or leaves it, and lets it go once
// it's solved. The Pixel Lens draws what it hands back.
import {
  CUBE_POOL,
  SEAM,
  SOLVED,
  SOLVE_AFTER_MS,
  TURN_MS,
  easeTurn,
  faceKey,
  facePieces,
  record,
  solveTurnMs,
  turn,
  undo,
  type Cell,
  type Move,
  type Piece,
  type Turn,
} from "./pixelCube"

interface Held {
  face: Cell
  key: string
  cubelets: number[]
  history: Move[]
  anim: { move: Move; start: number; ms: number } | null
  lastTurn: number
  /** Each undo's length once a solve has begun, so the whole solve keeps its budget */
  solveMs: number
}

/** A turned face this frame, and the pieces it draws, in the face's own px */
export interface FaceView {
  face: Cell
  pieces: Piece[]
}

export interface CubeFaces {
  /** Turn a layer of a face */
  turn(t: Turn, now: number): void
  /**
   * Run the faces for a frame: land turns, start solves on faces the pointer
   * has rested on or left (`active` is the one under it), let go of solved
   * ones, and hand back the rest, at most CUBE_POOL
   */
  tick(now: number, active: Cell | null): FaceView[]
  /** Put every face back as it was, at once */
  clear(): void
}

export function cubeFaces(): CubeFaces {
  let held: Held[] = []

  // The face's state, or a fresh one; with CUBE_POOL held already, the face
  // turned longest ago is put back at once to make room
  const hold = (face: Cell): Held => {
    const key = faceKey(face)
    const own = held.find((h) => h.key === key)
    if (own) return own
    if (held.length >= CUBE_POOL) {
      const oldest = held.reduce((a, b) => (b.lastTurn < a.lastTurn ? b : a))
      held = held.filter((h) => h !== oldest)
    }
    const fresh: Held = { face, key, cubelets: [...SOLVED], history: [], anim: null, lastTurn: 0, solveMs: 0 }
    held.push(fresh)
    return fresh
  }

  return {
    turn({ face, move }, now) {
      const h = hold(face)
      h.cubelets = turn(h.cubelets, move)
      h.history = record(h.history, move)
      // a turn lands the one before it, as a cuber's next move would
      h.anim = { move, start: now, ms: TURN_MS }
      h.lastTurn = now
      h.solveMs = 0
    },

    tick(now, active) {
      const activeKey = active ? faceKey(active) : ""
      held = held.filter((h) => {
        // When the turn showing ends; a solve's next undo starts right then,
        // whenever this frame happens to come, so it keeps time at any rate
        let free = now
        if (h.anim && now - h.anim.start >= h.anim.ms) {
          free = h.anim.start + h.anim.ms
          h.anim = null
        }
        // Rested on or left: undo the last turn, then the one before it
        const idle = h.key !== activeKey || now - h.lastTurn >= SOLVE_AFTER_MS
        while (!h.anim && idle && h.history.length) {
          h.solveMs ||= solveTurnMs(h.history.length)
          const back = undo(h.history[h.history.length - 1])
          h.history = h.history.slice(0, -1)
          h.cubelets = turn(h.cubelets, back)
          h.anim = { move: back, start: free, ms: h.solveMs }
          // a long frame can swallow a whole undo: land it and go on
          if (now - free >= h.solveMs) {
            free += h.solveMs
            h.anim = null
          }
        }
        return Boolean(h.anim || h.history.length)
      })
      return held.map((h) => ({
        face: h.face,
        pieces: facePieces(
          h.cubelets,
          h.anim?.move ?? null,
          h.anim ? easeTurn((now - h.anim.start) / h.anim.ms) : 1,
          SEAM / 2,
        ),
      }))
    },

    clear() {
      held = []
    },
  }
}
