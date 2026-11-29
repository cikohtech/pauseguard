import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '@/components/icons/Icon'
import { iconButton } from '@/components/m3/styles'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// A full-screen photo viewer, the way a phone's gallery or a chat app shows an image: dark
// backdrop, the image fitted to the screen, pinch / double-tap / Ctrl+wheel / buttons to zoom,
// drag or scroll to pan, swipe or arrows between images. `overlay` is drawn over the image in
// percent of its box, so the evidence card's numbered boxes stay on their spot at every zoom.

export interface ViewerImage {
  src: string
  name: string
  alt: string
  /** Positioned over the image (absolute, in % of the image box); scales with the zoom. */
  overlay?: ReactNode
}

const MAX_ZOOM = 5
const STEP = 1.6
const PAD = 12
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(1, z))

export function ImageViewer({
  images,
  index,
  onIndexChange,
  container,
  caption,
  actions,
}: {
  images: ViewerImage[]
  /** The image shown; null closes the viewer. */
  index: number | null
  onIndexChange: (index: number | null) => void
  /** Portal target (the phone screen); the viewer covers the window without one. */
  container?: HTMLElement | null
  /** Shown under the image (for example the selected warning sign). */
  caption?: ReactNode
  /** Extra buttons in the bottom bar (for example "Remove"). */
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const open = index !== null && index >= 0 && index < images.length
  const at = index ?? 0
  const current = open ? images[at] : null
  const many = images.length > 1
  const go = (d: number) => {
    if (index === null || !many) return
    onIndexChange((index + d + images.length) % images.length)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onIndexChange(null)}>
      {current && (
        <DialogContent
          container={container}
          side="full"
          data-testid="image-viewer"
          data-statusbar="light" // white status bar text over the dark viewer (index.css)
          className="bg-[#0E0E10] text-white"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') go(1)
            else if (e.key === 'ArrowLeft') go(-1)
          }}
        >
          <Stage
            key={`${at}-${current.src}`}
            image={current}
            onSwipe={go}
            title={current.name}
            subtitle={
              (many ? t('viewer.position', { n: at + 1, total: images.length }) + ' · ' : '') + t('viewer.hint')
            }
            onClose={() => onIndexChange(null)}
          />

          {(caption || actions || many) && (
            <div className="relative z-10 shrink-0 bg-black/80 px-4 pt-3 pb-safe backdrop-blur">
              {caption}
              {(actions || many) && (
                <div className={cn('flex items-center gap-2', caption && 'mt-3')}>
                  {many && (
                    <button
                      type="button"
                      onClick={() => go(-1)}
                      aria-label={t('viewer.prev')}
                      className={iconButton('standard', 'text-white')}
                    >
                      <Icon name="chevron_left" />
                    </button>
                  )}
                  <div className="flex flex-1 items-center justify-center gap-1.5">
                    {many &&
                      images.map((_, i) => (
                        <span
                          key={i}
                          aria-hidden="true"
                          className={cn(
                            'h-1.5 rounded-full transition-all',
                            i === at ? 'w-5 bg-white' : 'w-1.5 bg-white/40',
                          )}
                        />
                      ))}
                    {actions}
                  </div>
                  {many && (
                    <button
                      type="button"
                      onClick={() => go(1)}
                      aria-label={t('viewer.next')}
                      className={iconButton('standard', 'text-white')}
                    >
                      <Icon name="chevron_right" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}

interface ZoomControls {
  level: number
  in: () => void
  out: () => void
}

/** The viewer's top bar: back, the file name, zoom out / in. */
function ViewerHeader({
  title,
  subtitle,
  onClose,
  zoom,
}: {
  title: string
  subtitle: string
  onClose: () => void
  zoom: ZoomControls
}) {
  const { t } = useTranslation()
  return (
    <div className="pt-sat relative z-10 shrink-0 bg-black/80">
      <div className="flex h-16 items-center gap-1 px-1">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('viewer.close')}
          className={iconButton('standard', 'text-white')}
        >
          <Icon name="arrow_back" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col px-1">
          <DialogTitle className="truncate text-title-m font-normal text-white">{title}</DialogTitle>
          <DialogDescription className="truncate text-body-s text-white/70">{subtitle}</DialogDescription>
        </div>
        <button
          type="button"
          onClick={zoom.out}
          disabled={zoom.level <= 1}
          aria-label={t('viewer.zoomOut')}
          className={iconButton('standard', 'text-white')}
        >
          <Icon name="zoom_out" />
        </button>
        <button
          type="button"
          onClick={zoom.in}
          disabled={zoom.level >= MAX_ZOOM}
          aria-label={t('viewer.zoomIn')}
          className={iconButton('standard', 'text-white')}
        >
          <Icon name="zoom_in" />
        </button>
      </div>
    </div>
  )
}

/** The zoomable, pannable image. Keyed by image, so the zoom resets when the image changes. */
function Stage({
  image,
  onSwipe,
  title,
  subtitle,
  onClose,
}: {
  image: ViewerImage
  onSwipe: (direction: number) => void
  title: string
  subtitle: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null) // re-runs the effects
  const scrollRef = useRef<HTMLDivElement | null>(null) // for the DOM writes
  const inner = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [view, setView] = useState<{ w: number; h: number } | null>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  // The point of the image under the finger / cursor, kept there while the zoom changes.
  const anchor = useRef<{ fx: number; fy: number; ax: number; ay: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const lastTouch = useRef(0)

  useEffect(() => {
    if (!scroller) return
    const measure = () => setView({ w: scroller.clientWidth, h: scroller.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(scroller)
    return () => ro.disconnect()
  }, [scroller])

  // A cached image may have loaded before React listened for `load`.
  useEffect(() => {
    const el = img.current
    if (el?.complete && el.naturalWidth) setNatural({ w: el.naturalWidth, h: el.naturalHeight })
  }, [])

  // Fitted to the screen at zoom 1 (small images may grow up to 2×).
  const fit = view && natural ? Math.min((view.w - PAD * 2) / natural.w, (view.h - PAD * 2) / natural.h, 2) : null
  const size = fit && natural ? { w: natural.w * fit * zoom, h: natural.h * fit * zoom } : null
  // The zoom at which the image fills the width (handy for tall chat screenshots).
  const widthZoom = fit && natural && view ? (view.w - PAD * 2) / (natural.w * fit) : 1

  /** The phone frame may be CSS-scaled: client px → the scroller's own px. */
  const local = (at?: { x: number; y: number }) => {
    if (!scroller) return { x: 0, y: 0 }
    if (!at) return { x: scroller.clientWidth / 2, y: scroller.clientHeight / 2 }
    const r = scroller.getBoundingClientRect()
    const s = r.width / (scroller.offsetWidth || r.width || 1) || 1
    return { x: (at.x - r.left) / s, y: (at.y - r.top) / s }
  }

  const zoomTo = (next: number, at?: { x: number; y: number }) => {
    const z = clampZoom(next)
    const el = inner.current
    if (scroller && el && el.offsetWidth > 0) {
      const a = local(at)
      anchor.current = {
        fx: (scroller.scrollLeft + a.x - el.offsetLeft) / el.offsetWidth,
        fy: (scroller.scrollTop + a.y - el.offsetTop) / el.offsetHeight,
        ax: a.x,
        ay: a.y,
      }
    }
    setZoom(z)
  }

  useLayoutEffect(() => {
    const a = anchor.current
    const el = inner.current
    const sc = scrollRef.current
    if (!a || !sc || !el) return
    anchor.current = null
    sc.scrollLeft = a.fx * el.offsetWidth + el.offsetLeft - a.ax
    sc.scrollTop = a.fy * el.offsetHeight + el.offsetTop - a.ay
  }, [zoom])

  const toggle = (at?: { x: number; y: number }) => zoomTo(zoom > 1.05 ? 1 : Math.max(2, widthZoom), at)

  // Touch: pinch to zoom, double-tap to zoom, swipe between images at zoom 1. Native listeners,
  // since a pinch has to preventDefault (React's touch handlers are passive).
  const latest = useRef({ zoom, zoomTo, toggle, onSwipe })
  useLayoutEffect(() => {
    latest.current = { zoom, zoomTo, toggle, onSwipe }
  })
  useEffect(() => {
    if (!scroller) return
    let pinch: { d: number; z: number } | null = null
    let tap: { x: number; y: number; t: number } | null = null
    let lastTap: { x: number; y: number; t: number } | null = null
    const dist = (ts: TouchList) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY)
    const onStart = (e: TouchEvent) => {
      lastTouch.current = Date.now()
      if (e.touches.length === 2) {
        pinch = { d: dist(e.touches) || 1, z: latest.current.zoom }
        tap = null
      } else if (e.touches.length === 1) {
        tap = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
      }
    }
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      const [a, b] = [e.touches[0], e.touches[1]]
      latest.current.zoomTo((pinch.z * dist(e.touches)) / pinch.d, {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
      })
    }
    const onEnd = (e: TouchEvent) => {
      lastTouch.current = Date.now()
      if (e.touches.length < 2) pinch = null
      const end = e.changedTouches[0]
      if (!tap || !end || e.touches.length > 0) return
      const dx = end.clientX - tap.x
      const dy = end.clientY - tap.y
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - tap.t < 300) {
        if (
          lastTap &&
          Date.now() - lastTap.t < 320 &&
          Math.hypot(end.clientX - lastTap.x, end.clientY - lastTap.y) < 30
        ) {
          e.preventDefault()
          latest.current.toggle({ x: end.clientX, y: end.clientY })
          lastTap = null
        } else {
          lastTap = { x: end.clientX, y: end.clientY, t: Date.now() }
        }
      } else if (latest.current.zoom <= 1.05 && Math.abs(dx) > 60 && Math.abs(dy) < 60) {
        latest.current.onSwipe(dx < 0 ? 1 : -1)
      }
      tap = null
    }
    // Ctrl + wheel, which is also a trackpad pinch on desktop.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      latest.current.zoomTo(latest.current.zoom * Math.exp(-e.deltaY / 120), { x: e.clientX, y: e.clientY })
    }
    scroller.addEventListener('touchstart', onStart, { passive: true })
    scroller.addEventListener('touchmove', onMove, { passive: false })
    scroller.addEventListener('touchend', onEnd, { passive: false })
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      scroller.removeEventListener('touchstart', onStart)
      scroller.removeEventListener('touchmove', onMove)
      scroller.removeEventListener('touchend', onEnd)
      scroller.removeEventListener('wheel', onWheel)
    }
  }, [scroller])

  const zoomed = zoom > 1.05
  const controls: ZoomControls = {
    level: zoom,
    in: () => zoomTo(zoom * STEP),
    out: () => zoomTo(zoom / STEP < 1.1 ? 1 : zoom / STEP),
  }

  return (
    <>
      <ViewerHeader title={title} subtitle={subtitle} onClose={onClose} zoom={controls} />
      <div className="relative min-h-0 flex-1">
        <div
          ref={(el) => {
            scrollRef.current = el
            setScroller(el)
          }}
          data-testid="viewer-stage"
          role="group"
          aria-label={image.alt}
          tabIndex={0} // keyboard: arrows pan when zoomed, + / - zoom, 0 resets
          onKeyDown={(e) => {
            if (e.key === '+' || e.key === '=') zoomTo(zoom * STEP)
            else if (e.key === '-') zoomTo(zoom / STEP < 1.1 ? 1 : zoom / STEP)
            else if (e.key === '0') zoomTo(1)
            else if (zoomed && e.key.startsWith('Arrow')) e.stopPropagation() // pan, don't change image
          }}
          className={cn(
            'absolute inset-0 flex overflow-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in',
          )}
          style={{ padding: PAD }}
          onDoubleClick={(e) => {
            if (Date.now() - lastTouch.current < 600) return // handled as a double-tap
            toggle({ x: e.clientX, y: e.clientY })
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0 || !zoomed || !scroller) return
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              left: scroller.scrollLeft,
              top: scroller.scrollTop,
              moved: false,
            }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d || !scroller) return
            const s = scroller.getBoundingClientRect().width / (scroller.offsetWidth || 1) || 1
            const dx = (e.clientX - d.x) / s
            const dy = (e.clientY - d.y) / s
            if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
            scrollRef.current!.scrollLeft = d.left - dx
            scrollRef.current!.scrollTop = d.top - dy
          }}
          onPointerUp={() => {
            // keep `moved` until the click that follows, so a drag doesn't press a box
            setTimeout(() => (drag.current = null), 0)
          }}
          onPointerLeave={() => (drag.current = null)}
          onClickCapture={(e) => {
            if (drag.current?.moved) e.stopPropagation()
          }}
        >
          <div
            ref={inner}
            className="relative m-auto shrink-0 select-none"
            style={size ? { width: size.w, height: size.h } : undefined}
          >
            <img
              ref={img}
              src={image.src}
              alt={image.alt}
              draggable={false}
              onLoad={(e) =>
                setNatural({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })
              }
              className={cn('block rounded-sm', size ? 'size-full' : 'max-h-[70vh] max-w-full')}
            />
            {image.overlay}
          </div>
        </div>
        {zoomed && (
          <button
            type="button"
            onClick={() => zoomTo(1)}
            aria-label={`${t('viewer.reset')} (${Math.round(zoom * 100)}%)`}
            className="absolute bottom-3 left-1/2 z-10 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/70 px-3.5 text-label-l font-medium text-white tabular-nums shadow-e1 backdrop-blur"
          >
            <Icon name="close_fullscreen" className="size-4" />
            {Math.round(zoom * 100)}%
          </button>
        )}
      </div>
    </>
  )
}
