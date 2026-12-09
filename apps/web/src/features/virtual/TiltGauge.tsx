import { useTranslation } from 'react-i18next'
import { MAX_TILT_DEG } from '@/features/bench/interaction'
import { POUR_TILT_DEG } from '@/lib/gestures'

const SIZE = 56
const R = 22
/** A point on the gauge's arc at `deg` of tilt (0 at the top, turning clockwise). */
const at = (deg: number) => {
  const a = ((deg / MAX_TILT_DEG) * 180 - 90) * (Math.PI / 180)
  return [SIZE / 2 + R * Math.cos(a), SIZE / 2 + 4 + R * Math.sin(a)] as const
}
const arc = (deg: number) => {
  const [x, y] = at(Math.max(0.5, deg))
  const [x0, y0] = at(0)
  return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x} ${y}`
}

/**
 * While a source is held (P8-198): how far it is tipped, with the pour angle marked, and
 * the one line of coaching on how to tip it. Both benches show the same; `below` moves it
 * under the camera overlay's status line, and `'hand'` further down, under the Hand mode
 * panel too (P8-299).
 */
export function TiltGauge({
  tilt,
  below = false,
  onPutDown,
}: {
  tilt: number
  below?: boolean | 'hand'
  /** Drop the held source without pouring (the button; Escape does the same). */
  onPutDown?: () => void
}) {
  const { t } = useTranslation()
  const [mx, my] = at(POUR_TILT_DEG)
  const pouring = tilt >= POUR_TILT_DEG
  return (
    <div
      data-testid="tilt-gauge"
      className={`pointer-events-none absolute right-2 ${below === 'hand' ? 'top-28' : below ? 'top-12' : 'top-2'} z-10 flex max-w-[20rem] items-center gap-2 rounded-xl bg-black/70 py-1 pl-1 pr-3 text-sm font-semibold text-white`}
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="meter"
        aria-label={t('player.tiltGauge')}
        aria-valuemin={0}
        aria-valuemax={MAX_TILT_DEG}
        aria-valuenow={tilt}
        aria-valuetext={`${tilt}°`}
      >
        <path d={arc(MAX_TILT_DEG)} fill="none" stroke="rgb(255 255 255 / 0.3)" strokeWidth={6} />
        {tilt > 0 && (
          <path
            d={arc(tilt)}
            fill="none"
            stroke={pouring ? '#7dd3fc' : '#ffcb4a'}
            strokeWidth={6}
            strokeLinecap="round"
          />
        )}
        <circle cx={mx} cy={my} r={2.5} fill="white" />
        <text x={SIZE / 2} y={SIZE / 2 + 10} textAnchor="middle" fontSize={12} fill="white">
          {tilt}°
        </text>
      </svg>
      <span>{pouring ? t('player.tiltPouring') : t('player.tiltCoach')}</span>
      {onPutDown && (
        <button
          type="button"
          data-testid="put-down"
          onClick={onPutDown}
          className="pointer-events-auto ml-1 shrink-0 rounded-lg border-2 border-white/80 px-2 py-1 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {t('player.putDown')}
        </button>
      )}
    </div>
  )
}
