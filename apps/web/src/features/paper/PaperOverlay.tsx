import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  SHEET_MM,
  type PaperSetup,
} from '../../../../../supabase/functions/_shared/paper-setups.ts'
import type { PixelImage } from './scan'

/**
 * A checked drawing marked on the straightened photo of its page (P7-31): a box and a
 * label for each apparatus and an arrow for each pour, in the page's own millimetres, so
 * it lines up with the straightened photo whatever angle the photo was taken at.
 *
 * It is a still photo, not live: nothing follows the page after the shot. Moving the page
 * means taking a new photo (or using the on-screen bench). The photo and the marks stay on
 * this device. The caller shows it only for a setup that passed the active step's check.
 */
export function PaperOverlay({ page, setup }: { page: PixelImage; setup: PaperSetup }) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const marker = useId().replace(/:/g, '')

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || typeof ImageData === 'undefined') return
    canvas.width = page.width
    canvas.height = page.height
    ctx.putImageData(new ImageData(new Uint8ClampedArray(page.data), page.width, page.height), 0, 0)
  }, [page])

  const byId = new Map(setup.apparatus.map((a) => [a.id, a]))
  const centre = (id: string) => {
    const a = byId.get(id)
    return a ? { x: a.x + a.w / 2, y: a.y + a.h / 2 } : null
  }
  const pours = setup.relations.flatMap((r) => {
    if (r.type !== 'flow') return []
    const from = centre(r.from)
    const to = centre(r.to)
    return from && to ? [{ from, to }] : []
  })

  return (
    <figure className="space-y-2" data-paper-overlay>
      <div className="relative mx-auto w-full max-w-sm">
        <canvas
          ref={canvasRef}
          aria-hidden
          className="block h-auto w-full rounded-lg border border-line bg-white"
          style={{ aspectRatio: `${SHEET_MM.w} / ${SHEET_MM.h}` }}
        />
        <svg
          viewBox={`0 0 ${SHEET_MM.w} ${SHEET_MM.h}`}
          role="img"
          aria-label={t('paper.overlayAlt')}
          className="absolute inset-0 h-full w-full"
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
              <path d="M0 0 L10 5 L0 10 z" fill="#0b6b3a" />
            </marker>
          </defs>
          {setup.apparatus.map((a) => (
            <g key={a.id} data-overlay-item={a.id}>
              <rect
                x={a.x}
                y={a.y}
                width={a.w}
                height={a.h}
                fill="#ffffff"
                fillOpacity={0.35}
                stroke="#0b6b3a"
                strokeWidth={1}
                rx={1.5}
              />
              <text
                x={a.x + a.w / 2}
                y={a.y - 1.5}
                textAnchor="middle"
                fontSize={6}
                fontWeight={700}
                fill="#073d21"
                stroke="#ffffff"
                strokeWidth={1.6}
                paintOrder="stroke"
              >
                {a.label || a.type}
              </text>
            </g>
          ))}
          {pours.map((p, i) => (
            <line
              key={i}
              className="paper-flow"
              data-overlay-flow
              x1={p.from.x}
              y1={p.from.y}
              x2={p.to.x}
              y2={p.to.y}
              stroke="#0b6b3a"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              markerEnd={`url(#${marker})`}
            />
          ))}
        </svg>
      </div>
      <figcaption className="text-sm text-ink-muted">{t('paper.overlayPhotoNote')}</figcaption>
    </figure>
  )
}
