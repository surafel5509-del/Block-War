import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      // Proxy Colyseus WebSocket to local server during dev
      '/ws': {
        target: 'ws://localhost:2567',
        ws: true,
        changeOrigin: true
      }
    }
  },
  preview: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  build: { outDir: 'dist', sourcemap: false }
});
