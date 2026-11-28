import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    // PWA instalável. SW só no build (preview/Vercel); no `vite` dev fica desligado.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script', // registerSW.js no index.html
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Urca · Central de Mobilidade',
        short_name: 'Urca',
        description: 'Avisos e chegada dos ônibus no seu ponto, em tempo real.',
        lang: 'pt-BR',
        start_url: '/ponto', // quem instala é o passageiro; a Central abre pelo navegador
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0e7aff',
        background_color: '#ffffff',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024, // chunk do mapbox-gl passa de 2 MB
        navigateFallback: '/index.html', // offline: abre o shell; as telas já mostram o erro de rede
        navigateFallbackDenylist: [/^\/api\//],
        // /api nunca vai para o cache: avisos mudam a cada 5 s e a Central tem dados restritos.
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith('/api/'), handler: 'NetworkOnly' }],
      },
      devOptions: { enabled: false },
    }),
  ],
  // Same-origin /api in dev, mirroring the Vercel deploy.
  // fs.allow: the mock imports the engine's case JSON from ../engine/cases.
  server: { proxy: { '/api': 'http://127.0.0.1:8765' }, fs: { allow: ['..'] } },
})
