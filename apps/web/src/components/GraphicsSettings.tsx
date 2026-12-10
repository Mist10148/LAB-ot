/**
 * Graphics section of Settings (P8-20): preset, bench view, what Auto chose, and the
 * advanced toggles. Changing a toggle switches the preset to Custom, starting from the
 * values currently in effect so nothing else jumps.
 */
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { InteractionPicker } from '@/components/InteractionPicker'
import { TrayPicker } from '@/components/TrayPicker'
import { Segmented } from '@/components/ui/segmented'
import { useBenchQuality } from '@/features/virtual/useBenchQuality'
import { useWebgl } from '@/lib/capabilities'
import { flags } from '@/lib/flags'
import { chooseBenchView, readDevice, useGraphicsQuality, type BenchReason } from '@/lib/graphics'
import {
  detailForPreset,
  useSettings,
  type BenchView,
  type GraphicsPreset,
  type GraphicsSettings as G,
  type ModelDetail,
  type PhysicsStyle,
} from '@/lib/settings'

const PRESETS: Exclude<GraphicsPreset, 'custom'>[] = ['auto', 'low', 'medium', 'high']
const VIEWS: BenchView[] = ['auto', '2d', '3d']
const SHARPNESS = [1, 1.5, 2] as const
type Toggle = 'antialias' | 'realisticGlass' | 'labels3d' | 'animations'
const TOGGLES: Toggle[] = ['antialias', 'realisticGlass', 'labels3d', 'animations']
const DETAILS: ModelDetail[] = ['auto', 'low', 'mid', 'high']
const STYLES: PhysicsStyle[] = ['auto', 'realistic', 'quirky']

/** Why Realistic isn't used, said next to the setting (P8-58). */
const REASON_KEY: Partial<Record<BenchReason, string>> = {
  tooHeavy: 'settings.physicsTooHeavy',
  unavailable: 'settings.physicsUnavailable',
  reducedMotion: 'settings.physicsReducedMotion',
}

export function GraphicsSettings() {
  const { t } = useTranslation()
  const graphics = useSettings((s) => s.graphics)
  const benchView = useSettings((s) => s.benchView)
  const update = useSettings((s) => s.update)
  const q = useGraphicsQuality()
  const custom = graphics.preset === 'custom'

  // What the advanced controls show: the saved custom values, or what the preset does.
  const shown: G = custom
    ? graphics
    : {
        ...graphics,
        sharpness: Math.min(2, Math.max(1, q.dpr)),
        antialias: q.antialias,
        realisticGlass: q.glass === 'physical',
        labels3d: q.labels3d,
      }
  const setCustom = (patch: Partial<G>) =>
    update({ graphics: { ...shown, ...patch, preset: 'custom' } })

  return (
    <div className="space-y-4">
      <div role="group" aria-labelledby="gfx-preset" className="space-y-1.5">
        <span id="gfx-preset" className="block text-sm font-bold">
          {t('settings.graphicsPreset')}
        </span>
        <Segmented
          options={PRESETS.map((p) => ({ value: p, label: t(`settings.preset_${p}`) }))}
          value={graphics.preset}
          // A preset sets the model detail too (Low → Low-poly … High → High-poly).
          onChange={(preset) =>
            update({ graphics: { ...graphics, preset, modelDetail: detailForPreset(preset) } })
          }
        />
        <p className="text-xs text-ink-soft" aria-live="polite">
          {custom
            ? t('settings.customNote')
            : graphics.preset === 'auto'
              ? t('settings.autoChose', { tier: t(`settings.preset_${q.autoTier}`) })
              : graphics.preset === 'low'
                ? t('settings.lowHint')
                : t('settings.graphicsHint')}
        </p>
      </div>

      <div role="group" aria-labelledby="gfx-view" className="space-y-1.5">
        <span id="gfx-view" className="block text-sm font-bold">
          {t('settings.benchView')}
        </span>
        <Segmented
          options={VIEWS.map((v) => ({ value: v, label: t(`settings.benchView_${v}`) }))}
          value={benchView}
          onChange={(v) => update({ benchView: v })}
        />
        <p className="text-xs text-ink-soft">{t('settings.benchViewHint')}</p>
      </div>

      {flags.physics && <BenchQualitySettings />}

      <div className="space-y-1.5">
        <span className="block text-sm font-bold">{t('settings.interaction')}</span>
        <InteractionPicker />
        <p className="text-xs text-ink-soft">{t('settings.interactionHint')}</p>
      </div>

      <div className="space-y-1.5">
        <span className="block text-sm font-bold">{t('settings.tray')}</span>
        <TrayPicker />
        <p className="text-xs text-ink-soft">{t('settings.trayHint')}</p>
      </div>

      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-6 shrink-0 accent-brand-700"
          checked={graphics.fitToMat}
          onChange={(e) => update({ graphics: { ...graphics, fitToMat: e.target.checked } })}
        />
        <span>
          <span className="block font-semibold">{t('settings.fitToMat')}</span>
          <span className="block text-xs text-ink-soft">{t('settings.fitToMatHint')}</span>
        </span>
      </label>

      <details className="group rounded-2xl bg-surface-2 p-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold">
          {t('settings.advanced')}
          <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 space-y-3">
          <div role="group" aria-labelledby="gfx-sharp" className="space-y-1.5">
            <span id="gfx-sharp" className="block text-sm font-bold">
              {t('settings.sharpness')}
            </span>
            <Segmented
              options={SHARPNESS.map((v) => ({ value: v, label: `${v}×` }))}
              value={SHARPNESS.reduce((a, b) =>
                Math.abs(b - shown.sharpness) < Math.abs(a - shown.sharpness) ? b : a,
              )}
              onChange={(sharpness) => setCustom({ sharpness })}
            />
          </div>
          {TOGGLES.map((key) => (
            <label key={key} className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-brand-700"
                checked={shown[key]}
                onChange={(e) => setCustom({ [key]: e.target.checked })}
              />
              <span className="font-semibold">{t(`settings.${key}`)}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}

/**
 * Model detail and physics style (P8-56, P8-58): always shown and always selectable. Model
 * detail chosen by hand switches the preset to Custom; physics style never does.
 */
function BenchQualitySettings() {
  const { t } = useTranslation()
  const graphics = useSettings((s) => s.graphics)
  const benchView = useSettings((s) => s.benchView)
  const update = useSettings((s) => s.update)
  const webgl = useWebgl()
  const view = chooseBenchView(benchView, graphics, readDevice(webgl))
  const { choice, auto } = useBenchQuality(view, false)
  const notice = choice.reason ? REASON_KEY[choice.reason] : undefined
  const detailName = (d: string) => t(`settings.modelDetail_${d}`)
  return (
    <>
      <div role="group" aria-labelledby="gfx-detail" className="space-y-1.5">
        <span id="gfx-detail" className="block text-sm font-bold">
          {t('settings.modelDetail')}
        </span>
        <Segmented
          wrap
          options={DETAILS.map((d) => ({ value: d, label: detailName(d) }))}
          value={graphics.modelDetail}
          onChange={(modelDetail) =>
            update({
              graphics:
                modelDetail === 'auto'
                  ? { ...graphics, modelDetail }
                  : {
                      ...graphics,
                      modelDetail,
                      preset: 'custom',
                      // Physical glass belongs to High-poly.
                      realisticGlass: modelDetail === 'high',
                    },
            })
          }
        />
        <p className="text-xs text-ink-soft">{t('settings.modelDetailHint')}</p>
      </div>

      <div role="group" aria-labelledby="gfx-physics" className="space-y-1.5">
        <span id="gfx-physics" className="block text-sm font-bold">
          {t('settings.physics')}
        </span>
        <Segmented
          options={STYLES.map((p) => ({ value: p, label: t(`settings.physics_${p}`) }))}
          value={graphics.physics}
          onChange={(physics) => update({ graphics: { ...graphics, physics } })}
        />
        <p className="text-xs text-ink-soft">{t('settings.physicsHint')}</p>
        {notice && (
          <p role="status" className="text-xs font-semibold text-ink" data-testid="physics-notice">
            {t(notice)}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-ink-soft" aria-live="polite" data-testid="bench-auto-chose">
          {t('settings.autoChoseBench', {
            detail: detailName(auto.detail),
            physics: t(`settings.physics_${auto.style}`),
          })}
        </p>
        <button
          type="button"
          className="min-h-11 rounded-xl px-3 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline dark:text-brand-300"
          onClick={() => update({ deviceCheck: null })}
        >
          {t('settings.retestDevice')}
        </button>
      </div>
    </>
  )
}
