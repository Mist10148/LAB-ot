import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Card, CardText, CardTitle } from '@/components/ui/card'
import { lessons, tr } from '@/content'
import { useSettings } from '@/lib/settings'

export function LessonsPage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">{t('lessons.title')}</h1>
      {lessons.map((l) => (
        <Link key={l.id} to={`/lessons/${l.id}`} className="block">
          <Card className="space-y-2 transition hover:ring-brand-500">
            <CardTitle>{tr(l.title, locale)}</CardTitle>
            <CardText>{tr(l.summary, locale)}</CardText>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="brand">{t('finder.grade', { grades: l.gradeLevels.join(', ') })}</Badge>
              <Badge>{t('lessons.minutes', { n: l.durationMinutes })}</Badge>
              {l.modes.map((m) => (
                <Badge key={m} tone="info">
                  {t(`lessons.mode_${m}`)}
                </Badge>
              ))}
            </div>
          </Card>
        </Link>
      ))}
    </div>
  )
}
