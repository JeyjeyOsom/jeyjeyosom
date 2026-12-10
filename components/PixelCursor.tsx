import { useEffect, useRef } from "react"
import { usePlayMode } from "./play/PlayModeContext"
import { BURST_PALETTE, FRAMES, FRAME_ALPHA, FRAME_MS, PX, pixelAt, spawnBurst, type BurstPixel } from "./pixelBurst"
import {
  RETICLE_ALPHA,
  SPREAD_HOVER,
  SPREAD_PRESS,
  followStep,
  reticlePixels,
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

// What counts as clickable: anything a visitor can click, plus any panel that
// opts in with data-pixel-burst (the Level Select and Inventory cards)
const TARGETS = [
  "a[href]",
  "button:not(:disabled)",
  "summary",
  '[role="button"]',
  '[role="tab"]',
  "[data-pixel-burst]",
].join(",")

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

// The World's pointer layer (CONTEXT.md): one fixed canvas that draws the
// Reticle following the mouse and the Pixel Burst off whatever it enters,
// and, under the canvas, the Pixel Lens riding with the Reticle. Mouse and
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
    const floods = lens ? [...(filterRef.current?.querySelectorAll("feFlood[data-tile]") ?? [])] : []
    const drawn = floods.map(() => ({ x: NaN, y: NaN, color: "" }))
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

    // The lens snaps to the page's tile grid; the push is measured from the
    // cursor to the pixel, so each tile is shoved by however close it now is
    const layOut = (cx: number, cy: number) => {
      const key = `${cx},${cy},${strength}`
      if (!lens || key === laidOut) return
      laidOut = key
      const { origin, tiles } = layoutTiles(cx, cy, strength)
      lens.style.transform = `translate3d(${origin.x}px, ${origin.y}px, 0)`
      tiles.forEach((tile, k) => {
        const flood = floods[k]
        const was = drawn[k]
        const color = encodeOffset(tile.back)
        if (tile.x !== was.x) flood.setAttribute("x", String((was.x = tile.x)))
        if (tile.y !== was.y) flood.setAttribute("y", String((was.y = tile.y)))
        if (color !== was.color) flood.setAttribute("flood-color", (was.color = color))
      })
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
        ctx.globalAlpha = current ? RETICLE_ALPHA.active : RETICLE_ALPHA.idle
        ctx.fillStyle = colors[0]
        for (const p of reticlePixels(reticle.x, reticle.y, spread)) plot(p.x, p.y)

        if (lens) {
          // Opens on arrival, spreads wider over something clickable, and
          // bursts open while pressed, a pixel at a time
          const target = pressed ? LENS_STRENGTH.press : current ? LENS_STRENGTH.hover : LENS_STRENGTH.idle
          strength += (target - strength) * (1 - Math.pow(0.7, dt / (1000 / 60)))
          if (Math.abs(target - strength) < 0.01) strength = target
          else following = true
          // The push rides with the Reticle, a pixel at a time
          layOut(Math.round(reticle.x), Math.round(reticle.y))
          showLens(true)
        }
      } else {
        strength = 0
        showLens(false)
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
      reticle = null
      current = null
      pressed = false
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

    const targetAt = (node: EventTarget | null) =>
      node instanceof Element ? node.closest(TARGETS) : null

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      if (!enabled()) {
        if (reticle) hide()
        return
      }
      pointer = { x: e.clientX, y: e.clientY }
      // Appear where the pointer is, rather than flying in from a corner
      if (!reticle) reticle = { ...pointer }
      const target = targetAt(e.target)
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
        current = targetAt(document.elementFromPoint(pointer.x, pointer.y))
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
            in="SourceGraphic"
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
