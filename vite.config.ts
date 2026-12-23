/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** GitHub Pages sirve la app en este subdirectorio, no en la raiz. */
const BASE = '/sinimaps/'

// https://vite.dev/config/
export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Una version nueva espera a que se cierre la app. Recargar sola podria
      // tirar una nota a medio escribir.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      manifest: {
        name: 'SiniMaps',
        short_name: 'SiniMaps',
        description: 'Spots de viaje guardados sobre un mapa.',
        lang: 'es',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        theme_color: '#0284c7',
        background_color: '#ffffff',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Solo el shell, que es propio. NO ANADIR `runtimeCaching` para dominios
        // de Google: sus terminos no permiten guardar ni los tiles del mapa ni
        // el contenido de Place Details. Ver DECISIONS.md.
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Relativo al service worker, para que siga dentro de `BASE`.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    // jsdom da un DOM a los tests de componentes; fake-indexeddb (cargado en
    // el setup) da la IndexedDB que necesita Dexie.
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: true,
    // Por encima de lo que esperan los `findBy` (ver test-setup.ts).
    testTimeout: 20_000,
  },
})
