import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/inter'
import './index.css'
import './i18n'
import { router } from './app/router'
import { flags } from './lib/flags'

// Custom lessons (P7-16) are registered before the first render so links to them resolve.
// A slow or failing IndexedDB never blocks the app for more than a moment.
async function loadCustom() {
  if (!flags.lessonBuilder) return
  const { loadCustomLessons } = await import('./features/builder/store')
  await Promise.race([loadCustomLessons(), new Promise((r) => setTimeout(r, 800))])
}

void loadCustom()
  .catch(() => undefined)
  .finally(render)

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {/* Animations respect the device's "reduce motion" setting. */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </StrictMode>,
  )
}
