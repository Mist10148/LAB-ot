/**
 * The camera stage's own controls (board F8, docs/plans/camera-ar-layout.md): they float over
 * the picture so the camera can fill the screen.
 *
 * Top: Exit, Sound (a mute for this camera session only), Labels. When the page under the
 * stage is a lesson, it also shows the lesson's stages as one stepper (done stages go back,
 * later ones stay locked) and the current step, with read-aloud and the full instruction.
 *
 * Colours here are fixed, not themed: the controls sit on a live camera picture in both
 * themes, so each one is a dark glass pill with a white outline.
 */
import { createContext, useContext, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  FlaskConical,
  Lightbulb,
  MessageSquareText,
  Tags,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from 'lucide-react'
import { setStageMuted, useStageMuted } from '@/lib/stageMute'
import { useSettings, type ShowLabels } from '@/lib/settings'
import { cn } from '@/lib/utils'

/** What a lesson tells the stage about where the group is. */
export type StageLesson = {
  /** The lesson's stages in order (prepare, predict, do, observe, explain). */
  stages: string[]
  /** The stage of the current step. */
  current: string
  /** Back to the first step of an earlier stage. */
  onGoToStage: (stage: string) => void
  /** 1-based step number and the step count. */
  stepNumber: number
  total: number
  title: string
  text: string
  /** Read the step aloud; absent when Voice is off. */
  onReadAloud?: () => void
  /** Keep the top of the picture clear (the colour check's white paper box): step only. */
  compact?: boolean
}

const LessonContext = createContext<StageLesson | null>(null)

/** The lesson around a camera stage (PlayerPage). Pages without one get Exit, Sound, Labels. */
export function StageLessonProvider({
  value,
  children,
}: {
  value: StageLesson | null
  children: ReactNode
}) {
  return <LessonContext.Provider value={value}>{children}</LessonContext.Provider>
}

const STAGE_ICONS: Record<string, LucideIcon> = {
  prepare: ClipboardList,
  predict: Lightbulb,
  do: FlaskConical,
  observe: Eye,
  explain: MessageSquareText,
}

/** A glass pill: readable on a bright table and on a dark one. */
export const STAGE_PILL =
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full border-2 border-white bg-[#141424]/70 px-3 text-sm font-bold text-white backdrop-blur-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-white'
const PILL = STAGE_PILL

const NEXT_LABELS: Record<ShowLabels, ShowLabels> = { on: 'tap', tap: 'off', off: 'on' }

export function StageChrome({
  onExit,
  exitRef,
  plain = false,
  exitLabel,
  tools,
}: {
  onExit: () => void
  exitRef: RefObject<HTMLButtonElement | null>
  /** The exit button's words ("Exit camera", or "Exit full screen" without the camera). */
  exitLabel?: string
  /** More buttons after Sound: the bench's 2D/3D and camera switches. */
  tools?: ReactNode
  /** Exit only: the page has no bench sounds or labels (the Finder's scan). */
  plain?: boolean
}) {
  const { t } = useTranslation()
  const lesson = useContext(LessonContext)
  const muted = useStageMuted()
  const labels = useSettings((s) => s.showLabels)
  const update = useSettings((s) => s.update)

  return (
    <div
      data-testid="stage-chrome"
      className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col gap-2 px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] phone-land:right-auto phone-land:bottom-0 phone-land:w-16"
    >
      <div className="pointer-events-auto flex items-center gap-2 phone-land:flex-col phone-land:items-start">
        <button ref={exitRef} type="button" onClick={onExit} className={PILL}>
          <X className="size-5" aria-hidden />
          <span className="max-sm:sr-only phone-land:sr-only">
            {exitLabel ?? t('camStage.exit')}
          </span>
        </button>
        {!plain && (
          <>
            <button
              type="button"
              onClick={() => setStageMuted(!muted)}
              aria-pressed={muted}
              aria-label={t(muted ? 'camStage.soundOff' : 'camStage.soundOn')}
              className={PILL}
            >
              {muted ? (
                <VolumeX className="size-5" aria-hidden />
              ) : (
                <Volume2 className="size-5" aria-hidden />
              )}
            </button>
            {tools}
            <span className="flex-1 phone-land:hidden" />
            <button
              type="button"
              onClick={() => update({ showLabels: NEXT_LABELS[labels] })}
              aria-label={t('camStage.labels', { state: t(`labels.show_${labels}`) })}
              className={PILL}
            >
              <Tags className="size-5" aria-hidden />
              <span className="max-sm:sr-only phone-land:sr-only">{t('camStage.labelsShort')}</span>
            </button>
          </>
        )}
      </div>
      {lesson && <LessonTop lesson={lesson} />}
    </div>
  )
}

function LessonTop({ lesson }: { lesson: StageLesson }) {
  // One card for where the group is: the stages, then the step. On a phone it is compact (no
  // stage names under the discs: the step line names the stage), so the picture keeps the
  // screen. On a laptop it rises level with the buttons, between them, and stays in the
  // flow so the stage's top height (and the mat hint under it) counts it.
  return (
    <div className="pointer-events-auto mx-auto w-full max-w-[30rem] rounded-3xl border-2 border-white bg-[#141424]/75 p-2 text-white backdrop-blur-sm sm:p-3 phone-land:fixed phone-land:top-[max(0.75rem,env(safe-area-inset-top))] phone-land:right-[max(0.75rem,env(safe-area-inset-right))] phone-land:w-[19rem] desk:-mt-14">
      {!lesson.compact && <Stepper lesson={lesson} />}
      <StepLine lesson={lesson} />
    </div>
  )
}

/** The five stages joined by a track that fills up to the current one. */
function Stepper({ lesson }: { lesson: StageLesson }) {
  const { t } = useTranslation()
  const at = Math.max(0, lesson.stages.indexOf(lesson.current))
  const fill = lesson.stages.length > 1 ? (at / (lesson.stages.length - 1)) * 100 : 0
  return (
    <nav aria-label={t('camStage.stages', { done: at, total: lesson.stages.length })}>
      <ol className="relative flex items-start justify-between px-1">
        <span aria-hidden className="absolute inset-x-6 top-[22px] h-1 rounded-full bg-white/30">
          <span className="block h-full rounded-full bg-sun-300" style={{ width: `${fill}%` }} />
        </span>
        {lesson.stages.map((s, i) => {
          const done = i < at
          const now = i === at
          const Icon = STAGE_ICONS[s] ?? FlaskConical
          const name = t(`stage.${s}`)
          const state = t(
            now ? 'camStage.stageNow' : done ? 'camStage.stageDone' : 'camStage.stageLater',
          )
          return (
            <li key={s} className="relative z-10 flex flex-col items-center gap-1">
              <button
                type="button"
                aria-label={`${name}, ${state}`}
                aria-current={now ? 'step' : undefined}
                aria-disabled={!done && !now ? true : undefined}
                onClick={() => {
                  if (done) lesson.onGoToStage(s)
                }}
                className={cn(
                  'grid size-12 place-items-center rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-white',
                  !done && !now && 'cursor-not-allowed',
                )}
              >
                <span
                  className={cn(
                    'grid place-items-center rounded-full',
                    now &&
                      'size-11 border-[3px] border-[#1e1e2e] bg-sun-300 text-[#1e1e2e] shadow-[0_0_0_3px_#fff]',
                    done &&
                      'size-9 border-[2.5px] border-[#1e1e2e] bg-[#bfe8dc] text-[#1e1e2e] shadow-[0_0_0_2px_#fff]',
                    !done && !now && 'size-9 border-2 border-white/60 bg-[#141424] text-white/75',
                  )}
                >
                  {done ? (
                    <Check className="size-5" strokeWidth={3.4} aria-hidden />
                  ) : (
                    <Icon className={now ? 'size-5' : 'size-4'} aria-hidden />
                  )}
                </span>
              </button>
              {/* Names only where there is room; on a phone the step line names the stage. */}
              <span
                aria-hidden
                className={cn(
                  'hidden text-xs font-extrabold whitespace-nowrap sm:block phone-land:hidden',
                  now ? 'text-sun-300' : done ? 'text-white' : 'text-white/75',
                )}
              >
                {name}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The current step on one line; the full instruction and read-aloud open under it. */
function StepLine({ lesson }: { lesson: StageLesson }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <section
      aria-label={t('player.step', { n: lesson.stepNumber, total: lesson.total })}
      className={cn(!lesson.compact && 'mt-1 border-t border-white/25 pt-1')}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-2 rounded-2xl px-2 text-start outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[11px] font-bold tracking-[0.08em] text-sun-300 uppercase">
            {t('player.step', { n: lesson.stepNumber, total: lesson.total })} ·{' '}
            {t(`stage.${lesson.current}`)}
          </span>
          <span className="block truncate text-base leading-snug font-extrabold">
            {lesson.title}
          </span>
        </span>
        <span className="sr-only">{t(open ? 'camStage.hideStep' : 'camStage.showStep')}</span>
        {open ? (
          <ChevronUp className="size-5 shrink-0" aria-hidden />
        ) : (
          <ChevronDown className="size-5 shrink-0" aria-hidden />
        )}
      </button>
      {open && (
        <div className="flex items-start gap-2 px-2 pb-1">
          {/* A long step scrolls inside the card instead of running under the bar. */}
          <p className="max-h-[30dvh] min-w-0 flex-1 overflow-y-auto text-base leading-relaxed phone-land:max-h-[calc(100dvh-var(--stage-bar,0px)-9.5rem)]">
            {lesson.text}
          </p>
          {lesson.onReadAloud && (
            <button
              type="button"
              onClick={lesson.onReadAloud}
              aria-label={t('ai.speak')}
              className={PILL}
            >
              <Volume2 className="size-5" aria-hidden />
            </button>
          )}
        </div>
      )}
    </section>
  )
}
