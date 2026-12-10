import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3005',
      '/webhook': 'http://localhost:3005',
      '/health': 'http://localhost:3005',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
