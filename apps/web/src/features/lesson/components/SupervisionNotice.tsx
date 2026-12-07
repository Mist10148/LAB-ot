import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { SupervisionKind } from '@/content/types'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

/**
 * Adult supervision before a step that uses sharp items, chemicals or hot water. The
 * step can't be checked (or skipped with Next) until an adult, or the teacher in a class,
 * confirms they are watching.
 */
export function SupervisionNotice({
  kinds,
  confirmed,
  onConfirm,
}: {
  kinds: readonly SupervisionKind[]
  confirmed: boolean
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const inClass = !!useAuth((a) => a.classId)
  if (!kinds.length) return null
  return (
    <section
      aria-label={t('player.supervisionTitle')}
      data-supervision
      className={cn(
        'flex items-start gap-3 rounded-2xl border-2 p-3',
        confirmed
          ? 'border-green-200 bg-green-50 dark:bg-green-950/40'
          : 'border-amber-300 bg-amber-50 dark:bg-amber-950/40',
      )}
    >
      {confirmed ? (
        <ShieldCheck className="size-7 shrink-0 text-ok" aria-hidden />
      ) : (
        <ShieldAlert className="size-7 shrink-0 text-warn" aria-hidden />
      )}
      <div className="flex-1 space-y-1">
        <p className="font-semibold">{t('player.supervisionTitle')}</p>
        <ul className="text-sm">
          {kinds.map((k) => (
            <li key={k}>{t(`player.supervisionWhy_${k}`)}</li>
          ))}
        </ul>
        {!confirmed && <p className="text-sm text-ink-muted">{t('player.supervisionWaiting')}</p>}
      </div>
      {!confirmed && (
        <Button size="sm" variant="outline" onClick={onConfirm}>
          {t(inClass ? 'player.supervisionConfirmTeacher' : 'player.supervisionConfirm')}
        </Button>
      )}
    </section>
  )
}
