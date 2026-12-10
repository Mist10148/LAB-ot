import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Check, RotateCcw, X } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card, CardText } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Progress } from '@/components/ui/progress'
import { catalog, catalogById, hazardsFile, materialById, tr } from '@/content'
import { dealKit, logKit } from '@/features/challenge/kit'
import { POINTS } from '@/features/challenge/progress'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { Baso } from '@/components/mascot/Baso'
import { MaterialIcon } from '@/components/MaterialIcon'

/**
 * Limited Kit Challenge (ASSESSMENT §7.8): this week's kit, the same on every phone.
 * One try per question, the answer and its reason shown at once, no timer.
 */
export function KitChallengePage() {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const group = useSettings((s) => s.groupName)
  const deal = useMemo(
    () => dealKit(Date.now(), { catalog, materials: materialById, hazards: hazardsFile }),
    [],
  )
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [hazardSpotted, setHazardSpotted] = useState(false)
  const [finished, setFinished] = useState(false)

  if (!deal || !deal.questions.length)
    return <p className="p-4 text-ink-soft">{t('kit.unavailable')}</p>

  const q = deal.questions[index]
  const right = chosen !== null && chosen === q.answer

  function choose(id: string) {
    if (chosen) return
    setChosen(id)
    if (id === q.answer) {
      setScore((s) => s + 1)
      if (q.id === 'hazard') setHazardSpotted(true)
    }
  }
  function next() {
    if (!deal) return
    if (index + 1 >= deal.questions.length) {
      setFinished(true)
      void logKit(deal.week, score, deal.questions.length, hazardSpotted, group)
      return
    }
    setIndex((i) => i + 1)
    setChosen(null)
  }
  function again() {
    setIndex(0)
    setChosen(null)
    setScore(0)
    setHazardSpotted(false)
    setFinished(false)
  }

  const kitList = (
    <Card className="space-y-2">
      <h2 className="font-bold">{t('kit.yourKit', { week: deal.week })}</h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {deal.items.map((it) => (
          <li
            key={it.id}
            className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm font-semibold"
          >
            <MaterialIcon id={it.id} fallback={it.icon} hazard={it.hazard} className="size-7" />
            {tr(it.name, locale)}
          </li>
        ))}
      </ul>
    </Card>
  )

  if (finished)
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <Card className="space-y-3 text-center">
          <Baso
            pose={score === deal.questions.length ? 'cheer' : 'hello'}
            className="mx-auto w-24"
          />
          <h1 className="text-2xl font-extrabold">
            {t('games.result', { score, total: deal.questions.length })}
          </h1>
          <CardText>{t('kit.feasible')}</CardText>
          <ul className="space-y-1 text-sm font-semibold">
            {deal.feasible.map((id) => {
              const e = catalogById.get(id)
              return e ? <li key={id}>{tr(e.title, locale)}</li> : null
            })}
          </ul>
        </Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button onClick={again} variant="outline" block>
            <RotateCcw className="size-4" aria-hidden /> {t('games.again')}
          </Button>
          <ButtonLink to="/games" block>
            {t('games.back')}
          </ButtonLink>
        </div>
      </div>
    )

  const ask =
    q.id === 'substitute' && q.missing
      ? t('kit.ask_substitute', { item: tr(q.missing.name, locale) })
      : t(`kit.ask_${q.id}`)

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader
        title={t('kit.title')}
        subtitle={t('kit.subtitle', { n: POINTS.kit_challenge_solved })}
      />
      {kitList}
      <div className="flex items-center gap-3">
        <Progress
          value={(index / deal.questions.length) * 100}
          tone="sun"
          label={t('games.progress', { n: index + 1, total: deal.questions.length })}
        />
        <span className="shrink-0 text-sm font-bold tabular-nums text-ink-soft">
          {index + 1}/{deal.questions.length}
        </span>
      </div>
      <Card className="space-y-4">
        <p className="text-lg font-bold leading-snug">{ask}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const isAnswer = chosen !== null && o.id === q.answer
            const isWrongPick = chosen === o.id && !right
            return (
              <button
                key={o.id}
                onClick={() => choose(o.id)}
                disabled={chosen !== null}
                aria-pressed={chosen === o.id}
                className={cn(
                  'flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-semibold transition',
                  isAnswer && 'border-ok bg-ok/10',
                  isWrongPick && 'border-amber-400 bg-amber-50 dark:bg-amber-950/40',
                  chosen === null &&
                    'border-line bg-surface hover:border-sun-400 active:scale-[0.99]',
                  chosen !== null && !isAnswer && !isWrongPick && 'border-line opacity-60',
                )}
              >
                <MaterialIcon id={o.id} fallback={o.icon} hazard={o.hazard} className="size-8" />
                <span className="flex-1">{tr(o.name, locale)}</span>
                {isAnswer && <Check className="size-5 text-ok" aria-hidden />}
                {isWrongPick && <X className="size-5 text-amber-600" aria-hidden />}
              </button>
            )
          })}
        </div>
        {chosen !== null && (
          <div
            role="status"
            className={cn(
              'rounded-2xl p-3 text-sm',
              right ? 'bg-ok/10' : 'bg-amber-50 dark:bg-amber-950/40',
            )}
          >
            <p className="font-bold">{right ? t('games.right') : t('games.notQuite')}</p>
            <p className="mt-1">{q.why ? tr(q.why, locale) : t(`kit.why_${q.id}`)}</p>
          </div>
        )}
        {chosen !== null && (
          <Button onClick={next} block size="lg">
            {index + 1 >= deal.questions.length ? t('games.finish') : t('games.next')}{' '}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </Card>
    </div>
  )
}
