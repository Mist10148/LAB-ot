import { useAuth } from '@/lib/auth'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { tr } from '@/content'
import type { Lesson } from '@/content/types'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'

/** Safety acknowledgements shown before a step (FR-32, FR-34). */
export function SafetyNotes({
  lesson,
  noteIds,
  acknowledged,
  onAck,
}: {
  lesson: Lesson
  noteIds: string[]
  acknowledged: string[]
  onAck: (id: string) => void
}) {
  const { t } = useTranslation()
  const inClass = !!useAuth((a) => a.classId)
  const locale = useSettings((s) => s.locale)
  if (!noteIds.length) return null
  return (
    <section aria-label={t('player.safetyTitle')} className="space-y-2">
      {noteIds.map((id) => {
        const note = lesson.safety.notes[id]
        if (!note) return null
        const done = acknowledged.includes(id)
        return (
          <div
            key={id}
            className={cn(
              'flex flex-wrap items-center gap-3 rounded-2xl border-[2.5px] border-edge p-3 text-ink',
              done ? 'bg-tint-mint' : 'bg-sun-100 dark:bg-sun-950/50',
            )}
          >
            {done ? (
              <ShieldCheck className="size-7 shrink-0 text-ok" aria-hidden />
            ) : (
              <ShieldAlert className="size-7 shrink-0 text-warn" aria-hidden />
            )}
            <p className="min-w-0 flex-1 basis-48 font-semibold">
              <span aria-hidden>{note.icon} </span>
              {tr(note.text, locale)}
            </p>
            {!done && (
              <Button
                size="sm"
                variant={note.teacherOnly ? 'outline' : 'primary'}
                onClick={() => onAck(id)}
              >
                {note.teacherOnly
                  ? t(inClass ? 'player.teacherConfirm' : 'player.adultConfirm')
                  : t('player.safetyAccept')}
              </Button>
            )}
          </div>
        )
      })}
    </section>
  )
}
