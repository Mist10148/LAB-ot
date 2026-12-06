import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Camera, CameraOff, CheckCircle2, ClipboardCheck, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { materialById, tr } from '@/content'
import type { Lesson, Mode } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { seenEnough, type KitStatus } from '../kitGate'

/**
 * Full Kit materials check (P5-10), shown before the first step. The group ticks each
 * required item, or accepts what the camera saw; a camera scan is optional. It is a
 * preparation aid for the group and supports the teacher's plan for the lesson.
 */
export function KitCheck({
  lesson,
  status,
  scanning,
  cameraAvailable,
  otherModes,
  onToggle,
  onAcceptSeen,
  onScan,
  onStopScan,
  onStart,
  onSwitch,
}: {
  lesson: Lesson
  status: KitStatus
  scanning: boolean
  /** This device can use a camera (the scan is offered only then). */
  cameraAvailable: boolean
  /** Modes this session may continue in (lesson support, teacher assignment, device). */
  otherModes: Mode[]
  onToggle: (id: string, confirmed: boolean) => void
  onAcceptSeen: (id: string) => void
  onScan: () => void
  onStopScan: () => void
  onStart: () => void
  /** Continue this session in another mode, keeping its progress (P5-11). */
  onSwitch: (mode: Mode) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const nameOf = (id: string) => tr(lesson.materials.find((m) => m.id === id)?.name, locale)
  const required = status.items.filter((i) => i.required)
  const optional = status.items.filter((i) => !i.required)

  const row = (i: (typeof status.items)[number]) => {
    const name = nameOf(i.id)
    const icon = materialById.get(
      lesson.materials.find((m) => m.id === i.id)?.materialIds[0] ?? '',
    )?.icon
    return (
      <li
        key={i.id}
        className={cn(
          'space-y-1.5 rounded-xl border p-2.5',
          i.confirmed
            ? 'border-green-200 bg-green-50 dark:bg-green-950/40'
            : i.required
              ? 'border-amber-200 bg-amber-50 dark:bg-amber-950/40'
              : 'border-line bg-surface',
        )}
      >
        <label className="flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5 shrink-0"
            checked={i.confirmed}
            onChange={(e) => onToggle(i.id, e.target.checked)}
          />
          <span aria-hidden className="text-xl">
            {icon}
          </span>
          <span className="flex-1">{name}</span>
          <span className="text-sm">{t('kitCheck.qty', { n: i.quantity })}</span>
        </label>
        {!i.confirmed && i.seen > 0 && (
          <div className="flex flex-wrap items-center gap-2 pl-7 text-sm">
            <span>
              {seenEnough(i)
                ? t('kitCheck.seen', { n: i.seen })
                : t('kitCheck.seenSome', { n: i.seen, total: i.quantity })}
            </span>
            {seenEnough(i) && (
              <Button size="sm" variant="outline" onClick={() => onAcceptSeen(i.id)}>
                <CheckCircle2 className="size-4" aria-hidden /> {t('kitCheck.acceptSeen')}
                <span className="sr-only">: {name}</span>
              </Button>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ClipboardCheck className="size-5 text-accent-ink" aria-hidden /> {t('kitCheck.title')}
        </h2>
        <p>{t('kitCheck.intro')}</p>
        <p className="text-sm text-ink-muted">{t('kitCheck.aid')}</p>
      </div>

      {cameraAvailable && (
        <div className="flex flex-wrap items-center gap-2">
          {scanning ? (
            <Button variant="outline" onClick={onStopScan}>
              <CameraOff className="size-4" aria-hidden /> {t('kitCheck.stopScan')}
            </Button>
          ) : (
            <Button variant="outline" onClick={onScan}>
              <Camera className="size-4" aria-hidden /> {t('kitCheck.scan')}
            </Button>
          )}
          <span className="text-sm text-ink-muted">{t('kitCheck.scanNote')}</span>
        </div>
      )}

      <section className="space-y-2" aria-labelledby="kit-required">
        <h3 id="kit-required" className="text-sm font-bold uppercase text-ink-soft">
          {t('kitCheck.required')}
        </h3>
        <ul className="space-y-2">{required.map(row)}</ul>
      </section>
      {optional.length > 0 && (
        <section className="space-y-2" aria-labelledby="kit-optional">
          <h3 id="kit-optional" className="text-sm font-bold uppercase text-ink-soft">
            {t('kitCheck.optional')}
          </h3>
          <ul className="space-y-2">{optional.map(row)}</ul>
        </section>
      )}

      <div role="status" className="space-y-2">
        {status.ready ? (
          <p className="font-semibold">{t('kitCheck.ready')}</p>
        ) : (
          <>
            <p className="font-semibold">{t('kitCheck.missingTitle')}</p>
            <ul className="list-disc space-y-0.5 pl-5">
              {status.missing.map((i) => (
                <li key={i.id}>
                  {i.seen > 0 && i.seen < i.quantity
                    ? t('kitCheck.missingShort', {
                        item: nameOf(i.id),
                        n: i.quantity,
                        seen: i.seen,
                      })
                    : t('kitCheck.missingItem', { item: nameOf(i.id), n: i.quantity })}
                </li>
              ))}
            </ul>
            <p className="text-sm">{t('kitCheck.missingHelp')}</p>
          </>
        )}
      </div>

      {!status.ready && (
        <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
          {otherModes.length > 0 ? (
            <>
              <p className="text-sm font-semibold">{t('kitCheck.otherModes')}</p>
              <p className="text-sm">{t('kitCheck.switchKeeps')}</p>
              <div className="flex flex-wrap gap-2">
                {otherModes.map((m) => (
                  <Button key={m} variant="outline" size="sm" onClick={() => onSwitch(m)}>
                    {t('kitCheck.switchTo', { mode: t(`lessons.mode_${m}`) })}
                  </Button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{t('kitCheck.noOtherMode')}</p>
              <p className="text-sm">{t('kitCheck.noOtherModeHelp')}</p>
              <Link
                to={`/lessons/${lesson.id}/kit`}
                className="inline-block text-sm font-semibold text-accent-ink underline"
              >
                {t('kitCheck.kitGuide')}
              </Link>
            </>
          )}
        </div>
      )}

      <Button size="lg" block onClick={onStart} disabled={!status.ready}>
        <Play className="size-5" aria-hidden /> {t('kitCheck.start')}
      </Button>
    </Card>
  )
}
