import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The API the dev server proxies to. docker-compose.dev.yml points it at the API container.
const apiTarget = process.env.API_TARGET ?? 'http://localhost:4000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    watch: process.env.CHOKIDAR_USEPOLLING ? { usePolling: true } : undefined,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/yjs': {
        target: apiTarget.replace(/^http/, 'ws'),
        ws: true,
        changeOrigin: true,
      },
    },
    // Hostnames only, no scheme. Leading dot matches any subdomain, so new
    // quick-tunnel names (`cloudflared tunnel --url`) work without editing this.
    allowedHosts: ['.trycloudflare.com', "rootedbranches.app"],
  },
})
