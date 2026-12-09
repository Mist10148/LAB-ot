/**
 * The full-screen camera stage (P8-283, docs/plans/camera-ar-layout.md). When `active`, its
 * children fill the screen over a black backdrop, inside the safe areas, and the lesson's
 * bottom bar (Back, Ask, Check, Next) stays on top of it. Esc or the Exit button leaves,
 * and focus goes back to where it was.
 *
 * When not active it is a plain block, so turning the stage on or off never re-mounts the
 * bench under it (the 3D canvas and the camera keep running). With the flag off it adds no
 * element at all, so the demo build's pages are exactly as before.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { flags } from '@/lib/flags'
import { cn } from '@/lib/utils'

/** The lesson's bottom bar, which the stage leaves room for (PlayerPage). */
export const STAGE_BAR = '[data-player-bar]'

export function CameraStage(props: { active: boolean; onExit: () => void; children: ReactNode }) {
  if (!flags.fullscreenCamera) return <>{props.children}</>
  return <Stage {...props} />
}

function Stage({
  active,
  onExit,
  children,
}: {
  active: boolean
  onExit: () => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const exitRef = useRef<HTMLButtonElement>(null)
  const exit = useRef(onExit)
  useEffect(() => {
    exit.current = onExit
  }, [onExit])
  const bar = useBarHeight(active)

  // Focus moves into the stage on entry and back out on exit.
  useEffect(() => {
    if (!active) return
    const before = document.activeElement as HTMLElement | null
    exitRef.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [active])

  // Esc leaves, unless a dialog on top (Bench tools, the AI panel) is handling it.
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      e.preventDefault()
      exit.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  // The page under the stage does not scroll while it is open.
  useEffect(() => {
    if (!active) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.dataset.cameraStage = 'on'
    return () => {
      document.body.style.overflow = prev
      delete document.body.dataset.cameraStage
    }
  }, [active])

  return (
    <div
      ref={box}
      role={active ? 'region' : undefined}
      aria-label={active ? t('camStage.label') : undefined}
      data-testid={active ? 'camera-stage' : undefined}
      className={cn(
        active ? 'camera-stage fixed inset-x-0 top-0 z-40 flex flex-col bg-black' : 'space-y-3',
      )}
      style={
        active
          ? {
              bottom: bar,
              paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
              paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
              paddingBottom: bar ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-bottom))',
            }
          : undefined
      }
    >
      {active && (
        <div className="mb-2 flex items-center gap-2">
          <button
            ref={exitRef}
            type="button"
            onClick={() => exit.current()}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 border-white/80 bg-black/70 px-4 text-sm font-bold text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden />
            {t('camStage.exit')}
          </button>
          <p className="truncate text-sm font-semibold text-white/90">{t('camStage.title')}</p>
        </div>
      )}
      {children}
    </div>
  )
}

/** The height of the lesson's bottom bar, so the stage stops above it. 0 when there is none. */
function useBarHeight(active: boolean): number {
  const [h, setH] = useState(0)
  useEffect(() => {
    if (!active) return
    const el = document.querySelector<HTMLElement>(STAGE_BAR)
    if (!el) return
    const measure = () => setH(el.getBoundingClientRect().height)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [active])
  return active ? h : 0
}

/**
 * The bench's controls as a sheet over the bottom of the picture: a handle that shows or
 * hides them, so the camera can have the whole screen. When the stage is off it is a plain
 * box and the controls sit under the bench as before.
 */
export function StageSheet({
  active,
  children,
  spacing = 'space-y-2',
}: {
  active: boolean
  children: ReactNode
  /** The gap between the controls when they sit under the picture. */
  spacing?: string
}) {
  if (!flags.fullscreenCamera) return <>{children}</>
  return (
    <Sheetish active={active} spacing={spacing}>
      {children}
    </Sheetish>
  )
}

/** A block that becomes the stage's picture area when active (PlayerPage's lesson camera). */
export function StageBox({ active, children }: { active: boolean; children: ReactNode }) {
  if (!flags.fullscreenCamera) return <>{children}</>
  return <div className={active ? 'relative min-h-0 flex-1' : 'space-y-3'}>{children}</div>
}

function Sheetish({
  active,
  children,
  spacing,
}: {
  active: boolean
  children: ReactNode
  spacing: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(true)
  if (!active) return <div className={spacing}>{children}</div>
  return (
    <div
      data-testid="stage-sheet"
      className="absolute inset-x-0 bottom-0 z-20 mx-auto max-h-[55%] w-full max-w-[560px] overflow-y-auto rounded-t-2xl bg-surface/95 px-3 pb-3 shadow-lg"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="sticky top-0 z-10 flex min-h-11 w-full flex-col items-center justify-center gap-1 bg-surface/95 text-sm font-semibold text-ink-soft"
      >
        <span aria-hidden className="h-1.5 w-10 rounded-full bg-line" />
        {t(open ? 'camStage.hideControls' : 'camStage.showControls')}
      </button>
      <div className="space-y-2" hidden={!open}>
        {children}
      </div>
    </div>
  )
}
