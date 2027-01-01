import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { built } from '../../scripts/pages.mjs';

// API calls go to "npm run dev", which runs the Worker on this port. API=<address> uses another one.
const api = process.env.API ?? 'http://localhost:8787';

export default defineConfig(async ({ command, mode }) => ({
  // The site is built first. Its mark says which pages this admin can make.
  define: {
    __CODE__: JSON.stringify(command === 'build' && mode !== 'test' ? (await built()).code : ''),
  },
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../dist/admin', emptyOutDir: true },
  server: { proxy: { '^/(api|photos|resume)/': { target: api, changeOrigin: true } } },
}));
