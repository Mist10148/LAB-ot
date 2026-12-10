import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/dm-sans'
// Marker Notebook's faces: declared here, downloaded only when that design is on.
import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/kalam/latin-400.css'
import './index.css'
import { ensureLocale } from './i18n'
import { useSettings } from './lib/settings'
import { router } from './app/router'
import { flags } from './lib/flags'
import { applyUiTier } from './lib/ui-tier'

// Custom lessons (P7-16) are registered before the first render so links to them resolve.
// A slow or failing IndexedDB never blocks the app for more than a moment.
async function loadCustom() {
  if (!flags.lessonBuilder) return
  const { loadCustomLessons } = await import('./features/builder/store')
  await Promise.race([loadCustomLessons(), new Promise((r) => setTimeout(r, 800))])
}

// A saved Filipino (or other non-English) choice loads its strings before the first
// render, so the app never flashes English first.
const firstLanguage = ensureLocale(useSettings.getState().locale).catch(() => undefined)

void Promise.all([loadCustom().catch(() => undefined), firstLanguage]).finally(render)

function render() {
  // Set the UI tier before the first paint, so a Lite phone never draws the paper grid.
  applyUiTier(useSettings.getState().graphics.preset)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {/* Animations respect "reduce motion": framer-motion views set MotionConfig
          themselves, CSS animations are shortened in index.css. */}
      <RouterProvider router={router} />
    </StrictMode>,
  )
}
