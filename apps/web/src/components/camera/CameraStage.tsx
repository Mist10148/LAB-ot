/**
 * The full-screen camera stage (P8-283, docs/plans/camera-ar-layout.md, board F8). When
 * `active`, its children fill the whole screen edge to edge and every control floats over
 * the picture: Exit, Sound and Labels at the top (StageChrome), with the lesson's stages and
 * step when there is a lesson, and the lesson's own bar (Back, Ask, Check, Next) floating at
 * the bottom. Esc or Exit leaves, and focus goes back to where it was.
 *
 * When not active it is a plain block, so turning the stage on or off never re-mounts the
 * bench under it (the 3D canvas and the camera keep running). With the flag off it adds no
 * element at all, so the demo build's pages are exactly as before.
 */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import { flags } from '@/lib/flags'
import { cn } from '@/lib/utils'
import { setStageMuted } from '@/lib/stageMute'
import { ChevronUp } from 'lucide-react'
import { StageChrome } from './StageChrome'

/** The lesson's bottom bar, which the stage leaves room for (PlayerPage). */
export const STAGE_BAR = '[data-player-bar]'

export function CameraStage(props: {
  active: boolean
  onExit: () => void
  children: ReactNode
  /** No bench under the picture (the Finder's scan): Exit only, without Sound and Labels. */
  plain?: boolean
  /** False: the bench full screen without the camera ("Exit full screen"). */
  camera?: boolean
  /** Switches in the top row (the bench's 2D/3D and camera). */
  tools?: ReactNode
}) {
  if (!flags.fullscreenCamera) return <>{props.children}</>
  return <Stage {...props} />
}

function Stage({
  active,
  onExit,
  children,
  plain = false,
  camera = true,
  tools,
}: {
  active: boolean
  onExit: () => void
  children: ReactNode
  plain?: boolean
  camera?: boolean
  tools?: ReactNode
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const exitRef = useRef<HTMLButtonElement>(null)
  const exit = useRef(onExit)
  useEffect(() => {
    exit.current = onExit
  }, [onExit])
  const bar = useBarHeight(active)
  const top = useChromeHeight(active, box)
  // Notes outside the stage (the "Done! Next" note, toasts) place themselves by the controls.
  useEffect(() => {
    if (!active) return
    document.body.style.setProperty('--stage-top', `${top}px`)
    document.body.style.setProperty('--stage-bar', `${bar}px`)
    return () => {
      document.body.style.removeProperty('--stage-top')
      document.body.style.removeProperty('--stage-bar')
    }
  }, [active, top, bar])

  // Focus moves into the stage on entry and back out on exit.
  useEffect(() => {
    if (!active) return
    const before = document.activeElement as HTMLElement | null
    exitRef.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true })
      // Left by choosing 2D, the button that opened the stage is gone or hidden: focus goes
      // to the bench's view switch instead of the page's top. The 2D bench mounts a few
      // frames later, so try until focus lands, for up to half a second.
      let frames = 30
      const retry = () => {
        if (document.activeElement && document.activeElement !== document.body) return
        const view = document.querySelector<HTMLElement>(
          '[data-bench-view] button[aria-pressed="true"]',
        )
        if (view) view.focus({ preventScroll: true })
        else if (frames-- > 0) requestAnimationFrame(retry)
      }
      requestAnimationFrame(retry)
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
      // The Sound button only lasts while the stage is open.
      setStageMuted(false)
    }
  }, [active])

  return (
    <div
      ref={box}
      role={active ? 'region' : undefined}
      aria-label={active ? t(camera ? 'camStage.label' : 'camStage.labelFull') : undefined}
      data-testid={active ? 'camera-stage' : undefined}
      className={cn(
        // m-0: a space-y parent would otherwise give the fixed stage a bottom margin.
        active && 'camera-stage fixed inset-0 z-40 m-0 bg-black',
      )}
      // The bar floats over the picture; the sheet sits just above it.
      // The bench's own overlays (mat status, restart) sit under the top controls.
      style={
        active
          ? ({ '--stage-bar': `${bar}px`, '--stage-top': `${top}px` } as CSSProperties)
          : undefined
      }
    >
      {active && (
        <StageChrome
          onExit={() => exit.current()}
          exitRef={exitRef}
          plain={plain}
          exitLabel={t(camera ? 'camStage.exit' : 'camStage.exitFull')}
          tools={tools}
        />
      )}
      {/* Always the same wrapper, so opening or closing the stage never re-mounts the bench
          (its 3D canvas, camera and state carry on). */}
      <div className={cn(active ? 'absolute inset-0 flex flex-col' : 'space-y-3')}>{children}</div>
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
 * The height of the stage's top controls, so overlays inside the picture start under them.
 * 0 on a phone on its side, where the controls run down the sides instead.
 */
function useChromeHeight(active: boolean, box: RefObject<HTMLDivElement | null>): number {
  const [h, setH] = useState(0)
  useEffect(() => {
    if (!active) return
    const el = box.current?.querySelector<HTMLElement>('[data-testid="stage-chrome"]')
    if (!el) return
    const side =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: landscape) and (max-height: 540px)')
        : null
    const measure = () => setH(side?.matches ? 0 : el.getBoundingClientRect().height)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    side?.addEventListener?.('change', measure)
    return () => {
      ro?.disconnect()
      side?.removeEventListener?.('change', measure)
    }
  }, [active, box])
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
  defaultOpen = true,
  attention = false,
  notice = false,
}: {
  active: boolean
  children: ReactNode
  /** The gap between the controls when they sit under the picture. */
  spacing?: string
  /** Whether the sheet starts open. Closed leaves the picture the whole screen (board F8). */
  defaultOpen?: boolean
  /** Something in it the group must see (an error): the sheet opens itself. */
  attention?: boolean
  /** A recoverable bench problem is available in the sheet, without opening it. */
  notice?: boolean
}) {
  if (!flags.fullscreenCamera) return <>{children}</>
  return (
    <Sheetish
      active={active}
      spacing={spacing}
      defaultOpen={defaultOpen}
      attention={attention}
      notice={notice}
    >
      {children}
    </Sheetish>
  )
}

/**
 * Where the step's own tasks go while the stage is open: the open sheet's top. The sheet
 * offers the place; StageTasks moves its children there, so the safety reminders, the
 * checklist and what Check said are on the camera picture, not hidden behind it.
 */
const useTaskSlot = create<{ el: HTMLElement | null; asks: number }>(() => ({
  el: null,
  asks: 0,
}))

/**
 * The step's tasks (safety, checklist, Read colours, what Check said). In place on the
 * page; in the open stage's sheet while there is one (the lesson camera or the bench over
 * the camera). `attention`: something there must be done or read first (a safety reminder
 * to accept, a "Not yet"), so the sheet opens itself.
 */
export function StageTasks({
  attention = false,
  children,
}: {
  attention?: boolean
  children: ReactNode
}) {
  const el = useTaskSlot((s) => s.el)
  const on = flags.fullscreenCamera && !!el
  useEffect(() => {
    if (!on || !attention) return
    useTaskSlot.setState((s) => ({ asks: s.asks + 1 }))
    return () => useTaskSlot.setState((s) => ({ asks: s.asks - 1 }))
  }, [on, attention])
  if (on) return createPortal(children, el)
  return <>{children}</>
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
  defaultOpen,
  attention,
  notice,
}: {
  active: boolean
  children: ReactNode
  spacing: string
  defaultOpen: boolean
  attention: boolean
  notice: boolean
}) {
  const { t } = useTranslation()
  const asks = useTaskSlot((s) => s.asks)
  const need = attention || (active && asks > 0)
  // Closed, it shrinks to one pill so the picture has the screen (board F8). The lesson
  // camera's sheet starts open: it carries the step's status lines (line up the cups).
  const [open, setOpen] = useState(defaultOpen || need)
  // An error appearing opens the sheet, so it is never hidden behind the handle.
  const [seen, setSeen] = useState(need)
  if (seen !== need) {
    setSeen(need)
    if (need) setOpen(true)
  }
  // Opening is not enough on a phone: the error can sit below the sheet's fold. Bring the
  // first alert inside it into view once it has rendered.
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active || !open || !need) return
    const frame = requestAnimationFrame(() =>
      sheet.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(frame)
  }, [active, open, need])
  if (!active) return <div className={spacing}>{children}</div>
  return (
    <div
      ref={sheet}
      data-testid="stage-sheet"
      className={cn(
        'absolute inset-x-0 bottom-[calc(var(--stage-bar,0px)+0.5rem)] z-20 mx-auto border-edge bg-surface',
        // A phone on its side: by the tools column, clear of the step on the right.
        // A laptop: a floating card at the bottom right, over the picture, above the bar.
        'phone-land:right-auto phone-land:bottom-3 phone-land:left-[4.75rem] phone-land:mx-0 desk:right-[max(0.75rem,env(safe-area-inset-right))] desk:left-auto desk:mx-0',
        open
          ? 'flex max-h-[45%] w-[calc(100%-1.5rem)] max-w-[560px] flex-col overflow-hidden rounded-3xl border-[3px] shadow-drop phone-land:max-h-[calc(100%-1.5rem)] phone-land:w-[19rem] desk:max-h-[calc(100%-var(--stage-bar,0px)-9rem)] desk:w-[23.5rem]'
          : 'w-fit rounded-full border-2 px-4',
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'sticky top-0 z-10 flex min-h-12 w-full items-center justify-center gap-1.5 bg-surface text-sm font-bold text-ink',
          open && 'shrink-0 flex-col gap-1 px-3',
        )}
      >
        {open ? (
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-line" />
        ) : (
          <ChevronUp className="size-5" aria-hidden />
        )}
        {t(open ? 'camStage.hideControls' : 'camStage.showControls')}
        {notice && !open && (
          <span className="text-amber-800 dark:text-amber-200">{t('camStage.checkIssue')}</span>
        )}
      </button>
      {/* Only the inside scrolls: a thin scrollbar inside the border, not through its curve. */}
      <div
        className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3 [scrollbar-color:var(--line)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin]"
        hidden={!open}
      >
        <div
          ref={(el) => {
            useTaskSlot.setState({ el })
          }}
          data-testid="stage-tasks"
          className="space-y-3 empty:hidden"
        />
        {children}
      </div>
    </div>
  )
}
