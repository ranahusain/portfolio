import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../dist/admin', emptyOutDir: true },
  // API calls go to "npm run dev", which runs the Worker on this port.
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
