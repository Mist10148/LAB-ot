import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Radio, VideoOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCamera } from '@/features/camera/useCamera'
import type { Homography } from '@/features/markers/homography'
import type { PaperSetup } from '../../../../../supabase/functions/_shared/paper-setups.ts'
import { sheetToFrame } from './sheetTrack'
import { usePaperTracking } from './usePaperTracking'

/** How long the sheet may stay unseen before the screen suggests the photo or the bench. */
const HARD_MS = 15000

/**
 * The checked drawing drawn live over the printed sheet (P7-07): labels for each item and
 * an arrow for each pour, placed on the page as the camera sees it. Only printed sheets
 * (four corner marks) can be followed; a plain page cannot. The caller renders this only
 * for a drawing that passed the active step's check. If the sheet is lost the labels are
 * hidden and the screen says how to find it again; if the phone cannot keep up there is
 * the photo view and the on-screen bench. It owns one camera stream, released on stop and
 * on leaving; nothing is stored or sent.
 */
export function PaperLive({
  setup,
  on,
  onChange,
  onFallback,
}: {
  setup: PaperSetup
  /** Whether the live view is on; the parent turns it off when another view needs the camera. */
  on: boolean
  onChange: (on: boolean) => void
  /** Do the step on the on-screen bench instead. */
  onFallback: () => void
}) {
  const { t } = useTranslation()
  const camera = useCamera()
  const { start, stop } = camera
  const video = camera.status === 'on' ? camera.videoRef.current : null
  const track = usePaperTracking(video, on && camera.status === 'on')
  const [hard, setHard] = useState(false)

  // One camera, owned here: on starts it, off (or leaving) releases it.
  useEffect(() => {
    if (on) void start()
    else stop()
  }, [on, start, stop])

  useEffect(() => {
    if (!on || track.status === 'tracking') {
      setHard(false)
      return
    }
    const id = window.setTimeout(() => setHard(true), HARD_MS)
    return () => window.clearTimeout(id)
  }, [on, track.status])

  const denied = camera.status === 'denied'
  const noCamera = camera.status === 'unsupported' || camera.status === 'error'
  const unavailable = track.status === 'unavailable'

  return (
    <div className="space-y-2 notebook rounded-[20px] border border-line p-3 pl-9" data-paper-live>
      <p className="text-sm text-ink-muted">{t('paper.liveNote')}</p>
      {!on ? (
        <Button variant="secondary" onClick={() => onChange(true)}>
          <Radio className="size-4" aria-hidden /> {t('paper.liveStart')}
        </Button>
      ) : (
        <Button variant="outline" onClick={() => onChange(false)}>
          <VideoOff className="size-4" aria-hidden /> {t('paper.liveStop')}
        </Button>
      )}
      {denied && <p role="status">{t('paper.cameraDenied')}</p>}
      {(noCamera || unavailable) && (
        <p role="status" className="font-semibold">
          {t('paper.liveUnavailable')}{' '}
          <button type="button" className="underline" onClick={onFallback}>
            {t('paper.fallback')}
          </button>
        </p>
      )}
      {on && !denied && !noCamera && !unavailable && (
        <div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-black">
          <video
            ref={camera.videoRef}
            muted
            playsInline
            aria-hidden
            className="block h-auto w-full object-contain"
            style={{ aspectRatio: '3 / 4' }}
          />
          {track.status === 'tracking' && track.homography && (
            <LiveMarks setup={setup} h={track.homography} size={track.video} />
          )}
        </div>
      )}
      {on && track.status === 'searching' && (
        <p role="status">{hard ? t('paper.liveHard') : t('paper.liveSearching')}</p>
      )}
      {on && track.status === 'lost' && <p role="status">{t('paper.liveLost')}</p>}
    </div>
  )
}

/** The labels and pours, placed on the page by the sheet's pose in this frame. */
export function LiveMarks({
  setup,
  h,
  size,
}: {
  setup: PaperSetup
  h: Homography
  size: { width: number; height: number }
}) {
  const { t } = useTranslation()
  const marker = useId().replace(/:/g, '')
  const byId = new Map(setup.apparatus.map((a) => [a.id, a]))
  const centre = (id: string) => {
    const a = byId.get(id)
    return a ? sheetToFrame(h, { x: a.x + a.w / 2, y: a.y + a.h / 2 }) : null
  }
  const pours = setup.relations.flatMap((r) => {
    if (r.type !== 'flow') return []
    const from = centre(r.from)
    const to = centre(r.to)
    return from && to ? [{ from, to }] : []
  })
  const unit = size.width / 40
  return (
    <svg
      viewBox={`0 0 ${size.width} ${size.height}`}
      role="img"
      aria-label={t('paper.liveAlt')}
      className="absolute inset-0 h-full w-full"
      data-live-marks
    >
      <defs>
        <marker
          id={marker}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0 0 L10 5 L0 10 z" fill="#35e08a" />
        </marker>
      </defs>
      {setup.apparatus.map((a) => {
        const quad = [
          { x: a.x, y: a.y },
          { x: a.x + a.w, y: a.y },
          { x: a.x + a.w, y: a.y + a.h },
          { x: a.x, y: a.y + a.h },
        ].map((p) => sheetToFrame(h, p))
        const top = sheetToFrame(h, { x: a.x + a.w / 2, y: a.y })
        return (
          <g key={a.id} data-live-item={a.id}>
            <polygon
              points={quad.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#35e08a"
              strokeWidth={unit * 0.25}
            />
            <text
              x={top.x}
              y={top.y - unit * 0.4}
              textAnchor="middle"
              fontSize={unit * 1.3}
              fontWeight={700}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={unit * 0.3}
              paintOrder="stroke"
            >
              {a.label || a.type}
            </text>
          </g>
        )
      })}
      {pours.map((p, i) => (
        <line
          key={i}
          className="paper-flow"
          data-live-flow
          x1={p.from.x}
          y1={p.from.y}
          x2={p.to.x}
          y2={p.to.y}
          stroke="#35e08a"
          strokeWidth={unit * 0.35}
          strokeDasharray={`${unit} ${unit * 0.7}`}
          markerEnd={`url(#${marker})`}
        />
      ))}
    </svg>
  )
}
