import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Backpack,
  Check,
  Droplets,
  FlaskConicalOff,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  X,
} from 'lucide-react'
import { NotFoundCard } from '@/components/NotFoundCard'
import { Badge } from '@/components/ui/badge'
import { Button, ButtonLink } from '@/components/ui/button'
import { Card, CardText } from '@/components/ui/card'
import { PageHeader } from '@/components/ui/page'
import { Progress } from '@/components/ui/progress'
import { getLesson, miniGames, tr } from '@/content'
import { GAMES, logGame, pickRound, ROUND_SIZE, type GameId } from '@/features/challenge/games'
import { neverMixCards } from '@/features/challenge/neverMix'
import { POINTS } from '@/features/challenge/progress'
import { useSettings } from '@/lib/settings'
import { cn } from '@/lib/utils'
import { Baso } from '@/components/mascot/Baso'
import { MaterialIcon } from '@/components/MaterialIcon'

const GAME_ICON: Record<GameId, typeof ShieldCheck> = {
  'safe-or-not': ShieldCheck,
  'colour-detective': Droplets,
  'never-mix': FlaskConicalOff,
}

/** Mini-challenges: pick one (ASSESSMENT §7.7). */
export function GamesPage() {
  const { gameId } = useParams()
  const { t } = useTranslation()
  if (gameId) {
    if (!(GAMES as readonly string[]).includes(gameId)) return <NotFoundCard />
    return <Game key={gameId} game={gameId as GameId} />
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t('games.title')} subtitle={t('games.subtitle')} />
      <div className="grid gap-4 sm:grid-cols-2">
        {GAMES.map((g) => {
          const Icon = GAME_ICON[g]
          return (
            <Card key={g} className="flex flex-col gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-sun-100 text-sun-700 dark:bg-sun-950/50 dark:text-sun-300">
                <Icon className="size-6" aria-hidden />
              </span>
              <h2 className="text-lg font-bold leading-snug">{t(`games.${g}`)}</h2>
              <CardText>{t(`games.${g}_desc`)}</CardText>
              <ButtonLink to={`/games/${g}`} className="mt-auto" block>
                {t('games.play')} <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            </Card>
          )
        })}
        <Card className="flex flex-col gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-sun-100 text-sun-700 dark:bg-sun-950/50 dark:text-sun-300">
            <Backpack className="size-6" aria-hidden />
          </span>
          <h2 className="text-lg font-bold leading-snug">{t('kit.title')}</h2>
          <CardText>{t('kit.desc')}</CardText>
          <ButtonLink to="/kit" className="mt-auto" block>
            {t('games.play')} <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
        </Card>
      </div>
      <p className="text-sm text-ink-soft">{t('games.noTimer', { n: POINTS.minigame_played })}</p>
    </div>
  )
}

interface Round {
  id: string
  icon: string
  prompt: string
  answer: string
  why: string
  extra?: string
}

function Game({ game }: { game: GameId }) {
  const { t } = useTranslation()
  const locale = useSettings((s) => s.locale)
  const group = useSettings((s) => s.groupName)
  const [seed, setSeed] = useState(() => Date.now() % 100000)
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)

  const cd = miniGames.colourDetective
  const bands = getLesson(cd.lessonId)?.colorTable ?? []
  const options =
    game === 'safe-or-not' || game === 'never-mix'
      ? [
          {
            id: 'safe',
            label: t(game === 'never-mix' ? 'games.safeMix' : 'games.safe'),
            swatch: undefined,
          },
          {
            id: 'unsafe',
            label: t(game === 'never-mix' ? 'games.neverMix' : 'games.unsafe'),
            swatch: undefined,
          },
        ]
      : cd.families.map((f) => {
          const band = bands.find((b) => b.label === f.band)
          return {
            id: f.id,
            label: tr(f.label, locale),
            swatch: band ? `rgb(${band.rgb.join(',')})` : undefined,
          }
        })

  const rounds: Round[] = useMemo(() => {
    if (game === 'safe-or-not')
      return pickRound(miniGames.safeOrNot, ROUND_SIZE, seed).map((c) => ({
        id: c.id,
        icon: c.icon,
        prompt: tr(c.text, locale),
        answer: c.safe ? 'safe' : 'unsafe',
        why: tr(c.why, locale),
      }))
    if (game === 'never-mix') {
      // Half dangerous, half safe pairs, so "never" is not always the answer.
      const cards = neverMixCards()
      const half = Math.floor(ROUND_SIZE / 2)
      const round = pickRound(
        [
          ...pickRound(
            cards.filter((c) => !c.safe),
            half,
            seed,
          ),
          ...pickRound(
            cards.filter((c) => c.safe),
            ROUND_SIZE - half,
            seed + 7,
          ),
        ],
        ROUND_SIZE,
        seed + 13,
      )
      return round.map((c) => ({
        id: c.id,
        icon: c.icon,
        prompt: `${tr(c.a, locale)} + ${tr(c.b, locale)}`,
        answer: c.safe ? 'safe' : 'unsafe',
        why: tr(c.why, locale),
        extra: c.produces ? tr(c.produces, locale) : undefined,
      }))
    }
    return pickRound(cd.liquids, ROUND_SIZE, seed).map((l) => ({
      id: l.id,
      icon: l.icon,
      prompt: tr(l.name, locale),
      answer: l.answer,
      why: tr(l.why, locale),
      extra: `pH ${l.ph}`,
    }))
  }, [game, seed, locale, cd.liquids])

  const round = rounds[index]
  const right = chosen !== null && chosen === round?.answer

  function choose(id: string) {
    if (chosen) return
    setChosen(id)
    if (id === round.answer) setScore((s) => s + 1)
  }
  function next() {
    if (index + 1 >= rounds.length) {
      setFinished(true)
      void logGame(game, score, rounds.length, group)
      return
    }
    setIndex((i) => i + 1)
    setChosen(null)
  }
  function again() {
    setSeed((s) => s + 1)
    setIndex(0)
    setChosen(null)
    setScore(0)
    setFinished(false)
  }

  if (finished)
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <Card className="space-y-3 text-center">
          <Baso
            pose={
              score === rounds.length ? 'cheer' : score >= rounds.length / 2 ? 'hello' : 'notyet'
            }
            className="mx-auto w-24"
          />
          <h1 className="text-2xl font-extrabold">
            {t('games.result', { score, total: rounds.length })}
          </h1>
          <p className="text-ink-muted">
            {t(
              score === rounds.length
                ? 'games.resultAll'
                : score >= rounds.length / 2
                  ? 'games.resultGood'
                  : 'games.resultLearn',
            )}
          </p>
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

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title={t(`games.${game}`)} subtitle={t(`games.${game}_ask`)} />
      <div className="flex items-center gap-3">
        <Progress
          value={(index / rounds.length) * 100}
          tone="sun"
          label={t('games.progress', { n: index + 1, total: rounds.length })}
        />
        <span className="shrink-0 text-sm font-bold tabular-nums text-ink-soft">
          {index + 1}/{rounds.length}
        </span>
      </div>
      <Card className="space-y-4">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="grid size-16 shrink-0 place-items-center rounded-2xl bg-surface-2 text-4xl"
          >
            <MaterialIcon fallback={round.icon} className="size-11" />
          </span>
          <p className="text-lg font-bold leading-snug">{round.prompt}</p>
        </div>
        <div className={cn('grid gap-2', options.length > 2 ? 'sm:grid-cols-2' : 'grid-cols-2')}>
          {options.map((o) => {
            const isAnswer = chosen !== null && o.id === round.answer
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
                {o.swatch ? (
                  <span
                    aria-hidden
                    className="size-6 shrink-0 rounded-full ring-2 ring-white/70"
                    style={{ background: o.swatch }}
                  />
                ) : o.id === 'safe' ? (
                  <ShieldCheck className="size-6 shrink-0 text-ok" aria-hidden />
                ) : (
                  <ShieldX className="size-6 shrink-0 text-danger" aria-hidden />
                )}
                <span className="flex-1">{o.label}</span>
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
            <p className="mt-1">
              {round.why}
              {round.extra && <Badge className="ml-2">{round.extra}</Badge>}
            </p>
          </div>
        )}
        {chosen !== null && (
          <Button onClick={next} block size="lg">
            {index + 1 >= rounds.length ? t('games.finish') : t('games.next')}{' '}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </Card>
    </div>
  )
}
