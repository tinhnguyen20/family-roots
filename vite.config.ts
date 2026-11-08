import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/yjs': {
        target: 'ws://localhost:4000',
        ws: true,
        changeOrigin: true,
      },
    },
    // Hostnames only, no scheme. Leading dot matches any subdomain, so new
    // quick-tunnel names (`cloudflared tunnel --url`) work without editing this.
    allowedHosts: ['.trycloudflare.com', "rootedbranches.app"],
  },
})
