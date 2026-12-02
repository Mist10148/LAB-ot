/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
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
        orientation: 'portrait',
        theme_color: '#0f766e',
        background_color: '#f8fafc',
        categories: ['education'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the app shell; large model/runtime files are cached on first use.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json}'],
        // Skip model/runtime binaries and the WebXR desktop-emulator room assets.
        globIgnores: ['**/ort/**', '**/models/**', '**/*.wasm', '**/assets/*room*', '**/assets/emulate*', '**/assets/office*'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/(models|ort)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'sinag-models', expiration: { maxEntries: 30 } },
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
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
