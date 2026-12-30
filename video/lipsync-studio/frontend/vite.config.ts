import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // the fonts and the logo come from public/ of the site
  server: { port: 5173, fs: { allow: ['../../..'] }, proxy: { '/api': 'http://127.0.0.1:8765' } },
})
