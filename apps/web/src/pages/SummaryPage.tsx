import { Link, useParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { getLesson, tr } from '@/content'
import { CRITERIA } from '@/features/assessment/scoring'
import { db } from '@/lib/db'
import { useSettings } from '@/lib/settings'

/** Student summary: stars and process feedback per criterion (P6-09). */
export function SummaryPage() {
  const { sessionId = '' } = useParams()
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId])
  if (!session) return <p>…</p>
  const lesson = getLesson(session.lessonId)
  const score = session.score
  if (!score || !lesson) return <p>…</p>

  return (
    <div className="space-y-4">
      <motion.h1 initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center text-3xl font-extrabold">
        🎉 {t('summary.title')}
      </motion.h1>
      <p className="text-center text-slate-600">{tr(lesson.title, locale)}</p>

      <Card>
        <h2 className="mb-2 font-bold">{t('summary.stars')}</h2>
        {score.stars.length === 0 ? (
          <p className="text-sm text-slate-500">—</p>
        ) : (
          <ul className="space-y-2">
            {score.stars.map((s, i) => (
              <motion.li
                key={s}
                initial={{ x: -12, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.15 * i }}
                className="flex items-center gap-2 font-semibold"
              >
                <Star className="size-6 fill-sun-400 text-sun-400" aria-hidden /> {t(`summary.star_${s}`)}
              </motion.li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">{t('summary.score')}</h2>
          <p className="text-2xl font-extrabold text-brand-700">{Math.round(score.total)}</p>
        </div>
        <p className="font-semibold">{t(`summary.level_${score.level}`)}</p>
        {CRITERIA.map((c) => (
          <div key={c.id}>
            <div className="flex justify-between text-sm">
              <span>{t(`summary.criteria_${c.id}`)}</span>
              <span className="font-semibold">
                {score.criteria[c.id]} / {c.max}
              </span>
            </div>
            <Progress value={(score.criteria[c.id] / c.max) * 100} label={t(`summary.criteria_${c.id}`)} />
          </div>
        ))}
      </Card>

      <Link to="/" className="block">
        <Button block size="lg">
          {t('summary.home')}
        </Button>
      </Link>
    </div>
  )
}
