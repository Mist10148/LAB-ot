import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Crop, Eraser, Maximize, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Point } from '../markers/homography'
import { orderCorners, quadProblem, type Quad, type QuadProblem } from './pageEdges'
import type { PixelImage } from './scan'

/**
 * Mark a plain page's four corners on the captured photo (P7-22). The suggested outline
 * (if any) is shown first; each tap adds a corner, and once all four are set a tap moves
 * the nearest one. Works on the still photo only: nothing is tracked or sent.
 */
export function PageCorners({
  photo,
  initial,
  why,
  onApply,
}: {
  photo: PixelImage
  /** Corners to start from: the edge finder's guess or the page last used. */
  initial: Quad | null
  /** Why the students are asked: an unsure outline, none found, or they chose to adjust. */
  why: 'uncertain' | 'not_found' | 'adjust' | 'manual'
  /** Called with the corners when the students ask to straighten; returns a problem or null. */
  onApply: (corners: Quad) => QuadProblem | null
}) {
  const { t } = useTranslation()
  const [points, setPoints] = useState<Point[]>(() => (initial ? [...initial] : []))
  const [problem, setProblem] = useState<QuadProblem | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || typeof ImageData === 'undefined') return
    canvas.width = photo.width
    canvas.height = photo.height
    ctx.putImageData(
      new ImageData(new Uint8ClampedArray(photo.data), photo.width, photo.height),
      0,
      0,
    )
  }, [photo])

  function tap(e: MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return
    const p = {
      x: ((e.clientX - box.left) / box.width) * photo.width,
      y: ((e.clientY - box.top) / box.height) * photo.height,
    }
    setProblem(null)
    setPoints((prev) => {
      if (prev.length < 4) return [...prev, p]
      // With four set, the tap moves the nearest corner.
      let k = 0
      prev.forEach((q, i) => {
        if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(prev[k].x - p.x, prev[k].y - p.y)) k = i
      })
      return prev.map((q, i) => (i === k ? p : q))
    })
  }

  function apply() {
    const found = quadProblem(points, photo)
    if (found) return setProblem(found)
    setProblem(onApply(orderCorners(points)))
  }

  const outline = points.length === 4 ? orderCorners(points) : points
  const r = Math.max(photo.width, photo.height) / 60

  return (
    <div className="space-y-3 rounded-2xl border-2 border-line bg-surface-2 p-4" data-page-corners>
      <p className="font-bold">{t('paper.cornersTitle')}</p>
      <p>{t(`paper.cornersIntro_${why}`)}</p>
      <div className="relative mx-auto w-full max-w-sm">
        <canvas
          ref={canvasRef}
          aria-hidden
          className="block h-auto w-full rounded-lg border border-line bg-white"
          style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
        />
        <svg
          viewBox={`0 0 ${photo.width} ${photo.height}`}
          role="img"
          aria-label={t('paper.cornersPhotoAlt', { n: points.length })}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-manipulation"
          onClick={tap}
        >
          {outline.length > 1 && (
            <polygon
              points={outline.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={outline.length === 4 ? 'rgba(12,106,96,0.15)' : 'none'}
              stroke="#0c6a60"
              strokeWidth={r / 3}
            />
          )}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={r}
              fill="#0c6a60"
              stroke="white"
              strokeWidth={r / 3}
            />
          ))}
        </svg>
      </div>
      <p role="status" className="text-sm">
        {t('paper.cornersCount', { n: points.length })}
      </p>
      {problem && (
        <p role="alert" className="flex items-start gap-2 font-semibold">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          {t(`paper.quad_${problem}`)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={apply} disabled={points.length < 4}>
          <Crop className="size-4" aria-hidden /> {t('paper.cornersApply')}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setProblem(null)
            setPoints([])
          }}
          disabled={!points.length}
        >
          <Eraser className="size-4" aria-hidden /> {t('paper.cornersClear')}
        </Button>
        {/* Without a pointer, or for a page photographed straight on that fills the frame. */}
        <Button
          variant="outline"
          onClick={() => {
            setProblem(null)
            setPoints([
              { x: 0, y: 0 },
              { x: photo.width, y: 0 },
              { x: photo.width, y: photo.height },
              { x: 0, y: photo.height },
            ])
          }}
        >
          <Maximize className="size-4" aria-hidden /> {t('paper.cornersWhole')}
        </Button>
      </div>
    </div>
  )
}
