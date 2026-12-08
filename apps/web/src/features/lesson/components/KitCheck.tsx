import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Play,
  Repeat,
  ShieldAlert,
  Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { materialById, tr } from '@/content'
import type { Lesson, Mode } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { seenEnough, type KitStatus } from '../kitGate'
import { scanRoute } from '../scanRoute'
import type { SubstituteOption } from '../substitutes'

/**
 * Preparation check shown before the first step: Full Kit (P5-10) and Improvised (P5-12).
 * The group ticks each required item, or accepts what the camera saw (a scan is optional
 * and its guesses can be rejected). In Improvised, a missing item can be covered by a
 * documented substitute the group accepts. It is a preparation aid for the group and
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
  const nameOf = (id: string) => tr(lesson.materials.find((m) => m.id === id)?.name, locale)
  const improvised = variant === 'improvised'
  const required = status.items.filter((i) => i.required)
  const optional = status.items.filter((i) => !i.required)

  const row = (i: (typeof status.items)[number]) => {
    const name = nameOf(i.id)
    const lm = lesson.materials.find((m) => m.id === i.id)
    const icon = materialById.get(lm?.materialIds[0] ?? '')?.icon
    // P8-208 to P8-210: say how this item can be found, so one the camera can't see
    // never looks missing. A confirmed item that needs an adult says so (P8-209).
    const route = lm ? scanRoute(lm, materialById) : 'hand'
    const adult = [
      ...new Set((lm?.materialIds ?? []).flatMap((id) => materialById.get(id)?.supervision ?? [])),
    ]
    return (
      <li
        key={i.id}
        className={cn(
          'space-y-1.5 rounded-xl border p-2.5',
          i.covered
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
        {cameraAvailable && !i.covered && i.seen === 0 && route !== 'camera' && (
          <p className="pl-7 text-sm text-ink-muted" data-scan-route={route}>
            {t(route === 'contents' ? 'kitCheck.scanContents' : 'kitCheck.tickByHand')}
          </p>
        )}
        {i.confirmed && adult.length > 0 && (
          <p className="flex items-start gap-1 pl-7 text-sm font-semibold" data-needs-adult>
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('prepCheck.needsAdult', {
              why: adult.map((k) => t(`player.supervisionWhy_${k}`)).join(' '),
            })}
          </p>
        )}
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
            {onReject && (
              <Button size="sm" variant="ghost" onClick={() => onReject(i.id)}>
                <Undo2 className="size-4" aria-hidden /> {t('player.notRight')}
                <span className="sr-only">: {name}</span>
              </Button>
            )}
          </div>
        )}
        {improvised && i.required && !i.confirmed && substitutesFor && (
          <SubstitutePicker
            item={i}
            name={name}
            options={substitutesFor(i.id)}
            onAccept={(sub) => onAcceptSubstitute?.(i.id, sub)}
            onClear={() => onClearSubstitute?.(i.id)}
          />
        )}
      </li>
    )
  }

  return (
    <Card className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <ClipboardCheck className="size-5 text-accent-ink" aria-hidden />{' '}
          {t(improvised ? 'prepCheck.title' : 'kitCheck.title')}
        </h2>
        <p>{t(improvised ? 'prepCheck.intro' : 'kitCheck.intro')}</p>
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
            <p className="text-sm">
              {t(improvised ? 'prepCheck.missingHelp' : 'kitCheck.missingHelp')}
            </p>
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
      <div className="space-y-1 pl-7 text-sm">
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
      <p className="pl-7 text-sm font-semibold" data-no-substitute>
        {t('prepCheck.noSubstitute', { item: name })}
      </p>
    )
  return (
    <div className="space-y-2 pl-7 text-sm">
      <p className="font-semibold">{t('prepCheck.substitutesTitle', { item: name })}</p>
      <ul className="space-y-2">
        {options.map((o) => (
          <li key={o.id} className="space-y-1 rounded-lg bg-surface p-2">
            <p>
              <span aria-hidden>{o.icon} </span>
              <span className="font-semibold">{tr(o.name, locale)}</span>{' '}
              <span className="rounded bg-surface-2 px-1.5 text-xs">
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
