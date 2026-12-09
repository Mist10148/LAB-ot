/**
 * Hand trace recorder (P8-278): flag builds only (it lives in the lazy HandLayer), and only
 * with `?handrec=1` in the address. It keeps the 21 hand points and a time for each frame,
 * in memory, and offers them as a JSON download on this device. It never reads, keeps or
 * sends a picture: the video element is not touched.
 */
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { Landmarks } from '@/features/bench/input/hand'
import { SCENARIOS, type HandTrace, type Scenario } from '@/features/bench/input/trace'
import type { Handedness } from '@/features/bench/input/useHandTracker'

/** Long enough for any scenario (30 fps × 60 s); older frames are dropped. */
const MAX_FRAMES = 1800

export interface Recorder {
  enabled: boolean
  recording: boolean
  frames: number
  add: (lm: Landmarks | null, tMs: number, hand: Handedness) => void
  start: () => void
  stop: (scenario: Scenario, note: string) => string | null
}

export function useRecorder(): Recorder {
  const enabled = useMemo(() => new URLSearchParams(window.location.search).has('handrec'), [])
  const buf = useRef<HandTrace['frames']>([])
  const hand = useRef<Handedness>('Unknown')
  const on = useRef(false)
  const [recording, setRecording] = useState(false)
  const [frames, setFrames] = useState(0)
  return useMemo(
    () => ({
      enabled,
      recording,
      frames,
      add(lm, tMs, h) {
        if (!on.current) return
        if (h !== 'Unknown') hand.current = h
        buf.current.push({
          t: Math.round(tMs),
          lm: lm ? lm.map((p) => [round(p.x), round(p.y), round(p.z ?? 0)]) : null,
        })
        if (buf.current.length > MAX_FRAMES) buf.current.shift()
        if (buf.current.length % 15 === 0) setFrames(buf.current.length)
      },
      start() {
        buf.current = []
        hand.current = 'Unknown'
        on.current = true
        setFrames(0)
        setRecording(true)
      },
      stop(scenario, note) {
        on.current = false
        setRecording(false)
        if (!buf.current.length) return null
        const trace: HandTrace = {
          v: 1,
          scenario,
          hand: hand.current,
          source: 'recorded',
          w: 640,
          h: 480,
          note: note.slice(0, 120),
          frames: buf.current,
        }
        buf.current = []
        return URL.createObjectURL(new Blob([JSON.stringify(trace)], { type: 'application/json' }))
      },
    }),
    [enabled, recording, frames],
  )
}

const round = (v: number) => Math.round(v * 10000) / 10000

export function HandRecorder({ recorder }: { recorder: Recorder }) {
  const { t } = useTranslation()
  const [scenario, setScenario] = useState<Scenario>('pinch-carry-release')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<string | null>(null)
  return (
    <div
      data-testid="hand-recorder"
      className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-2 text-sm"
    >
      <p className="w-full text-xs text-ink-muted">{t('hand.recNote')}</p>
      <label className="flex items-center gap-1">
        {t('hand.recScenario')}
        <select
          value={scenario}
          onChange={(e) => setScenario(e.target.value as Scenario)}
          disabled={recorder.recording}
          className="rounded-lg border border-line bg-surface px-2 py-1"
        >
          {SCENARIOS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-1 items-center gap-1">
        {t('hand.recDevice')}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('hand.recDevicePlaceholder')}
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1"
        />
      </label>
      {recorder.recording ? (
        <Button size="sm" onClick={() => setFile(recorder.stop(scenario, note))}>
          {t('hand.recStop', { n: recorder.frames })}
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (file) URL.revokeObjectURL(file)
            setFile(null)
            recorder.start()
          }}
        >
          {t('hand.recStart')}
        </Button>
      )}
      {file && (
        <a
          href={file}
          download={`hand-${scenario}-${Date.now()}.json`}
          className="font-semibold text-brand-700 underline"
        >
          {t('hand.recDownload')}
        </a>
      )}
    </div>
  )
}
