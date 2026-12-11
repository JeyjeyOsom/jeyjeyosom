import { describe, expect, it } from "vitest"
import { PX } from "./pixelBurst"
import { LENS_RADIUS, LENS_TILE } from "./pixelLens"
import {
  CUBE_WINDOW,
  CUBELET,
  CUBE_N,
  FACE,
  MAX_CROSSINGS,
  PIECES,
  SEAM,
  SOLVED,
  SOLVE_BUDGET_MS,
  TURN_MS,
  cellAt,
  crossings,
  cubeWindow,
  faceInLens,
  easeTurn,
  faceOf,
  facePieces,
  isSolved,
  record,
  solveTurnMs,
  turn,
  undo,
  type Move,
  type Piece,
} from "./pixelCube"

const ROW1: Move = { axis: "row", index: 1, by: 1 }
const COL0: Move = { axis: "col", index: 0, by: -1 }

// Which piece covers each px of the face: every px exactly once
function coverage(pieces: Piece[]) {
  const hits = new Array(FACE * FACE).fill(0)
  for (const p of pieces) {
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) hits[y * FACE + x]++
  }
  return hits
}

describe("turn", () => {
  it("slides a row along one cubelet, wrapping round the face", () => {
    const face = turn(SOLVED, ROW1)
    // row 1 was 3 4 5: turned right it shows 5 3 4
    expect(face.slice(CUBE_N, 2 * CUBE_N)).toEqual([5, 3, 4])
    expect(face.slice(0, CUBE_N)).toEqual([0, 1, 2])
    expect(face.slice(2 * CUBE_N)).toEqual([6, 7, 8])
  })

  it("slides a column up or down, wrapping round the face", () => {
    const face = turn(SOLVED, COL0)
    // column 0 was 0 3 6: turned up it shows 3 6 0
    expect([face[0], face[3], face[6]]).toEqual([3, 6, 0])
    expect(face.filter((_, k) => k % CUBE_N !== 0)).toEqual([1, 2, 4, 5, 7, 8])
  })

  it("is undone by its undo, and by turning the layer all the way round", () => {
    expect(turn(turn(SOLVED, ROW1), undo(ROW1))).toEqual(SOLVED)
    let face = [...SOLVED]
    for (let i = 0; i < CUBE_N; i++) face = turn(face, COL0)
    expect(face).toEqual(SOLVED)
  })

  it("scrambles and solves like a cube: undoing the turns in reverse", () => {
    const moves: Move[] = [ROW1, COL0, { axis: "row", index: 2, by: -1 }, { axis: "col", index: 1, by: 1 }]
    let face = [...SOLVED]
    for (const m of moves) face = turn(face, m)
    expect(isSolved(face)).toBe(false)
    expect([...face].sort()).toEqual([...SOLVED])
    for (const m of [...moves].reverse()) face = turn(face, undo(m))
    expect(isSolved(face)).toBe(true)
  })
})

describe("record", () => {
  it("folds a turn of the same layer into the last one", () => {
    expect(record([ROW1], ROW1)).toEqual([{ ...ROW1, by: -1 }])
    expect(record([ROW1], undo(ROW1))).toEqual([])
    expect(record([ROW1], COL0)).toEqual([ROW1, COL0])
  })

  it("keeps a history that solves the face", () => {
    const moves: Move[] = [ROW1, ROW1, COL0, ROW1, COL0, COL0, COL0]
    let face = [...SOLVED]
    let history: Move[] = []
    for (const m of moves) {
      face = turn(face, m)
      history = record(history, m)
    }
    for (const m of [...history].reverse()) face = turn(face, undo(m))
    expect(isSolved(face)).toBe(true)
    expect(history.length).toBeLessThan(moves.length)
  })
})

describe("crossings", () => {
  const at = (x: number, y: number) => ({ x, y })

  it("turns the row stepped along, the way the pointer went", () => {
    expect(crossings(at(3, 4), at(4, 4))).toEqual([{ face: at(1, 1), move: { axis: "row", index: 1, by: 1 } }])
    expect(crossings(at(4, 4), at(3, 4))).toEqual([{ face: at(1, 1), move: { axis: "row", index: 1, by: -1 } }])
  })

  it("turns the column stepped along, and flips it for a scroll", () => {
    expect(crossings(at(4, 3), at(4, 4))).toEqual([{ face: at(1, 1), move: { axis: "col", index: 1, by: 1 } }])
    expect(crossings(at(4, 3), at(4, 4), { x: 1, y: -1 })).toEqual([
      { face: at(1, 1), move: { axis: "col", index: 1, by: -1 } },
    ])
  })

  it("turns nothing stepping into another face", () => {
    expect(crossings(at(2, 4), at(3, 4))).toEqual([])
    expect(crossings(at(4, 5), at(4, 6))).toEqual([])
  })

  it("counts a diagonal as a step each way, and a flick as only its last few", () => {
    const diagonal = crossings(at(3, 3), at(4, 4))
    expect(diagonal.map((t) => t.move.axis)).toEqual(["row", "col"])
    const flick = crossings(at(0, 0), at(40, 0))
    expect(flick.length).toBeLessThanOrEqual(MAX_CROSSINGS)
    for (const t of flick) expect(faceOf(at(39, 0)).x - t.face.x).toBeLessThanOrEqual(2)
  })

  it("finds the cubelet and face under a point on the page", () => {
    expect(cellAt(CUBELET * 4 + 1, CUBELET - 1)).toEqual(at(4, 0))
    expect(faceOf(cellAt(FACE * 2 + 5, FACE * 7 - 1))).toEqual(at(2, 6))
  })
})

describe("facePieces", () => {
  it("draws a solved face as its own cubelets, unmoved", () => {
    const pieces = facePieces(SOLVED, null)
    expect(pieces).toHaveLength(CUBE_N * CUBE_N)
    for (const p of pieces) expect([p.dx, p.dy, p.w, p.h]).toEqual([0, 0, CUBELET, CUBELET])
    expect(coverage(pieces).every((n) => n === 1)).toBe(true)
  })

  it("covers the face exactly once all through a turn, in whole art pixels", () => {
    for (const move of [ROW1, COL0, { axis: "row", index: 0, by: -1 } as Move]) {
      const face = turn(turn(SOLVED, COL0), move)
      for (let t = 0; t <= 1; t += 0.05) {
        const pieces = facePieces(face, move, t)
        expect(pieces.length).toBeLessThanOrEqual(PIECES)
        expect(coverage(pieces).every((n) => n === 1)).toBe(true)
        for (const p of pieces) {
          expect(Math.abs(p.dx % PX)).toBe(0)
          expect(Math.abs(p.dy % PX)).toBe(0)
        }
      }
    }
  })

  it("starts the turning layer a turn back and lands it in place", () => {
    const face = turn(SOLVED, ROW1)
    // at the start, row 1 still looks solved: every patch where it was cut
    for (const p of facePieces(face, ROW1, 0)) expect([p.dx, p.dy]).toEqual([0, 0])
    // landed, cubelet (1, 0) shows patch 5, moved from the right end round to the left
    const landed = facePieces(face, ROW1, 1)
    const first = landed.find((p) => p.x === 0 && p.y === CUBELET)
    expect(first).toMatchObject({ dx: -2 * CUBELET, dy: 0, w: CUBELET })
  })

  it("splits the cubelet wrapping round the edge into two pieces mid-turn", () => {
    const pieces = facePieces(turn(SOLVED, ROW1), ROW1, 0.5)
    const row = pieces.filter((p) => p.y === CUBELET)
    expect(row).toHaveLength(CUBE_N + 1)
    // one half at each edge, cut from the same patch, a face apart
    const halves = row.filter((p) => p.w < CUBELET)
    expect(halves).toHaveLength(2)
    expect(halves.map((p) => p.x).sort((a, b) => a - b)).toEqual([0, FACE - halves.find((p) => p.x > 0)!.w])
    expect(Math.abs(halves[0].dx - halves[1].dx)).toBe(FACE)
  })
})

describe("seams", () => {
  it("leave a seam round every cubelet that slides with it, and nothing else", () => {
    const moves: Move[] = [ROW1, COL0, { axis: "col", index: 1, by: 1 }, { axis: "row", index: 2, by: -1 }]
    for (const move of moves) {
      const face = turn(turn(SOLVED, ROW1), move)
      for (let t = 0; t <= 1; t += 0.05) {
        const pieces = facePieces(face, move, t, SEAM / 2)
        expect(pieces.length).toBeLessThanOrEqual(PIECES)
        const hits = coverage(pieces)
        expect(hits.every((n) => n <= 1)).toBe(true)
        const seams = hits.filter((n) => n === 0).length
        // a seam's width round each cubelet's edge, never more
        expect(seams, `${move.axis} ${move.index} ${move.by} at ${t.toFixed(2)}`).toBe(
          FACE * FACE - CUBE_N * CUBE_N * (CUBELET - SEAM) ** 2,
        )
      }
    }
  })
})

describe("timing", () => {
  it("turns quickly, and solves a messy face within its budget", () => {
    expect(solveTurnMs(1)).toBe(TURN_MS)
    expect(solveTurnMs(12) * 12).toBeLessThanOrEqual(SOLVE_BUDGET_MS)
  })

  it("eases a turn out: fast first, landing exactly", () => {
    expect(easeTurn(0)).toBe(0)
    expect(easeTurn(1)).toBe(1)
    expect(easeTurn(0.5)).toBeGreaterThan(0.5)
    expect(easeTurn(2)).toBe(1)
  })
})

describe("in the lens", () => {
  it("lines the cubelets up with the lens's tiles", () => {
    expect(CUBELET % LENS_TILE).toBe(0)
  })

  it("shows the turns in a square around the pointer, on the tile grid, well inside the lens", () => {
    for (const [x, y] of [[300, 216], [301.7, 219.2], [0, 0]]) {
      const w = cubeWindow(x, y)
      expect(w.w).toBe(CUBE_WINDOW)
      expect(Math.abs(w.x % LENS_TILE)).toBe(0)
      expect(Math.abs(w.y % LENS_TILE)).toBe(0)
      // its far corner, from the pointer, is inside the lens's reach
      const far = Math.hypot(Math.max(x - w.x, w.x + w.w - x), Math.max(y - w.y, w.y + w.h - y))
      expect(far).toBeLessThan(LENS_RADIUS)
    }
  })

  it("moves a face's pieces into the lens and clips them to the window, offsets kept", () => {
    const face = { x: 4, y: 3 }
    const pieces = facePieces(turn(SOLVED, ROW1), ROW1, 0.5, SEAM / 2)
    const origin = { x: face.x * FACE - 40, y: face.y * FACE - 40 }
    const win = { x: face.x * FACE + 10, y: face.y * FACE, w: 50, h: 50 }
    const { ground, pieces: shown } = faceInLens(face, pieces, origin, win)
    expect(ground).toEqual({ x: 50, y: 40, w: 50, h: 50 })
    expect(shown.length).toBeGreaterThan(0)
    for (const p of shown) {
      expect(p.x).toBeGreaterThanOrEqual(50)
      expect(p.y).toBeGreaterThanOrEqual(40)
      expect(p.x + p.w).toBeLessThanOrEqual(100)
      expect(p.y + p.h).toBeLessThanOrEqual(90)
      const from = pieces.find((q) => q.dx === p.dx && q.dy === p.dy)
      expect(from).toBeDefined()
    }
  })

  it("draws nothing of a face outside the window", () => {
    const face = { x: 0, y: 0 }
    const far = { x: 500, y: 500, w: 72, h: 72 }
    expect(faceInLens(face, facePieces(turn(SOLVED, ROW1), ROW1), { x: 0, y: 0 }, far)).toEqual({ ground: null, pieces: [] })
  })
})
