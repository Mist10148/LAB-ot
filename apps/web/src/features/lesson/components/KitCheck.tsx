import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Camera, CameraOff, ChevronDown, Play, Repeat, ShieldAlert, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MaterialIcon } from '@/components/MaterialIcon'
import { tr } from '@/content'
import type { Lesson, Mode } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { playSfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import type { KitItem, KitStatus } from '../kitGate'
import type { SubstituteOption } from '../substitutes'
import { KitTile, splitName } from './KitTile'

/**
 * Preparation check shown before the first step: Full Kit (P5-10) and Improvised (P5-12).
 * A grid of equipment cards the group confirms by tapping, or by accepting what the camera
 * saw (a scan is optional and its guesses can be rejected). In Improvised, a missing item
 * can be covered by a documented substitute the group accepts. The sticky footer names what
 * is still missing and holds the start button. It is a preparation aid for the group and
 * supports the teacher's plan for the lesson.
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
  variant = 'full_kit',
  substitutesFor,
  onReject,
  onAcceptSubstitute,
  onClearSubstitute,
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
  /** Which mode's preparation this is (wording, and substitutes in Improvised). */
  variant?: 'full_kit' | 'improvised'
  /** Documented substitutes for a lesson material (Improvised only). */
  substitutesFor?: (id: string) => SubstituteOption[]
  /** The camera's suggestion is wrong ("Not right"). */
  onReject?: (id: string) => void
  onAcceptSubstitute?: (id: string, substituteId: string) => void
  onClearSubstitute?: (id: string) => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const improvised = variant === 'improvised'
  const required = status.items.filter((i) => i.required)
  const optional = status.items.filter((i) => !i.required)
  const done = required.filter((i) => i.covered).length
  const shortName = (id: string) =>
    splitName(tr(lesson.materials.find((m) => m.id === id)?.name, locale)).title

  // One chime when the last needed item is confirmed (not on arriving already ready).
  const wasReady = useRef(status.ready)
  useEffect(() => {
    if (status.ready && !wasReady.current) playSfx('complete')
    wasReady.current = status.ready
  }, [status.ready])

  const tile = (i: KitItem) => (
    <KitTile
      key={i.id}
      lesson={lesson}
      item={i}
      cameraAvailable={cameraAvailable}
      improvised={improvised}
      substitutes={improvised ? substitutesFor?.(i.id) : undefined}
      onToggle={onToggle}
      onAcceptSeen={onAcceptSeen}
      onReject={onReject}
      onAcceptSubstitute={onAcceptSubstitute}
      onClearSubstitute={onClearSubstitute}
    />
  )
  const grid = 'grid grid-cols-2 items-start gap-3 @xl:grid-cols-3 @4xl:grid-cols-4'

  return (
    <div className="@container space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="max-w-xl flex-[1_1_20rem] space-y-2">
          <p className="font-mono text-sm tracking-wide text-accent-ink uppercase">
            {t(`lessons.mode_${variant}`)} · {t('kitCheck.beforeSteps')}
          </p>
          <h2 className="font-display text-4xl leading-none font-extrabold tracking-tight @3xl:text-5xl">
            {t('kitCheck.title')}
          </h2>
          <p className="text-ink-muted">{t(improvised ? 'prepCheck.intro' : 'kitCheck.intro')}</p>
        </div>
        <div className="flex-[0_1_20rem] space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display font-semibold">{t('kitCheck.readiness')}</span>
            <span
              className={cn(
                'font-mono text-sm',
                status.ready ? 'font-bold text-ok dark:text-lagoon-300' : 'text-ink-muted',
              )}
            >
              {t(status.ready ? 'kitCheck.readyAll' : 'kitCheck.readyCount', {
                n: done,
                total: required.length,
              })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t('kitCheck.readiness')}
            aria-valuemin={0}
            aria-valuemax={required.length}
            aria-valuenow={done}
            className="flex gap-1"
          >
            {required.map((i) => (
              <span
                key={i.id}
                className={cn(
                  'h-2.5 flex-1 rounded-[2px] transition-colors duration-300',
                  i.covered ? 'bg-ok dark:bg-lagoon-300' : 'bg-line',
                )}
              />
            ))}
          </div>
        </div>
      </header>

      {cameraAvailable && (
        <section
          aria-label={t('kitCheck.scanTitle')}
          className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-sun-400 bg-sun-50 p-3.5 dark:bg-surface-2"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-sun-300 text-brand-950">
            <Camera className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-[1_1_14rem]">
            <p className="font-display text-lg font-semibold">{t('kitCheck.scanTitle')}</p>
            <p className="text-sm text-ink-muted">{t('kitCheck.scanNote')}</p>
          </div>
          {scanning ? (
            <Button variant="outline" onClick={onStopScan} className="max-sm:w-full">
              <CameraOff className="size-4" aria-hidden /> {t('kitCheck.stopScan')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={onScan} className="max-sm:w-full">
              <Camera className="size-4" aria-hidden /> {t('kitCheck.scan')}
            </Button>
          )}
        </section>
      )}

      <section className="space-y-3" aria-labelledby="kit-required">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="kit-required" className="font-display text-xl font-semibold">
            {t('kitCheck.required')}
          </h3>
          <span className="font-mono text-sm text-ink-soft">
            {t('kitCheck.itemCount', { count: required.length })}
          </span>
        </div>
        <ul className={grid}>{required.map(tile)}</ul>
      </section>

      {optional.length > 0 && (
        <details className="group border-t-2 border-line pt-1">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span className="font-display text-lg font-semibold">
              {t('kitCheck.optional')}{' '}
              <span className="font-mono text-sm font-normal text-ink-soft">
                · {optional.length}
              </span>
            </span>
            <ChevronDown
              className="size-5 text-accent-ink transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <ul className={cn(grid, 'mt-2 animate-rise')}>{optional.map(tile)}</ul>
        </details>
      )}

      {!status.ready && (
        <div className="space-y-2 rounded-lg bg-surface-2 p-3.5">
          <p className="text-sm text-ink-muted">
            {t(improvised ? 'prepCheck.missingHelp' : 'kitCheck.missingHelp')}
          </p>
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

      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t-2 border-edge bg-canvas pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div role="status" className="min-w-0 flex-[1_1_18rem] text-sm">
          {status.ready ? (
            <p className="font-bold text-ok dark:text-lagoon-300">{t('kitCheck.ready')}</p>
          ) : (
            <p className="line-clamp-3">
              <span className="font-bold">{t('kitCheck.missingTitle')}</span>{' '}
              <span className="text-ink-muted">
                {status.missing
                  .map((i) =>
                    i.seen > 0 && i.seen < i.quantity
                      ? t('kitCheck.missingShort', {
                          item: shortName(i.id),
                          n: i.quantity,
                          seen: i.seen,
                        })
                      : t('kitCheck.missingItem', { item: shortName(i.id), n: i.quantity }),
                  )
                  .join(' · ')}
              </span>
            </p>
          )}
        </div>
        <Button
          size="lg"
          onClick={onStart}
          disabled={!status.ready}
          // Glow, not pop: a full-width button scaled up overflows a phone and zooms the page out.
          className={cn('flex-[1_1_16rem] @xl:flex-none', status.ready && 'animate-glow')}
        >
          <Play className="size-5" aria-hidden /> {t('kitCheck.start')}
        </Button>
      </footer>
    </div>
  )
}

/**
 * Documented substitutes for one missing material, clearly marked as substitutes. Used in
 * the Improvised preparation check and, mid-lesson, in the materials panel (P5-13).
 */
export function SubstitutePicker({
  item,
  name,
  options,
  onAccept,
  onClear,
}: {
  item: Pick<KitStatus['items'][number], 'quantity' | 'substitute'>
  name: string
  options: SubstituteOption[]
  onAccept: (substituteId: string) => void
  onClear: () => void
}) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const chosen = options.find((o) => o.id === item.substitute)
  if (chosen)
    return (
      <div className="space-y-1 text-sm">
        <p className="font-semibold">
          <Repeat className="mr-1 inline size-4" aria-hidden />
          {t('prepCheck.usingSubstitute', {
            sub: tr(chosen.name, locale),
            item: name,
            n: item.quantity,
          })}
        </p>
        {chosen.supervision.length > 0 && (
          <p className="flex items-start gap-1">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('prepCheck.needsAdult', {
              why: chosen.supervision.map((k) => t(`player.supervisionWhy_${k}`)).join(' '),
            })}
          </p>
        )}
        {chosen.safety && (
          <p className="flex items-start gap-1">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('prepCheck.safety', { note: tr(chosen.safety, locale) })}
          </p>
        )}
        <Button size="sm" variant="ghost" onClick={onClear}>
          <Undo2 className="size-4" aria-hidden /> {t('prepCheck.undoSubstitute')}
          <span className="sr-only">: {tr(chosen.name, locale)}</span>
        </Button>
      </div>
    )
  if (!options.length)
    return (
      <p className="text-sm font-semibold" data-no-substitute>
        {t('prepCheck.noSubstitute', { item: name })}
      </p>
    )
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{t('prepCheck.substitutesTitle', { item: name })}</p>
      <ul className="space-y-2">
        {options.map((o) => (
          <li key={o.id} className="space-y-1 rounded-md border border-line bg-surface-2 p-2">
            <p className="flex items-center gap-1.5">
              <MaterialIcon id={o.id} fallback={o.icon} />
              <span className="font-semibold">{tr(o.name, locale)}</span>{' '}
              <span className="rounded bg-surface px-1.5 text-xs">
                {t('prepCheck.substituteTag')}
              </span>
            </p>
            <p className="text-ink-muted">
              {t('prepCheck.role', { item: name, n: item.quantity })}{' '}
              {t(o.quality >= 1 ? 'prepCheck.qualityExact' : 'prepCheck.qualityGood')}
            </p>
            {o.supervision.length > 0 && (
              <p className="flex items-start gap-1 font-semibold" data-needs-adult>
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t('prepCheck.needsAdult', {
                  why: o.supervision.map((k) => t(`player.supervisionWhy_${k}`)).join(' '),
                })}
              </p>
            )}
            {o.safety ? (
              <p className="flex items-start gap-1">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t('prepCheck.safety', { note: tr(o.safety, locale) })}
              </p>
            ) : (
              <p className="text-ink-muted">{t('prepCheck.safetyLesson')}</p>
            )}
            <Button size="sm" variant="outline" onClick={() => onAccept(o.id)}>
              {t('prepCheck.useSubstitute', { sub: tr(o.name, locale) })}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
