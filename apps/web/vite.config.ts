/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import vercel from '../../vercel.json'

/**
 * The production security headers (CSP, Permissions-Policy, …) from vercel.json, so
 * `vite preview` and the e2e tests run under the same rules as the deployed app.
 */
const productionHeaders: Record<string, string> = Object.fromEntries(
  (vercel.headers.find((h) => h.source === '/(.*)')?.headers ?? []).map((h) => [h.key, h.value]),
)

export default defineConfig({
  preview: { headers: productionHeaders },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Sinag Lab',
        short_name: 'Sinag Lab',
        description: 'AI lab partner for Philippine science classrooms',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#b53418',
        background_color: '#fbf7f2',
        categories: ['education'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the app shell; large model/runtime files are cached on first use.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json}'],
        // Skip model/runtime binaries and the WebXR desktop-emulator room assets.
        globIgnores: [
          '**/ort/**',
          '**/models/**',
          '**/*.wasm',
          '**/assets/*room*',
          '**/assets/emulate*',
          '**/assets/office*',
        ],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/(models|ort)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sinag-models',
              expiration: { maxEntries: 30 },
              // Never cache an error page or an SPA fallback as the model.
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@content': fileURLToPath(new URL('../../lessons', import.meta.url)),
    },
  },
  optimizeDeps: {
    // onnxruntime-web loads its wasm/mjs files dynamically; pre-bundling breaks that.
    exclude: ['onnxruntime-web'],
  },
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: an app update does not re-download the framework (P8-07).
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react'
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
          if (/node_modules\/(dexie|dexie-react-hooks)\//.test(id)) return 'dexie'
          if (/node_modules\/(i18next|react-i18next)\//.test(id)) return 'i18n'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
