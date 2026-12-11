/**
 * The bench toolbar above the stage (P8-164, docs/plans/bench-ux-research.md D2): the
 * 2D/3D switch and the camera stay in view; how the bench is controlled and its tray
 * (P8-173) sit behind one "Bench tools" button, in a sheet. This keeps the stage
 * and the pour controls together on a phone (PhET's play area and control area).
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera, CameraOff, Maximize2, SlidersHorizontal } from 'lucide-react'
import { InteractionPicker } from '@/components/InteractionPicker'
import { TrayPicker } from '@/components/TrayPicker'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { useSettings, type BenchView, type ShowLabels } from '@/lib/settings'
import { flags } from '@/lib/flags'
import { cn } from '@/lib/utils'
import { STAGE_PILL } from '@/components/camera/StageChrome'

export function BenchToolbar({
  view,
  onView,
  canSwitchView,
  camera,
  onFullScreen,
  extraTools,
}: {
  view: Exclude<BenchView, 'auto'>
  onView: (v: Exclude<BenchView, 'auto'>) => void
  /** False when 3D cannot run here (no WebGL, or it failed this session). */
  canSwitchView: boolean
  /** The camera overlay switch, when the 3D bench can show one. */
  camera?: { on: boolean; onChange: (on: boolean) => void }
  /** Opens the bench full screen, without the camera (the stage over the bench's own backdrop). */
  onFullScreen?: () => void
  /** More rows for the sheet (the tray picker, P8-173). */
  extraTools?: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="bench-toolbar">
      {canSwitchView && (
        <div className="flex items-center gap-2">
          <span id="bench-view-label" className="text-sm font-semibold text-ink-soft">
            {t('player.benchView')}
          </span>
          <Segmented
            className="w-32"
            aria-labelledby="bench-view-label"
            options={[
              { value: '2d', label: '2D' },
              { value: '3d', label: '3D' },
            ]}
            value={view}
            onChange={onView}
          />
        </div>
      )}
      <div className="ml-auto flex items-center gap-2">
        {onFullScreen && (
          <Button
            variant="outline"
            size="sm"
            className="min-w-12"
            aria-label={t('player.fullScreen')}
            title={t('player.fullScreen')}
            onClick={onFullScreen}
          >
            <Maximize2 className="size-5" aria-hidden />
            <span className="sr-only">{t('player.fullScreenShort')}</span>
          </Button>
        )}
        {camera && (
          <Button
            variant={camera.on ? 'secondary' : 'outline'}
            size="sm"
            aria-label={t(camera.on ? 'player.cameraOverlayStop' : 'player.cameraOverlayStart')}
            onClick={() => camera.onChange(!camera.on)}
          >
            {camera.on ? (
              <CameraOff className="size-5" aria-hidden />
            ) : (
              <Camera className="size-5" aria-hidden />
            )}
            <span className="max-sm:sr-only">{t('player.cameraShort')}</span>
          </Button>
        )}
        <Button variant="outline" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <SlidersHorizontal className="size-5" aria-hidden />
          <span>{t('player.benchTools')}</span>
        </Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('player.benchTools')}>
        <div className="space-y-5">
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-soft">{t('player.benchToolsControl')}</h3>
            <InteractionPicker />
            <p className="text-sm text-ink-muted">{t('player.benchToolsControlHint')}</p>
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-ink-soft">{t('settings.tray')}</h3>
            <TrayPicker />
            <p className="text-sm text-ink-muted">{t('settings.trayHint')}</p>
          </section>
          {flags.fullscreenCamera && <ShowLabelsPicker />}
          {extraTools}
        </div>
      </Sheet>
    </div>
  )
}

/** Show labels: On, Only on tap, or Off (P8-291). */
function ShowLabelsPicker() {
  const { t } = useTranslation()
  const value = useSettings((s) => s.showLabels)
  const update = useSettings((s) => s.update)
  return (
    <section className="space-y-2">
      <h3 id="show-labels" className="text-sm font-bold text-ink-soft">
        {t('labels.show')}
      </h3>
      <Segmented<ShowLabels>
        aria-labelledby="show-labels"
        options={[
          { value: 'on', label: t('labels.show_on') },
          { value: 'tap', label: t('labels.show_tap') },
          { value: 'off', label: t('labels.show_off') },
        ]}
        value={value}
        onChange={(v) => update({ showLabels: v })}
      />
      <p className="text-sm text-ink-muted">{t('labels.showHint')}</p>
    </section>
  )
}

/**
 * The bench's switches in the full-screen stage's top row: 2D or 3D, and the camera, so a
 * group changes the view without leaving full screen.
 */
export function StageViewSwitch({
  view,
  onView,
  canSwitchView,
  camera,
}: {
  view: Exclude<BenchView, 'auto'>
  onView: (v: Exclude<BenchView, 'auto'>) => void
  canSwitchView: boolean
  camera?: { on: boolean; onChange: (on: boolean) => void }
}) {
  const { t } = useTranslation()
  return (
    <>
      {canSwitchView && (
        <div
          role="group"
          aria-label={t('player.benchView')}
          className="flex gap-1 phone-land:flex-col"
        >
          {(['2d', '3d'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => onView(v)}
              className={cn(STAGE_PILL, view === v && 'bg-white text-[#141424]')}
            >
              {v.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      {camera && (
        <button
          type="button"
          aria-pressed={camera.on}
          aria-label={t(camera.on ? 'player.cameraOverlayStop' : 'player.cameraOverlayStart')}
          onClick={() => camera.onChange(!camera.on)}
          className={cn(STAGE_PILL, camera.on && 'bg-white text-[#141424]')}
        >
          {camera.on ? (
            <CameraOff className="size-5" aria-hidden />
          ) : (
            <Camera className="size-5" aria-hidden />
          )}
          <span className="max-sm:sr-only phone-land:sr-only">{t('player.cameraShort')}</span>
        </button>
      )}
    </>
  )
}
