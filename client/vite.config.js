import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite dev server config.
// We proxy /api requests to the Express backend during development
// so the frontend can call "/api/..." cleanly without hardcoding ports everywhere.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
