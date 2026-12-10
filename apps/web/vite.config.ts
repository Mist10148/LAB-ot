/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import vercel from '../../vercel.json' with { type: 'json' }
import { flagDefines } from './src/lib/flagDefaults.ts'

/**
 * The production security headers (CSP, Permissions-Policy, …) from vercel.json, so
 * `vite preview` and the e2e tests run under the same rules as the deployed app.
 */
const productionHeaders: Record<string, string> = Object.fromEntries(
  (vercel.headers.find((h) => h.source === '/(.*)')?.headers ?? []).map((h) => [h.key, h.value]),
)

/**
 * Versioned asset URLs (the service worker caches /ort/ and /models/ "cache first"):
 * the onnxruntime-web version names the runtime folder (scripts/sync-assets.mjs), and a
 * content hash of the bundled model is added as ?v=, so a retrained model or an upgraded
 * runtime is fetched fresh instead of served from an old cache entry.
 */
const ortEntry = createRequire(import.meta.url).resolve('onnxruntime-web')
const ORT_VERSION: string = JSON.parse(
  readFileSync(ortEntry.slice(0, ortEntry.lastIndexOf('dist')) + 'package.json', 'utf8'),
).version
const MODEL_FILE = new URL('./public/models/sinag-detector-v0-coco-320.onnx', import.meta.url)
const MODEL_HASH = createHash('sha256').update(readFileSync(MODEL_FILE)).digest('hex').slice(0, 8)
const LAB_MODEL_FILE = new URL('./public/models/sinag-detector-lab-320.onnx', import.meta.url)
const LAB_MODEL_HASH = createHash('sha256')
  .update(readFileSync(LAB_MODEL_FILE))
  .digest('hex')
  .slice(0, 8)

/** node_modules packages (module ids use forward slashes on every OS). */
const vendor = (names: string) => new RegExp(`node_modules/(${names})/`)

/**
 * onnxruntime-web references its 28.7 MB wasm with `new URL(…, import.meta.url)`, so Vite
 * copied it into dist/assets. The detector sets `wasmPaths` to /ort/<version>/ (copied
 * by scripts/sync-assets.mjs), so that copy was never loaded: drop it from the bundle.
 */
const dropBundledOrtWasm = (): Plugin => ({
  name: 'drop-bundled-ort-wasm',
  apply: 'build',
  generateBundle(_options, bundle) {
    for (const name of Object.keys(bundle))
      if (/(^|\/)ort-wasm[^/]*\.wasm$/.test(name)) delete bundle[name]
  },
})

/**
 * Feature flags reach the code as `'true'` or `'false'` (B-157), for every flag in
 * `src/lib/flagDefaults.ts` whether it is set or not (B-168): an unset flag gets its
 * default, so the raw compares that drop a flagged page's chunk at build time
 * (router.tsx) agree with `src/lib/flags.ts`.
 */
const normalizeFeatureFlags = (): Plugin => ({
  name: 'normalize-feature-flags',
  config(config, { mode }) {
    const env = loadEnv(mode, config.envDir || process.cwd(), 'VITE_FEATURE_')
    return { define: flagDefines(env) }
  },
})

export default defineConfig({
  define: {
    __ORT_VERSION__: JSON.stringify(ORT_VERSION),
    __MODEL_HASH__: JSON.stringify(MODEL_HASH),
    __LAB_MODEL_HASH__: JSON.stringify(LAB_MODEL_HASH),
  },
  preview: { headers: productionHeaders },
  // `npm run dev:https` (scripts/dev-https.mjs): the LAN dev server over https with a local
  // self-signed certificate, so phones on the same Wi-Fi can open the camera.
  server: process.env.DEV_HTTPS
    ? {
        https: {
          key: readFileSync(new URL('./.cert/key.pem', import.meta.url)),
          cert: readFileSync(new URL('./.cert/cert.pem', import.meta.url)),
        },
      }
    : undefined,
  plugins: [
    normalizeFeatureFlags(),
    react(),
    tailwindcss(),
    dropBundledOrtWasm(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'LAB-ot',
        short_name: 'LAB-ot',
        description: 'AI lab partner for Philippine science classrooms',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#f7f6f1',
        background_color: '#f7f6f1',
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
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,json,glb,mp3}'],
        // Skip model/runtime binaries and the WebXR desktop-emulator room assets.
        globIgnores: [
          '**/ort/**',
          '**/models/**',
          '**/*.wasm',
          '**/assets/*room*',
          '**/assets/emulate*',
          '**/assets/office*',
          // Physics engines (P8-50+): only devices that run them may download them (B-137).
          '**/assets/physics-*',
          '**/assets/rapier3d-*',
          '**/assets/planck2d-*',
          // Hand mode (P8-179): its runtime, wasm and model download only when it is used.
          '**/assets/hand-tracking-*',
          '**/mediapipe/**',
          '**/*.task',
        ],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Physics engine chunks are left out of the precache (B-137): a phone on Quirky
            // physics never downloads them. A device that loads one keeps it for offline use.
            urlPattern: ({ url }) =>
              /\/assets\/(physics-|rapier3d-|planck2d-)[^/]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'lab-ot-physics',
              // Hashed file names: an app update brings a new name, the old one ages out.
              expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Background Sync (P6-07): an outbox upload that fails for lack of network is
            // queued by the service worker and replayed when the connection returns, even
            // if the app was closed (Chromium's SyncManager; elsewhere on the next start).
            // The page's own outbox keeps retrying too; upserts on client UUIDs make the
            // duplicate harmless, and the server ignores a session row older than the one
            // it has (B-114). Requests carry the ~1 h access token, so they are kept for an
            // hour only: later replays would be refused anyway.
            urlPattern: ({ url }) => /\/rest\/v1\/(sessions|events)$/.test(url.pathname),
            method: 'POST',
            handler: 'NetworkOnly',
            options: {
              backgroundSync: {
                name: 'lab-ot-outbox',
                options: { maxRetentionTime: 60 },
              },
            },
          },
          {
            // Hand mode (P8-179): MediaPipe's runtime chunk and wasm, cached the first time
            // Hand mode is turned on so it works offline afterwards. The model is under
            // /models/ (next rule). Versioned paths and hashed names: old ones age out.
            urlPattern: ({ url }) =>
              /\/mediapipe\//.test(url.pathname) ||
              /\/assets\/hand-tracking-[^/]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'lab-ot-hand',
              expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => /\/(models|ort)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sinag-models',
              // URLs are versioned, so old runtimes and models age out of the cache.
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 60 },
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
  worker: { format: 'es', plugins: () => [dropBundledOrtWasm()] },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: an app update does not re-download the framework (P8-07).
        // React has the highest priority: with the old manualChunks, react and its JSX
        // runtime were pulled into the dexie and motion chunks as dependencies, so the
        // animation library loaded at start-up on every page.
        codeSplitting: {
          groups: [
            // Physics engines (P8-52, P8-54): lazy, own chunks, kept out of the precache
            // (B-137), so a phone on Quirky physics never downloads them. Only the engine
            // packages: a group also takes in what its modules import, and the app's own
            // physics files share code with the player.
            { name: 'physics-rapier3d', test: vendor('@dimforge/rapier3d-compat'), priority: 50 },
            { name: 'physics-planck', test: vendor('planck'), priority: 50 },
            // Hand mode's MediaPipe runtime (P8-179): lazy, its own chunk, not precached.
            { name: 'hand-tracking', test: vendor('@mediapipe/tasks-vision'), priority: 50 },
            { name: 'react', test: vendor('react|react-dom|react-router|scheduler'), priority: 40 },
            { name: 'i18n', test: vendor('i18next|react-i18next'), priority: 30 },
            { name: 'dexie', test: vendor('dexie|dexie-react-hooks'), priority: 20 },
            { name: 'motion', test: vendor('framer-motion|motion-dom|motion-utils'), priority: 10 },
            // Lessons, catalog and materials (bundled for offline use) in their own chunk:
            // a lesson edit no longer changes the app's code chunk and the other way round,
            // so a school's phones download only what changed; it still loads at start-up.
            {
              name: 'content',
              test: /[\\/]lessons[\\/][^\\/]+(?:[\\/]lesson)?\.json$/,
              priority: 5,
            },
          ],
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
