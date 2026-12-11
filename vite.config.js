import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// GitHub Pages önizlemesi: BASE=/KurabiyeAtolyesi/ VITE_STATIC=1 (bkz. tools/build_pages.mjs)
const STATIC = !!process.env.VITE_STATIC;

export default defineConfig({
  base: process.env.BASE || '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ...(STATIC ? {} : { admin: resolve(import.meta.dirname, 'admin.html') }),
      },
    },
  },
});
