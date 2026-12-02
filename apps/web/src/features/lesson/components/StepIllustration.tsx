/**
 * Original step illustrations (P3-12): small inline SVGs drawn for Sinag Lab, one per
 * lesson stage, tinted with the theme. No external art, so they work offline and are
 * credited as original work (CREDITS.md). Decorative: the step text carries the meaning.
 */
const STROKE = 'currentColor'

function Cups() {
  // Prepare: three clear cups on a tray.
  return (
    <g fill="none" stroke={STROKE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 70h92" />
      {[22, 50, 78].map((x) => (
        <g key={x}>
          <path d={`M${x} 34l3 32h14l3-32z`} fill="var(--surface)" />
          <path d={`M${x + 2} 50h16`} opacity=".5" />
        </g>
      ))}
    </g>
  )
}

function Think() {
  // Predict: a cup with a thought bubble and a question mark.
  return (
    <g fill="none" stroke={STROKE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M30 40l4 30h18l4-30z" fill="var(--surface)" />
      <path d="M33 56h20" fill="none" opacity=".5" />
      <circle cx="80" cy="30" r="18" fill="var(--surface)" />
      <circle cx="62" cy="52" r="4" />
      <path d="M74 25a6 6 0 1 1 9 5c-2 1-3 2-3 5" />
      <circle cx="80" cy="41" r="1" fill={STROKE} />
    </g>
  )
}

function Pour() {
  // Do: a dropper adding drops to a cup, with a colour change.
  return (
    <g fill="none" stroke={STROKE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M40 46l4 26h22l4-26z" fill="var(--surface)" />
      <path
        d="M43 58c8 3 16-3 24 0v12H45z"
        fill="var(--color-brand-300)"
        stroke="none"
        opacity=".75"
      />
      <path d="M72 12l-14 22" />
      <rect
        x="70"
        y="4"
        width="10"
        height="12"
        rx="4"
        transform="rotate(33 75 10)"
        fill="var(--surface)"
      />
      <path d="M57 38v4M55 44c0 2 4 2 4 0" />
    </g>
  )
}

function Look() {
  // Observe: a magnifier over cups of different colours.
  const colours = ['#e2457a', '#7a4fa8', '#3e6fc9', '#2f9a8a']
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {colours.map((c, i) => (
        <g key={c}>
          <path
            d={`M${14 + i * 24} 46l2 22h12l2-22z`}
            fill="var(--surface)"
            stroke={STROKE}
            strokeWidth="2.5"
          />
          <path d={`M${15.5 + i * 24} 56h13l-1 11h-11z`} fill={c} />
        </g>
      ))}
      <circle
        cx="78"
        cy="28"
        r="15"
        fill="var(--surface)"
        fillOpacity=".7"
        stroke={STROKE}
        strokeWidth="3"
      />
      <path d="M89 39l12 12" stroke={STROKE} strokeWidth="5" />
    </g>
  )
}

function Explain() {
  // Explain: speech bubbles with a lightbulb idea.
  return (
    <g fill="none" stroke={STROKE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M12 20h50a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H32l-10 10v-10h-4a6 6 0 0 1-6-6V26a6 6 0 0 1 6-6z"
        fill="var(--surface)"
      />
      <path d="M24 32h30M24 41h20" opacity=".6" />
      <path
        d="M86 18a14 14 0 0 1 8 25c-2 2-3 4-3 7h-10c0-3-1-5-3-7a14 14 0 0 1 8-25z"
        fill="var(--color-sun-200)"
      />
      <path d="M81 56h10M83 62h6" />
    </g>
  )
}

const ART: Record<string, () => React.JSX.Element> = {
  prepare: Cups,
  predict: Think,
  do: Pour,
  observe: Look,
  explain: Explain,
}

export function StepIllustration({ stage, className }: { stage: string; className?: string }) {
  const Art = ART[stage] ?? Cups
  return (
    <svg
      viewBox="0 0 120 80"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <Art />
    </svg>
  )
}
