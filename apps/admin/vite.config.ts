import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// API calls go to "npm run dev", which runs the Worker on this port. API=<address> uses another one.
const api = process.env.API ?? 'http://localhost:8787';

export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../dist/admin', emptyOutDir: true },
  server: { proxy: { '^/(api|photos)/': { target: api, changeOrigin: true } } },
});
