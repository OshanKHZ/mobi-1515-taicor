import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Same-origin /api in dev, mirroring the Vercel deploy.
  // fs.allow: the mock imports the engine's case JSON from ../engine/cases.
  server: { proxy: { '/api': 'http://127.0.0.1:8765' }, fs: { allow: ['..'] } },
})
