/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Konfigurasi Vite + Vitest dalam satu file.
export default defineConfig({
  // Path relatif: hasil build bisa dibuka dari sub-folder mana pun
  // (GitHub Pages /nama-repo/, Netlify, Vercel, Cloudflare Pages) tanpa ubah konfigurasi.
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
});
