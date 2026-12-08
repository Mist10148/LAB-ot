import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Crop,
  ImageUp,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { grabFrame, useCamera } from '@/features/camera/useCamera'
import { detectPageEdges, type Quad } from './pageEdges'
import { PageCorners } from './PageCorners'
import {
  scanPhoto,
  straightenPage,
  type PhotoScan,
  type PixelImage,
  type ScanMethod,
  type ScanSuccess,
} from './scan'

/** Longest side used for scanning; enough for 3 px/mm on A4 while staying quick on phones. */
const MAX_SIDE = 1600

/** Decode a chosen photo into pixels on the device. Nothing is uploaded or kept. */
export async function decodeImageFile(file: File, maxSide = MAX_SIDE): Promise<PixelImage> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('no 2d context')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return ctx.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
}

type Source = 'camera' | 'file'
type View =
  | { kind: 'idle' }
  | { kind: 'checking'; source: Source }
  | { kind: 'result'; source: Source; result: ScanSuccess; photo: PixelImage }
  | {
      kind: 'failed'
      source: Source
      failure: Extract<PhotoScan, { kind: 'failed' }>['failure']
      photo: PixelImage
    }
  | {
      kind: 'corners'
      source: Source
      photo: PixelImage
      guess: Quad | null
      why: 'uncertain' | 'not_found' | 'adjust' | 'manual'
      /** A new outline, so the corner picker starts again from it. */
      seq: number
    }
  | { kind: 'imageError' }

/**
 * Paper Mode scan (P7-03, P7-22): photograph the page with the rear camera, or pick a
 * photo. A printed setup sheet is found by its four corner markers (the reliable route);
 * plain notebook or scratch paper by its edges, or by the four corners the students tap
 * when the edges are unclear. The page is straightened on the device from that one photo.
 * The camera stops after each capture and whenever this view closes.
 */
export function PaperScan({
  onFallback,
  onScanned,
  onCameraStart,
  decode = decodeImageFile,
}: {
  /** Do the step on the on-screen bench instead (no printer or camera needed). */
  onFallback: () => void
  /** The straightened page after a successful scan, or null when a new scan starts. */
  onScanned?: (page: PixelImage | null, method?: ScanMethod) => void
  /** The scan is about to open the camera: any live view must let go of it first (P7-07). */
  onCameraStart?: () => void
  /** Injectable for tests; defaults to decoding with the browser. */
  decode?: (file: File) => Promise<PixelImage>
}) {
  const { t } = useTranslation()
  const camera = useCamera()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [view, setView] = useState<View>({ kind: 'idle' })
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const seq = useRef(0)

  function analyse(photo: PixelImage, source: Source) {
    setView({ kind: 'checking', source })
    onScanned?.(null)
    // Let the "checking" message paint before the synchronous scan runs.
    setTimeout(() => {
      if (!alive.current) return
      const out = scanPhoto(photo)
      if (out.kind === 'page') {
        setView({ kind: 'result', source, result: out.result, photo })
        onScanned?.(out.result.page, out.result.method)
      } else if (out.kind === 'corners')
        setView({
          kind: 'corners',
          source,
          photo,
          guess: out.guess,
          why: out.guess ? 'uncertain' : 'not_found',
          seq: ++seq.current,
        })
      else setView({ kind: 'failed', source, failure: out.failure, photo })
    }, 0)
  }

  /** Straighten from the corners the students marked; a problem keeps the picker open. */
  function applyCorners(source: Source, photo: PixelImage, corners: Quad) {
    const out = straightenPage(photo, corners, 'corners')
    if (!out.ok) return out.problem
    setView({ kind: 'result', source, result: out, photo })
    onScanned?.(out.page, out.method)
    return null
  }

  function capture() {
    const video = camera.videoRef.current
    const frame = video ? grabFrame(video, MAX_SIDE) : null
    camera.stop()
    if (!frame) {
      setView({ kind: 'imageError' })
      return
    }
    analyse(frame, 'camera')
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // the same photo can be picked again after a retry
    if (!file) return
    camera.stop()
    setView({ kind: 'checking', source: 'file' })
    try {
      const pixels = await decode(file)
      if (alive.current) analyse(pixels, 'file')
    } catch {
      if (alive.current) setView({ kind: 'imageError' })
    }
  }

  function again(source: Source) {
    setView({ kind: 'idle' })
    if (source === 'camera') {
      onCameraStart?.()
      void camera.start()
    } else fileRef.current?.click()
  }

  const cameraBlocked = camera.status === 'denied' || camera.status === 'unsupported'
  const cameraOn = camera.status === 'on' || camera.status === 'starting'

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">{t('paper.privacy')}</p>

      <div className={cameraOn ? 'space-y-3' : 'hidden'}>
        <div className="overflow-hidden rounded-2xl bg-slate-900">
          <video
            ref={camera.videoRef}
            className="block w-full"
            playsInline
            muted
            aria-label={t('player.camera')}
          />
        </div>
        <p className="text-sm">{t('paper.aimHint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={capture} disabled={camera.status !== 'on'}>
            <Camera className="size-4" aria-hidden /> {t('paper.capture')}
          </Button>
          <Button variant="outline" onClick={camera.stop}>
            <CameraOff className="size-4" aria-hidden /> {t('paper.stopCamera')}
          </Button>
        </div>
      </div>

      {!cameraOn && view.kind !== 'checking' && (
        <div className="flex flex-wrap gap-2">
          {!cameraBlocked && (
            <Button
              onClick={() => {
                setView({ kind: 'idle' })
                onCameraStart?.()
                void camera.start()
              }}
            >
              <Camera className="size-4" aria-hidden /> {t('paper.useCamera')}
            </Button>
          )}
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <ImageUp className="size-4" aria-hidden /> {t('paper.choose')}
          </Button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={t('paper.choose')}
        onChange={onFile}
      />

      {camera.status === 'denied' && <p role="status">{t('paper.cameraDenied')}</p>}
      {(camera.status === 'unsupported' || camera.status === 'error') && (
        <p role="status">{t('paper.cameraUnavailable')}</p>
      )}
      {view.kind === 'checking' && <p role="status">{t('paper.checking')}</p>}
      {view.kind === 'imageError' && <p role="alert">{t('paper.imageError')}</p>}

      {view.kind === 'result' && (
        <ScanSuccessView
          result={view.result}
          onAgain={() => again(view.source)}
          againLabel={t(view.source === 'camera' ? 'paper.recapture' : 'paper.chooseAnother')}
          onAdjust={
            view.result.method === 'markers'
              ? undefined
              : () =>
                  setView({
                    kind: 'corners',
                    source: view.source,
                    photo: view.photo,
                    guess: view.result.corners,
                    why: 'adjust',
                    seq: ++seq.current,
                  })
          }
        />
      )}
      {view.kind === 'corners' && (
        <>
          <PageCorners
            key={view.seq}
            photo={view.photo}
            initial={view.guess}
            why={view.why}
            onApply={(corners) => applyCorners(view.source, view.photo, corners)}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => again(view.source)}>
              <RotateCcw className="size-4" aria-hidden />{' '}
              {t(view.source === 'camera' ? 'paper.recapture' : 'paper.chooseAnother')}
            </Button>
            <Button variant="outline" onClick={onFallback}>
              {t('paper.fallback')}
            </Button>
          </div>
        </>
      )}
      {view.kind === 'failed' && (
        <div role="alert" className="space-y-3 rounded-2xl border-2 border-warn bg-surface-2 p-4">
          <p className="flex items-center gap-2 font-bold">
            <TriangleAlert className="size-5 shrink-0" aria-hidden /> {t('paper.failTitle')}
          </p>
          <p>
            {view.failure.reason === 'photo_small'
              ? t('paper.fail_photo_small')
              : t(`paper.fail_${view.failure.reason}`, {
                  found: view.failure.found.length,
                  missing: view.failure.missing.map((c) => t(`paper.corner_${c}`)).join(', '),
                })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => again(view.source)}>
              <RotateCcw className="size-4" aria-hidden /> {t('paper.retry')}
            </Button>
            {view.failure.reason !== 'photo_small' && (
              <Button
                variant="outline"
                onClick={() =>
                  setView({
                    kind: 'corners',
                    source: view.source,
                    photo: view.photo,
                    guess: detectPageEdges(view.photo)?.corners ?? null,
                    why: 'manual',
                    seq: ++seq.current,
                  })
                }
              >
                <Crop className="size-4" aria-hidden /> {t('paper.cornersManual')}
              </Button>
            )}
            <Button variant="outline" onClick={onFallback}>
              {t('paper.fallback')}
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2 border-t border-line pt-4">
        <p className="text-sm text-ink-muted">{t('paper.fallbackHint')}</p>
        <Button variant="ghost" onClick={onFallback}>
          {t('paper.fallback')}
        </Button>
      </div>
    </div>
  )
}

function ScanSuccessView({
  result,
  onAgain,
  againLabel,
  onAdjust,
}: {
  result: ScanSuccess
  onAgain: () => void
  againLabel: string
  /** Plain paper only: move the page corners on the same photo. */
  onAdjust?: () => void
}) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || typeof ImageData === 'undefined') return
    const { width, height, data } = result.page
    canvas.width = width
    canvas.height = height
    ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
  }, [result])

  return (
    <div role="status" className="space-y-3 rounded-2xl border-2 border-ok bg-surface-2 p-4">
      <p className="flex items-center gap-2 font-bold">
        <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden />{' '}
        {t(
          result.method === 'markers'
            ? 'paper.okTitle'
            : result.method === 'edges'
              ? 'paper.okTitleEdges'
              : 'paper.okTitleCorners',
        )}
      </p>
      <p>{t('paper.okBody')}</p>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t('paper.previewAlt')}
        className="mx-auto block h-auto w-full max-w-sm rounded-lg border border-line bg-white"
      />
      <p className="text-sm text-ink-muted">{t('paper.okNext')}</p>
      <div className="flex flex-wrap gap-2">
        {onAdjust && (
          <Button variant="outline" onClick={onAdjust}>
            <Crop className="size-4" aria-hidden /> {t('paper.cornersAdjust')}
          </Button>
        )}
        <Button variant="outline" onClick={onAgain}>
          <RotateCcw className="size-4" aria-hidden /> {againLabel}
        </Button>
      </div>
    </div>
  )
}
