import { Link } from 'react-router'
import { BookOpen, ScanSearch, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button } from '@/components/ui/button'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { getLesson, tr } from '@/content'
import { db } from '@/lib/db'
import { useSettings } from '@/lib/settings'

export function HomePage() {
  const { t } = useTranslation()
  const { groupName, locale } = useSettings()
  const active = useLiveQuery(
    () => db.sessions.where('status').equals('in_progress').reverse().sortBy('updatedAt'),
    [],
  )
  const resume = active?.find((s) => !s.demo)
  const resumeLesson = resume ? getLesson(resume.lessonId) : undefined

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow">
        <p className="text-sm font-semibold text-sun-300">{t('app.tagline')}</p>
        <h1 className="mt-2 text-2xl font-extrabold leading-tight">{t('home.findTitle')}</h1>
        <p className="mt-2 text-brand-50">{t('home.findBody')}</p>
        <Link to="/finder" className="mt-4 block">
          <Button variant="secondary" size="lg" block>
            <ScanSearch className="size-5" /> {t('home.findCta')}
          </Button>
        </Link>
      </section>

      {resume && resumeLesson && (
        <Card className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>{tr(resumeLesson.title, locale)}</CardTitle>
            <CardText>{resume.groupName}</CardText>
          </div>
          <Link to={`/play/${resume.id}`}>
            <Button>{t('home.continue')}</Button>
          </Link>
        </Card>
      )}

      <Card>
        <div className="flex items-start gap-3">
          <BookOpen className="mt-1 size-6 text-accent-ink" aria-hidden />
          <div className="flex-1">
            <CardTitle>{t('home.lessonsTitle')}</CardTitle>
            <Link to="/lessons" className="mt-3 block">
              <Button variant="outline" block>
                {t('home.lessonsCta')}
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      <Card className="flex items-center gap-3">
        <Users className="size-6 text-accent-ink" aria-hidden />
        <div>
          <p className="text-xs font-semibold uppercase text-ink-soft">{t('home.group')}</p>
          <p className="font-bold">
            {groupName || (
              <Link to="/settings" className="text-accent-ink underline">
                {t('home.noGroup')}
              </Link>
            )}
          </p>
        </div>
      </Card>
    </div>
  )
}
