import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ isSsrBuild }) => ({
  base: '/',
  plugins: [react(), tailwindcss()],
  // The second build makes the program that turns content into ready pages.
  build: {
    outDir: isSsrBuild ? '../../dist-pages' : '../../dist',
    emptyOutDir: true,
    // The safety rules of the site allow files, not data inside the styles.
    assetsInlineLimit: 0,
    copyPublicDir: !isSsrBuild,
  },
  // API calls go to "npm run dev", which runs the Worker on this port.
  server: { proxy: { '/api': 'http://localhost:8787' } },
}));
