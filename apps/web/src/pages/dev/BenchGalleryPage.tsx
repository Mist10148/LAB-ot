/**
 * Developer gallery of the bench (P8-39, BENCH-ART §12): every item in every state, in
 * 2D and 3D side by side, under Low and High, in light and dark. Screenshots and the
 * visual-regression snapshots are taken here. Registered only in development builds.
 *
 *   /dev/bench-gallery?view=both|2d|3d&preset=high|medium|low&theme=light|dark&still=1&section=…
 *   The preset sets the model detail (P8-56, P8-57): High-poly, Mid-poly or Low-poly.
 */
import { lazy, Suspense, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { CATALOG, itemHeight } from '@/features/bench/catalog'
import { liquidTable } from '@/features/bench/liquids'
import { Item2D, Stream2D } from '@/features/virtual/items2d'
import { spill2D } from '@/features/virtual/Bench2D'
import { leanLift, pivotOf } from '@/features/bench/restPose'
import { rimY, levelForVolume } from '@/features/bench/profile'
import { DEFAULT_GRAPHICS, detailForPreset } from '@/lib/settings'
import { resolveGraphics } from '@/lib/graphics'
import { SECTIONS, type Cell } from './galleryCells'

const GalleryRow3D = lazy(() =>
  import('./BenchGallery3D').then((m) => ({ default: m.GalleryRow3D })),
)

const BANDS = liquidTable({
  colorTable: (
    [
      ['red', [190, 30, 60]],
      ['red_pink', [215, 70, 130]],
      ['violet', [140, 60, 150]],
      ['purple', [100, 55, 140]],
      ['blue', [55, 75, 165]],
      ['blue_green', [40, 125, 140]],
      ['green', [70, 145, 70]],
      ['yellow', [205, 195, 70]],
    ] as const
  ).map(([label, rgb]) => ({
    label,
    name: { en: label, fil: label },
    phRange: '',
    rgb: [...rgb],
    class: 'neutral' as const,
  })),
})

function Cell2D({
  cell,
  still,
  detail,
}: {
  cell: Cell
  still: boolean
  detail: 'low' | 'mid' | 'high'
}) {
  const spec = CATALOG[cell.item]
  const tall = cell.item === 'balloon' ? 210 : Math.max(60, rimY(spec) + 30)
  const wide =
    Math.max(
      spec.footprint * 2 * (spec.stretchX ?? 1) + (spec.handle?.length ?? 0),
      cell.item === 'balloon' ? 150 : 60,
    ) + 40
  // A tipped item lies along the tray: fit its height across the cell instead.
  const lying = (cell.tilt ?? 0) > 45
  const s = lying
    ? Math.min(90 / (itemHeight(spec) + 30), 110 / wide) * 1.1
    : Math.min(110 / tall, 90 / wide) * 1.25
  const W = 120
  const H = 130
  const liquid = cell.liquid ? (BANDS.get(cell.liquid) ?? null) : null
  const level = levelForVolume(spec, cell.volumeMl ?? 0)
  // The same lift and spill as the bench (§12).
  const spill = cell.spill ? spill2D(cell.item, cell.spill.ml, cell.tilt ?? 90, false, s) : null
  return (
    <figure className="flex flex-col items-center gap-1" data-cell={cell.key}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="bench-backdrop h-32 w-28 rounded-xl text-[#3d3530] dark:text-[#e8e2da]"
        role="img"
        aria-label={cell.title}
      >
        <ellipse cx={W / 2} cy={H - 14} rx={W * 0.42} ry={7} fill="#efe6dc" />
        <g
          transform={`translate(${W / 2 - (spec.handle ? 25 : 0) - (lying ? (itemHeight(spec) * s) / 2 : 0)} ${H - 16})`}
        >
          {spill && cell.spill && (
            <ellipse
              cx={spill.cx}
              cy={spill.cy}
              rx={spill.rx}
              ry={spill.ry}
              fill={`rgb(${(BANDS.get(cell.spill.liquid)?.rgb ?? [200, 200, 200]).join(',')})`}
              fillOpacity={0.55}
            />
          )}
          <g
            transform={
              cell.tilt
                ? `translate(0 ${-leanLift(cell.item, cell.tilt) * s}) rotate(${cell.tilt} ${pivotOf(cell.item) * s} 0)`
                : undefined
            }
          >
            <Item2D
              item={cell.item}
              lean={cell.tilt}
              detail={detail}
              scale={s}
              liquid={liquid}
              volumeMl={cell.volumeMl ?? 0}
              fill={cell.fill}
              highlight={cell.highlight ?? null}
              effects={cell.effects}
              timing={{ delayMs: 0, durationMs: 4000, settleMs: 2000 }}
              seq={7}
              precipitate={cell.precipitate ? (BANDS.get(cell.precipitate) ?? null) : null}
              still={still}
              frozen
            />
          </g>
          {cell.pouring && (
            <Stream2D
              from={{ x: -10, y: -(rimY(spec) + 60) * s }}
              to={{ x: 0, y: -(level + 1) * s }}
              liquid={cell.stream ? (BANDS.get(cell.stream) ?? liquid) : liquid}
              width={3.5}
            />
          )}
        </g>
      </svg>
      <figcaption className="text-xs font-semibold text-ink-soft">{cell.title}</figcaption>
    </figure>
  )
}

export function BenchGalleryPage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') ?? 'both'
  const p = params.get('preset')
  const preset = p === 'low' || p === 'medium' ? p : 'high'
  const theme = params.get('theme') === 'dark' ? 'dark' : 'light'
  const still = params.get('still') === '1'
  const only = params.get('section')
  const quality = useMemo(
    () => ({
      ...resolveGraphics(
        { ...DEFAULT_GRAPHICS, preset, modelDetail: detailForPreset(preset) },
        {
          webgl: true,
          deviceMemory: 8,
          cores: 8,
          devicePixelRatio: 1,
          screenWidth: 1440,
          screenHeight: 900,
        },
      ),
      animations: !still,
      dpr: 1,
    }),
    [preset, still],
  )
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])
  const set = (k: string, v: string) => setParams((p) => (p.set(k, v), p), { replace: true })
  return (
    <div className="space-y-6" data-testid="bench-gallery">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Bench gallery</h1>
        {(['both', '2d', '3d'] as const).map((v) => (
          <button
            key={v}
            className="rounded-lg border px-2 py-1 text-sm aria-pressed:bg-sun-200"
            aria-pressed={view === v}
            onClick={() => set('view', v)}
          >
            {v}
          </button>
        ))}
        {(['high', 'medium', 'low'] as const).map((v) => (
          <button
            key={v}
            className="rounded-lg border px-2 py-1 text-sm aria-pressed:bg-sun-200"
            aria-pressed={preset === v}
            onClick={() => set('preset', v)}
          >
            {v}
          </button>
        ))}
        {(['light', 'dark'] as const).map((v) => (
          <button
            key={v}
            className="rounded-lg border px-2 py-1 text-sm aria-pressed:bg-sun-200"
            aria-pressed={theme === v}
            onClick={() => set('theme', v)}
          >
            {v}
          </button>
        ))}
      </header>
      {SECTIONS.filter((s) => !only || s.id === only).map((section) => (
        <section key={section.id} className="space-y-2" data-section={section.id}>
          <h2 className="font-semibold">{section.title}</h2>
          {view !== '3d' && (
            <div className="flex flex-wrap gap-2" data-gallery-2d>
              {section.cells.map((c) => (
                <Cell2D key={c.key} cell={c} still={still} detail={quality.detail} />
              ))}
            </div>
          )}
          {view !== '2d' &&
            // At most eight items per 3D row, so each stays big enough to judge.
            Array.from({ length: Math.ceil(section.cells.length / 8) }, (_, i) =>
              section.cells.slice(i * 8, i * 8 + 8),
            ).map((row, i) => (
              <Suspense key={i} fallback={<div className="h-56 rounded-2xl bg-surface-2" />}>
                <GalleryRow3D
                  cells={row}
                  quality={quality}
                  dark={theme === 'dark'}
                  camera={section.camera}
                />
              </Suspense>
            ))}
        </section>
      ))}
    </div>
  )
}
