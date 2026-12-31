/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// El motor de la mano (WASM) tiene que ser de la misma versión que su JS.
const { version } = JSON.parse(readFileSync(new URL('./node_modules/@mediapipe/tasks-vision/package.json', import.meta.url), 'utf8'));

export default defineConfig({
  // Rutas relativas: la app vive en una subcarpeta de GitHub Pages.
  base: './',
  plugins: [react()],
  define: { __MEDIAPIPE_VERSION__: JSON.stringify(version) },
  server: { port: 3000, host: '0.0.0.0', hmr: false },
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: (id) => (/node_modules\/(three|three-mesh-bvh|postprocessing)\//.test(id) ? 'three' : undefined) } },
  },
  test: { environment: 'node' },
});
