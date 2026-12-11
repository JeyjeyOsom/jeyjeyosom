import { describe, expect, it } from "vitest"
import { cubeFaces } from "./cubeFaces"
import { CUBE_POOL, SOLVE_AFTER_MS, SOLVE_BUDGET_MS, TURN_MS, type Turn } from "./pixelCube"

const FACE = { x: 4, y: 2 }
const right = (face = FACE): Turn => ({ face, move: { axis: "row", index: 1, by: 1 } })
const down = (face = FACE): Turn => ({ face, move: { axis: "col", index: 0, by: 1 } })

// Run frames every 16 ms from `from` until nothing is turned, or `until`
function settle(cube: ReturnType<typeof cubeFaces>, from: number, active: { x: number; y: number } | null, until = 5000) {
  for (let t = from; t <= until; t += 16) if (!cube.tick(t, active).length) return t
  return Infinity
}

describe("cubeFaces", () => {
  it("shows a face while it's turned, and lets it go once it has solved itself", () => {
    const cube = cubeFaces()
    expect(cube.tick(0, null)).toEqual([])
    cube.turn(right(), 0)
    cube.turn(down(), 50)
    const [view] = cube.tick(60, FACE)
    expect(view.face).toEqual(FACE)
    // the pointer rests on it: it waits, then undoes both turns
    expect(cube.tick(50 + SOLVE_AFTER_MS - 20, FACE)).toHaveLength(1)
    const done = settle(cube, 50 + SOLVE_AFTER_MS, FACE)
    expect(done).toBeLessThan(50 + SOLVE_AFTER_MS + 2 * TURN_MS + 64)
  })

  it("solves a face the pointer has left straight away", () => {
    const cube = cubeFaces()
    cube.turn(right(), 0)
    const done = settle(cube, TURN_MS, null)
    expect(done).toBeLessThan(2 * TURN_MS + 32)
  })

  it("keeps turning while the pointer keeps moving on the face", () => {
    const cube = cubeFaces()
    for (let t = 0; t < 2000; t += 100) {
      cube.turn(t % 200 ? right() : down(), t)
      expect(cube.tick(t + 16, FACE)).toHaveLength(1)
    }
  })

  it("solves a much-turned face within its budget", () => {
    const cube = cubeFaces()
    for (let t = 0; t < 12; t++) cube.turn(t % 2 ? right() : down(), t)
    // the solve starts once the last turn has landed
    const landed = 11 + TURN_MS
    const done = settle(cube, 20, null)
    expect(done - landed).toBeLessThanOrEqual(SOLVE_BUDGET_MS + 16)
  })

  it("holds at most CUBE_POOL faces, letting the one turned longest ago go", () => {
    const cube = cubeFaces()
    for (let i = 0; i <= CUBE_POOL; i++) cube.turn(right({ x: i, y: 0 }), i)
    const faces = cube.tick(CUBE_POOL + 1, null).map((v) => v.face.x)
    expect(faces).toHaveLength(CUBE_POOL)
    expect(faces).not.toContain(0)
  })

  it("puts everything back at once when cleared", () => {
    const cube = cubeFaces()
    cube.turn(right(), 0)
    cube.clear()
    expect(cube.tick(1, FACE)).toEqual([])
  })
})
