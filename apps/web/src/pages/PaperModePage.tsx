import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Printer } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { NotFoundCard } from '@/components/NotFoundCard'
import { getLesson, tr } from '@/content'
import { PaperScan } from '@/features/paper/PaperScan'
import { SetupRecognition } from '@/features/paper/SetupRecognition'
import type { PixelImage } from '@/features/paper/scan'
import { PAPER_SHEET_PARAM, paperEligible } from '@/features/paper/lessons'
import { useAssignment } from '@/features/classroom/store'
import { loadSession } from '@/features/lesson/session'
import type { SessionRecord } from '@/lib/db'
import { isSupabaseConfigured } from '@/lib/supabase'
import { useSettings } from '@/lib/settings'

/**
 * Paper Mode, an optional Virtual pathway for lessons that support it (P5-14), starting
 * with the separating-mixtures chemistry setup: print the setup sheet, draw the
 * apparatus, scan and straighten the page (P7-02, P7-03), then name the apparatus with AI
 * on request or by hand, correct the diagram and check the setup (P7-04, P7-05). The
 * lesson's setup checklist stays available as the offline fallback. The AR overlay on
 * the paper (P7-07) is planned, not built.
 *
 * It opens inside an existing Virtual session (`/play/:sessionId/paper`): it never creates
 * a session or changes its progress, and every way back returns to the same session.
 * Routed only when VITE_FEATURE_PAPER_MODE is on.
 */
export function PaperModePage() {
  const { sessionId = '' } = useParams()
  // undefined while loading, null when there is no such session.
  const [session, setSession] = useState<SessionRecord | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    void loadSession(sessionId).then((s) => alive && setSession(s ?? null))
    return () => {
      alive = false
    }
  }, [sessionId])
  if (session === undefined) return <p className="p-4 text-ink-soft">…</p>
  if (!session) return <NotFoundCard />
  return <PaperForSession session={session} />
}

function PaperForSession({ session }: { session: SessionRecord }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const lesson = getLesson(session.lessonId)
  const assignment = useAssignment(lesson?.id)
  const [checklist, setChecklist] = useState(false)
  const [page, setPage] = useState<PixelImage | null>(null)
  const checklistHeading = useRef<HTMLHeadingElement | null>(null)
  // Move focus to the checklist when it opens, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (checklist) checklistHeading.current?.focus()
  }, [checklist])

  if (!lesson) return <NotFoundCard />
  const back = `/play/${session.id}`
  // Paper Mode belongs to Virtual: any other session (or a lesson without Paper Mode, or
  // an assignment without Virtual) goes back to its lesson instead of a broken page.
  if (
    session.mode !== 'virtual' ||
    !paperEligible(lesson, { allowed: assignment?.allowedModes, enabled: true })
  )
    return <Navigate to={back} replace />

  return (
    <div className="space-y-6">
      <Link
        to={back}
        className="inline-flex items-center gap-1 text-sm font-semibold text-accent-ink underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> {t('paper.back')}
      </Link>
      <PageHeader
        eyebrow={tr(lesson.title, locale)}
        title={t('paper.title')}
        subtitle={t('paper.subtitle')}
      />
      <p className="rounded-2xl border border-line bg-surface-2 p-3 text-sm" data-overlay-planned>
        {t('paper.overlayPlanned')}
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t('paper.step1')}</h2>
            <Link
              to={`/print?sheet=${PAPER_SHEET_PARAM}`}
              className="inline-flex items-center gap-2 font-semibold text-accent-ink underline"
            >
              <Printer className="size-4" aria-hidden /> {t('paper.printLink')}
            </Link>
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg font-bold">{t('paper.step2')}</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('paper.draw1')}</li>
              <li>{t('paper.draw2')}</li>
              <li>{t('paper.draw3')}</li>
            </ul>
            <p className="text-sm text-ink-muted">
              {t(`paper.lessonHints.${lesson.id}`, { defaultValue: '' })}
            </p>
          </Card>
        </div>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">{t('paper.step3')}</h2>
          <PaperScan onFallback={() => setChecklist(true)} onScanned={setPage} />
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{t('paper.step4')}</h2>
        <SetupRecognition
          lesson={lesson}
          page={page}
          available={isSupabaseConfigured}
          onFallback={() => setChecklist(true)}
        />
      </Card>

      {checklist && (
        <Card className="space-y-3" aria-labelledby="paper-setup-title">
          <h2
            id="paper-setup-title"
            ref={checklistHeading}
            tabIndex={-1}
            className="text-lg font-bold"
          >
            {t('paper.setupTitle')}
          </h2>
          <p>{t('paper.setupIntro')}</p>
          <ul className="space-y-2">
            {lesson.materials.map((m) => (
              <li key={m.id}>
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1 size-4" />
                  <span>{tr(m.name, locale)}</span>
                </label>
              </li>
            ))}
          </ul>
          <Link to={back} className="inline-block font-semibold text-accent-ink underline">
            {t('paper.setupStart')}
          </Link>
        </Card>
      )}
    </div>
  )
}
