import { Fragment, useEffect, useRef } from "react"
import { usePlayMode } from "./play/PlayModeContext"
import { BURST_PALETTE, FRAMES, FRAME_ALPHA, FRAME_MS, PX, pixelAt, spawnBurst, type BurstPixel } from "./pixelBurst"
import {
  RETICLE_ALPHA,
  SPREAD_HOVER,
  SPREAD_PRESS,
  canLock,
  followStep,
  frameBox,
  framePixels,
  frameStep,
  landed,
  lockBox,
  restingAt,
  reticleBox,
  type Box,
  type FrameSprings,
  type Point,
} from "./pixelReticle"
import {
  GAP_COLOR,
  LENS_GAP,
  LENS_SCALE,
  LENS_SLOTS,
  LENS_STRENGTH,
  LENS_TILE,
  LENS_WINDOW,
  encodeOffset,
  layoutTiles,
} from "./pixelLens"
import {
  CUBE_POOL,
  PIECES,
  SEAM_COLOR,
  cellAt,
  crossings,
  cubeWindow,
  faceInLens,
  faceOf,
  type Cell,
  type Rect,
} from "./pixelCube"
import { cubeFaces } from "./cubeFaces"

// What a visitor can click: the Reticle locks onto these
const CLICKABLE = ["a[href]", "button:not(:disabled)", "summary", '[role="button"]', '[role="tab"]'].join(",")
// The cards that opt in with data-pixel-burst (Level Select and Inventory):
// they burst on entry and their border takes the Edge Light
const CARD = "[data-pixel-burst]"
// What bursts and brightens the Reticle: anything clickable, and the cards
const TARGETS = `${CLICKABLE},${CARD}`

// An element just burst won't again until the pointer has been away this long
const COOLDOWN_MS = 300

interface Burst {
  pixels: BurstPixel[]
  start: number
}

/** The palette tokens as canvas colors, read fresh so they follow Dusk and Dawn */
function readColors(): string[] {
  const root = getComputedStyle(document.documentElement)
  return BURST_PALETTE.map((token) => `rgb(${root.getPropertyValue(token).trim()})`)
}

// The Pixel Lens distorts the live page through backdrop-filter: url(#…),
// which only Chromium renders. Elsewhere the Reticle goes on without it.
function lensSupported(): boolean {
  return "userAgentData" in navigator && CSS.supports("backdrop-filter", "blur(1px)")
}

// The map's B channel as alpha: where the gaps are
const GAP_MASK = "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0"
// A tile's flood color while it sits in its own place
const AT_REST = encodeOffset({ x: 0, y: 0 })

// The Pixel Cube's primitives in the lens's filter: per turned face, the
// seams' ground and a feOffset per piece
const POOL = Array.from({ length: CUBE_POOL }, (_, s) => s)
const PIECE_SLOTS = Array.from({ length: PIECES }, (_, k) => k)
const NOWHERE = [0, 0, 0, 0]

// The World's pointer layer (CONTEXT.md): one fixed canvas that draws the
// Reticle following the mouse, locking onto anything clickable, and the
// Pixel Burst off whatever it enters; under the canvas, the Pixel Lens
// riding with the Reticle, its tiles turning like the Pixel Cube's as the
// pointer moves or the page scrolls; and the Edge Light on the card under
// it. Mouse and
// pen only, never under reduced motion, and off in Play Mode, where the
// keyboard drives and the page scrolls under a still pointer. The system
// cursor stays: the Reticle frames it, it doesn't replace it.
export default function PixelCursor() {
  const { playing } = usePlayMode()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<SVGFilterElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx || playing) return

    // The lens, if this browser can draw it, and the flood that paints each
    // tile into its map, with what each was last set to: a frame only
    // touches the tiles that moved
    const lens = lensSupported() ? lensRef.current : null
    const filter = filterRef.current
    const floods = lens ? [...(filter?.querySelectorAll("feFlood[data-tile]") ?? [])] : []
    const drawn = floods.map(() => ({ x: NaN, y: NaN, color: "" }))
    // The Pixel Cube: its turned faces, and their primitives in the filter,
    // with what each was last set to
    const cube = lens && filter ? cubeFaces() : null
    const grounds = POOL.map((s) => filter?.querySelector(`[data-ground="${s}"]`) ?? null)
    const pieces = POOL.map((s) => PIECE_SLOTS.map((k) => filter?.querySelector(`[data-piece="${s}-${k}"]`) ?? null))
    const groundDrawn = POOL.map(() => "")
    const pieceDrawn = POOL.map(() => PIECE_SLOTS.map(() => ""))
    // Where the lens sits on the page, and the cubelet the pointer was last
    // over: crossing out of it turns a layer
    let origin: Cell = { x: 0, y: 0 }
    let cell: Cell | null = null
    // How hard the lens pushes, easing toward its target; and the cursor and
    // strength it was last laid out for
    let strength = 0
    let laidOut = ""
    let shown = false

    const showLens = (on: boolean) => {
      if (!lens || on === shown) return
      shown = on
      lens.style.display = on ? "block" : "none"
    }

    // The lens snaps to the page's tile grid, scrolling with it; the push is
    // measured from the cursor to the pixel, so each tile is shoved by
    // however close it now is
    const layOut = (cx: number, cy: number) => {
      const sx = window.scrollX
      const sy = window.scrollY
      const key = `${cx},${cy},${strength},${sx},${sy}`
      if (!lens || key === laidOut) return
      laidOut = key
      const layout = layoutTiles(cx + sx, cy + sy, strength, { x: sx, y: sy })
      const tiles = layout.tiles
      origin = layout.origin
      lens.style.transform = `translate3d(${origin.x - sx}px, ${origin.y - sy}px, 0)`
      tiles.forEach((tile, k) => {
        const flood = floods[k]
        const was = drawn[k]
        const color = encodeOffset(tile.back)
        if (tile.x !== was.x) flood.setAttribute("x", String((was.x = tile.x)))
        if (tile.y !== was.y) flood.setAttribute("y", String((was.y = tile.y)))
        if (color !== was.color) flood.setAttribute("flood-color", (was.color = color))
      })
    }

    // The cube's turned faces drawn into the lens: each face's ground and
    // pieces, moved into the lens and clipped to the square around the
    // Reticle the turns show in; the slots left over draw nothing
    const set = (el: Element | null, attrs: readonly string[], values: number[], cache: string[], i: number) => {
      const key = values.join(",")
      if (!el || cache[i] === key) return
      cache[i] = key
      attrs.forEach((attr, n) => el.setAttribute(attr, String(values[n])))
    }
    const BOX = ["x", "y", "width", "height"] as const
    const OFFSET = ["x", "y", "width", "height", "dx", "dy"] as const
    const paintCube = (now: number, at: Point | null, active: Cell | null) => {
      const views = cube?.tick(now, active) ?? []
      const win: Rect | null = at ? cubeWindow(at.x + window.scrollX, at.y + window.scrollY) : null
      POOL.forEach((s) => {
        const view = win ? views[s] : undefined
        const shown = view ? faceInLens(view.face, view.pieces, origin, win!) : null
        const g = shown?.ground
        set(grounds[s], BOX, g ? [g.x, g.y, g.w, g.h] : NOWHERE, groundDrawn, s)
        PIECE_SLOTS.forEach((k) => {
          const p = shown?.pieces[k]
          set(pieces[s][k], OFFSET, p ? [p.x, p.y, p.w, p.h, p.dx, p.dy] : [...NOWHERE, 0, 0], pieceDrawn[s], k)
        })
      })
      return views.length > 0
    }

    const hoverable = window.matchMedia("(hover: hover) and (pointer: fine)")
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)")
    const enabled = () => hoverable.matches && !calm.matches

    let bursts: Burst[] = []
    let colors = readColors()
    let raf = 0
    let lastFrame = 0
    let dpr = 1
    // The clickable thing under the pointer, so a burst fires on entry only
    let current: Element | null = null
    // Where the pointer is (null once it leaves the window) and where the
    // Reticle has got to on its way there (null while hidden)
    let pointer: Point | null = null
    let reticle: Point | null = null
    let pressed = false
    const lastBurst = new WeakMap<Element, number>()
    // The clickable thing the Reticle is locked onto, and its brackets: four
    // springing edges while they swing between the pointer and a target,
    // riding rigidly with the pointer once they've landed back on it
    let locked: Element | null = null
    let frame: FrameSprings | null = null
    let riding = true
    // The card whose border has the Edge Light, and where the light last was
    let lit: HTMLElement | null = null
    let litAt = ""

    const light = (card: HTMLElement | null) => {
      if (card === lit) return
      lit?.classList.remove("edge-lit")
      lit = card
      litAt = ""
      lit?.classList.add("edge-lit")
    }

    // What the pointer is over: the thing it would burst, the thing it would
    // lock onto, and the card around it
    const aim = (node: EventTarget | null) => {
      const el = node instanceof Element ? node : null
      const target = el?.closest(TARGETS) ?? null
      locked = target?.matches(CLICKABLE) ? target : null
      light((el?.closest(CARD) as HTMLElement | null) ?? null)
      return target
    }

    const draw = (now: number) => {
      const dt = lastFrame ? Math.min(100, now - lastFrame) : 1000 / 60
      lastFrame = now
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const size = Math.round(PX * dpr)
      const plot = (x: number, y: number) =>
        ctx.fillRect(Math.round(x * dpr), Math.round(y * dpr), size, size)

      let following = false
      if (pointer && reticle) {
        reticle = followStep(reticle, pointer, dt)
        following = reticle.x !== pointer.x || reticle.y !== pointer.y
        const spread = pressed ? SPREAD_PRESS : current ? SPREAD_HOVER : 0
        const free = reticleBox(reticle.x, reticle.y, spread)
        // Target Lock: the brackets leave the pointer and spring out to
        // frame what it's over, and spring back to it when it leaves
        const rect = locked?.isConnected ? locked.getBoundingClientRect() : null
        let box: Box = free
        const lockedOn = rect !== null && canLock(rect)
        if (rect && lockedOn) {
          const to = lockBox(rect, pressed)
          frame = frameStep(frame ?? restingAt(free), to, dt)
          riding = false
          box = frameBox(frame)
          if (!landed(frame, to)) following = true
        } else if (riding || !frame) {
          frame = restingAt(free)
          riding = true
        } else {
          frame = frameStep(frame, free, dt)
          box = frameBox(frame)
          if (landed(frame, free)) riding = true
          else following = true
        }
        ctx.globalAlpha = current ? RETICLE_ALPHA.active : RETICLE_ALPHA.idle
        ctx.fillStyle = colors[0]
        for (const p of framePixels(box)) plot(p.x, p.y)

        // The Edge Light sits where the Reticle is, in the card's own px
        if (lit) {
          const card = lit.getBoundingClientRect()
          const x = Math.round(reticle.x - card.left)
          const y = Math.round(reticle.y - card.top)
          if (`${x},${y}` !== litAt) {
            litAt = `${x},${y}`
            lit.style.setProperty("--edge-x", `${x}px`)
            lit.style.setProperty("--edge-y", `${y}px`)
          }
        }

        if (lens) {
          // Opens on arrival, spreads wider over a card, closes while the
          // Reticle is locked on, so the label inside the frame reads, and
          // bursts open while pressed, a pixel at a time
          const target = pressed
            ? LENS_STRENGTH.press
            : lockedOn
              ? LENS_STRENGTH.locked
              : current
                ? LENS_STRENGTH.hover
                : LENS_STRENGTH.idle
          strength += (target - strength) * (1 - Math.pow(0.7, dt / (1000 / 60)))
          if (Math.abs(target - strength) < 0.01) strength = target
          else following = true
          // The push rides with the Reticle, a pixel at a time
          layOut(Math.round(reticle.x), Math.round(reticle.y))
          showLens(true)
          // and its tiles turn like the cube's: the face under the pointer
          // solves once it rests, the rest straight away, and all of them
          // during a Target Lock, so the label in the frame reads whole
          const active = cell && !lockedOn ? faceOf(cell) : null
          if (paintCube(now, reticle, active)) following = true
        }
      } else {
        strength = 0
        showLens(false)
        cube?.clear()
        paintCube(now, null, null)
      }

      bursts = bursts.filter((burst) => {
        const frame = Math.floor((now - burst.start) / FRAME_MS)
        if (frame >= FRAMES) return false
        ctx.globalAlpha = FRAME_ALPHA[frame]
        for (const pixel of burst.pixels) {
          const at = pixelAt(pixel, frame)
          if (!at) continue
          ctx.fillStyle = colors[pixel.color]
          plot(at.x, at.y)
        }
        return true
      })
      ctx.globalAlpha = 1

      // Idle once the Reticle has landed and the bursts are out: the last
      // frame stays on the canvas until something changes
      if (following || bursts.length) {
        raf = requestAnimationFrame(draw)
      } else {
        raf = 0
        lastFrame = 0
      }
    }

    const kick = () => {
      if (raf) return
      colors = readColors()
      raf = requestAnimationFrame(draw)
    }

    const hide = () => {
      pointer = null
      cell = null
      reticle = null
      current = null
      locked = null
      frame = null
      riding = true
      pressed = false
      light(null)
      kick()
    }

    // Size the backing store to the canvas's own box (the viewport less any
    // scrollbar), so one CSS pixel stays one canvas pixel and edges stay hard
    const resize = () => {
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(canvas.clientWidth * dpr)
      canvas.height = Math.round(canvas.clientHeight * dpr)
      kick() // resizing wipes the canvas
    }

    const burst = (el: Element) => {
      const now = performance.now()
      if (now - (lastBurst.get(el) ?? -Infinity) < COOLDOWN_MS) return
      lastBurst.set(el, now)
      bursts.push({ pixels: spawnBurst(el.getBoundingClientRect()), start: now })
    }

    // The pointer crossing from cubelet to cubelet on the page turns the
    // layers it crosses: moving, along with it; scrolling, the column under
    // it the way the page goes. Never while it's locked onto something, so
    // the label in the frame stays still, nor while the Overworld covers the
    // page.
    const turnTo = (p: Point, scrolled: boolean) => {
      const from = cell
      const to = cellAt(p.x + window.scrollX, p.y + window.scrollY)
      cell = to
      if (!cube || !from) return
      if (document.documentElement.classList.contains("roam-covering")) return
      if (locked?.isConnected && canLock(locked.getBoundingClientRect())) return
      const now = performance.now()
      for (const t of crossings(from, to, { x: 1, y: scrolled ? -1 : 1 })) cube.turn(t, now)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      if (!enabled()) {
        if (reticle) hide()
        return
      }
      pointer = { x: e.clientX, y: e.clientY }
      // Appear where the pointer is, rather than flying in from a corner
      if (!reticle) reticle = { ...pointer }
      const target = aim(e.target)
      turnTo(pointer, false)
      const previous = current
      current = target
      // Back out of a link into the card around it: the card already burst
      if (target && target !== previous && !(previous && target.contains(previous))) burst(target)
      kick()
    }

    // Leaving the window hides the Reticle and lets the next entry burst again
    const onOut = (e: PointerEvent) => {
      if (!e.relatedTarget) hide()
    }

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !reticle) return
      pressed = true
      kick()
    }
    const onUp = () => {
      if (!pressed) return
      pressed = false
      kick()
    }

    // The page scrolling under a still pointer is not a hover: quietly
    // re-read what is under it, so the next real move doesn't count as entry,
    // and let the Reticle spread or settle to match
    let scrollQueued = false
    const onScroll = () => {
      if (scrollQueued || !pointer) return
      scrollQueued = true
      requestAnimationFrame(() => {
        scrollQueued = false
        if (!pointer) return
        current = aim(document.elementFromPoint(pointer.x, pointer.y))
        turnTo(pointer, true)
        kick()
      })
    }

    // Dusk ⇄ Dawn re-points the palette tokens: pick up the new colors even
    // mid-follow, when kick() won't re-read them
    const themeWatch = new MutationObserver(() => {
      colors = readColors()
      kick()
    })
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })

    resize()
    window.addEventListener("resize", resize)
    document.addEventListener("pointermove", onMove, { passive: true })
    document.addEventListener("pointerout", onOut, { passive: true })
    document.addEventListener("pointerdown", onDown, { passive: true })
    document.addEventListener("pointerup", onUp, { passive: true })
    document.addEventListener("pointercancel", onUp, { passive: true })
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      themeWatch.disconnect()
      window.removeEventListener("resize", resize)
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerout", onOut)
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("pointerup", onUp)
      document.removeEventListener("pointercancel", onUp)
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      showLens(false)
      light(null)
    }
  }, [playing])

  return (
    <>
      {/* The Pixel Lens filter. Its map is one flood per tile, painted where
          the tile lands in a color that says where it came from, over a
          gap-colored ground; the page is displaced by it, then the gaps are
          filled with the theme's gap color */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <filter
          ref={filterRef}
          id="pixel-lens"
          x="0"
          y="0"
          width={LENS_WINDOW}
          height={LENS_WINDOW}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          {/* The Pixel Cube first: each turned face's seams, then its
              pieces, slid to where its turns have put them, over the page */}
          {POOL.map((s) => (
            <Fragment key={s}>
              <feFlood
                data-ground={s}
                x="0"
                y="0"
                width="0"
                height="0"
                result={`cube-ground-${s}`}
                style={{ floodColor: `rgb(var(${SEAM_COLOR}))` }}
              />
              {PIECE_SLOTS.map((k) => (
                <feOffset
                  key={k}
                  data-piece={`${s}-${k}`}
                  in="SourceGraphic"
                  x="0"
                  y="0"
                  width="0"
                  height="0"
                  result={`cube-${s}-${k}`}
                />
              ))}
            </Fragment>
          ))}
          <feMerge result="turned">
            <feMergeNode in="SourceGraphic" />
            {POOL.map((s) => [
              <feMergeNode key={`g${s}`} in={`cube-ground-${s}`} />,
              ...PIECE_SLOTS.map((k) => <feMergeNode key={`${s}-${k}`} in={`cube-${s}-${k}`} />),
            ])}
          </feMerge>
          {/* Then the lens: its map, one flood per tile, painted where the
              tile lands in a color that says where it came from */}
          <feFlood floodColor={GAP_COLOR} result="ground" />
          {LENS_SLOTS.map(({ i, j }, k) => (
            <feFlood
              key={k}
              data-tile={k}
              x={i * LENS_TILE}
              y={j * LENS_TILE}
              width={LENS_TILE}
              height={LENS_TILE}
              floodColor={AT_REST}
              result={`tile-${k}`}
            />
          ))}
          <feMerge result="map">
            <feMergeNode in="ground" />
            {LENS_SLOTS.map((_, k) => (
              <feMergeNode key={k} in={`tile-${k}`} />
            ))}
          </feMerge>
          <feDisplacementMap
            in="turned"
            in2="map"
            scale={LENS_SCALE}
            xChannelSelector="R"
            yChannelSelector="G"
            result="spread"
          />
          <feColorMatrix in="map" type="matrix" values={GAP_MASK} result="holes" />
          {/* A CSS color, not an attribute: it follows the theme's token,
              easing with the rest of the page through the sky cycle */}
          <feFlood result="void" style={{ floodColor: `rgb(var(${LENS_GAP}))` }} />
          <feComposite in="void" in2="holes" operator="in" result="gaps" />
          <feMerge>
            <feMergeNode in="spread" />
            <feMergeNode in="gaps" />
          </feMerge>
        </filter>
      </svg>
      <div
        ref={lensRef}
        aria-hidden="true"
        className="fixed left-0 top-0 pointer-events-none z-[89]"
        style={{
          display: "none",
          width: LENS_WINDOW,
          height: LENS_WINDOW,
          backdropFilter: "url(#pixel-lens)",
          willChange: "transform",
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-[90]"
      />
    </>
  )
}
