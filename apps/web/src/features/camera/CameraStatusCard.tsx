import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Camera, CameraOff, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CameraStatus } from './useCamera'

/**
 * What to show while the camera is not on (P8-155): one card for every state, so each
 * camera view says the same thing the same way. Plain words, an icon cue, and always a
 * way forward (start, try again, or another mode), as the AR design guides advise
 * (docs/plans/bench-ux-research.md §1).
 */
export function CameraStatusCard({
  status,
  onStart,
  otherModesHref,
  className,
}: {
  status: Exclude<CameraStatus, 'on'>
  onStart: () => void
  /** Where to choose another mode (for example Virtual) when the camera cannot be used. */
  otherModesHref?: string
  className?: string
}) {
  const { t } = useTranslation()
  const message =
    status === 'denied'
      ? t('player.cameraDenied')
      : status === 'unsupported'
        ? // A plain http:// link (a laptop's LAN address): the browser hides the camera, so
          // say what fixes it instead of blaming the browser.
          t(
            typeof window !== 'undefined' && window.isSecureContext === false
              ? 'player.cameraInsecure'
              : 'player.cameraUnsupported',
          )
        : status === 'error'
          ? t('player.cameraError')
          : status === 'starting'
            ? t('player.cameraStarting')
            : null
  const blocked = status === 'denied' || status === 'unsupported' || status === 'error'
  const Icon = status === 'starting' ? Loader2 : blocked ? CameraOff : Camera
  return (
    <div
      data-testid="camera-status"
      data-status={status}
      className={cn(
        'flex aspect-video flex-col items-center justify-center gap-3 p-4 text-center text-white',
        className,
      )}
    >
      <Icon
        className={cn(
          'size-10 opacity-80',
          status === 'starting' && 'animate-spin motion-reduce:animate-none',
        )}
        aria-hidden
      />
      {message && (
        <p className="max-w-prose text-sm" role={blocked ? 'alert' : 'status'}>
          {message}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {status === 'idle' && (
          <Button variant="secondary" onClick={onStart}>
            {t('player.cameraStart')}
          </Button>
        )}
        {(status === 'denied' || status === 'error') && (
          <Button variant="secondary" onClick={onStart}>
            <RotateCcw className="size-4" aria-hidden /> {t('player.cameraRetry')}
          </Button>
        )}
        {blocked && otherModesHref && (
          <Link
            to={otherModesHref}
            className="inline-flex min-h-12 items-center rounded-2xl px-3 text-sm font-semibold underline"
          >
            {t('player.otherMode')}
          </Link>
        )}
      </div>
    </div>
  )
}
