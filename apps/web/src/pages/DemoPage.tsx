import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Clapperboard, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { lessons, tr } from '@/content'
import { demoLesson } from '@/content/demo'
import { flattenSteps } from '@/content'
import type { Lesson, Mode } from '@/content/types'
import { createSession } from '@/features/lesson/session'
import { useSettings } from '@/lib/settings'

/** Virtual first: it is the safest to show on stage. */
const MODE_ORDER: Mode[] = ['virtual', 'improvised', 'full_kit']

/**
 * The hidden Demo list (P8-214): each demo lesson's two-minute path, one button per mode.
 * Reached from Settings → Teaching once "Show demo list" is on. A demo run skips the kit
 * check, stays on this phone and never counts towards progress (see createSession).
 */
export function DemoPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const locale = useSettings((s) => s.locale)
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const list = lessons.filter((l): l is Lesson & { demo: NonNullable<Lesson['demo']> } => !!l.demo)

  async function start(lesson: Lesson, mode: Mode) {
    setBusy(`${lesson.id}:${mode}`)
    setFailed(false)
    try {
      const s = await createSession(lesson, mode, {
        groupName: t('demo.group'),
        classCode: '',
        demo: true,
      })
      navigate(`/play/${s.id}`)
    } catch (err) {
      console.error('LAB-ot: could not start the demo', err)
      setFailed(true)
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader eyebrow={t('demo.eyebrow')} title={t('demo.title')} subtitle={t('demo.intro')} />
      {failed && (
        <p role="alert" className="font-semibold text-danger">
          {t('demo.failed')}
        </p>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {list.map((lesson) => {
          const steps = flattenSteps(demoLesson(lesson)).length
          const modes = MODE_ORDER.filter((m) => lesson.demo.modes.includes(m))
          return (
            <li key={lesson.id}>
              <Card className="h-full space-y-3" data-demo-lesson={lesson.id}>
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Clapperboard className="size-5 shrink-0 text-accent-ink" aria-hidden />
                  {tr(lesson.title, locale)}
                </h2>
                <p className="text-sm text-ink-muted">{t('demo.steps', { n: steps })}</p>
                {lesson.demo.say && (
                  <p className="rounded-2xl bg-surface-2 p-3 text-sm">
                    <span className="font-semibold">{t('demo.say')} </span>
                    {tr(lesson.demo.say, locale)}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {modes.map((m) => (
                    <Button
                      key={m}
                      size="sm"
                      variant={m === modes[0] ? 'primary' : 'outline'}
                      disabled={busy !== null}
                      onClick={() => void start(lesson, m)}
                    >
                      <Play className="size-4" aria-hidden />
                      {t('demo.start', { mode: t(`lessons.mode_${m}`) })}
                    </Button>
                  ))}
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
