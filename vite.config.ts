import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envPrefix: ['VITE_', 'use_kofi'],
  server: {
    host: true,
    port: 5173,
  },
  build: { target: 'es2021', chunkSizeWarningLimit: 900 },
});
