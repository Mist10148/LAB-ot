import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/inter'
import './index.css'
import './i18n'
import { router } from './app/router'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Animations respect the device's "reduce motion" setting. */}
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  </StrictMode>,
)
