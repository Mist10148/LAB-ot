import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePrefersReducedMotion } from '@/lib/motion'
import type { BenchPlan, ReplayAction } from './benchReplay'

/**
 * After a drawing passes its check, shows the step happening on the on-screen bench (P7-29):
 * the lesson's own actions, one after the other, through the same bench the group could
 * use by hand. The plan exists only for a passed drawing, and the bench keeps its own
 * layout, so the note says the picture simulates the checked drawing.
 */
export function PaperReplay({
  plan,
  play,
}: {
  plan: BenchPlan
  /** Do one action on the bench; false when the bench refused it (already done, full). */
  play: (a: ReplayAction) => boolean
}) {
  const { t } = useTranslation()
  const reduced = usePrefersReducedMotion()
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  async function run() {
    if (running) return
    setRunning(true)
    for (const a of plan.actions) {
      if (!alive.current) return
      play(a)
      await new Promise((r) => setTimeout(r, reduced ? 300 : 1800))
    }
    if (!alive.current) return
    setRunning(false)
    setDone(true)
  }

  return (
    <div
      className="space-y-2 notebook rounded-[20px] border border-line p-3 pl-9"
      data-paper-replay
    >
      <p className="text-sm text-ink-muted">{t('paper.replayNote')}</p>
      <Button variant="secondary" size="md" onClick={() => void run()} disabled={running}>
        <Play className="size-4" aria-hidden />
        {running ? t('paper.replayRunning') : done ? t('paper.replayAgain') : t('paper.replay')}
      </Button>
    </div>
  )
}
