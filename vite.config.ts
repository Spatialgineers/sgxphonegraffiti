/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { faltan } from './herramientas/archivos.mjs';

// El motor de la mano (WASM) tiene que ser de la misma versión que su JS.
const { version } = JSON.parse(readFileSync(new URL('./node_modules/@mediapipe/tasks-vision/package.json', import.meta.url), 'utf8'));

/** Lo que descomprime los modelos sale de three al empaquetar: así no hay que guardarlo en el repo. */
const draco = (): Plugin => ({
  name: 'draco',
  generateBundle() {
    for (const f of ['draco_wasm_wrapper.js', 'draco_decoder.wasm'])
      this.emitFile({ type: 'asset', fileName: `draco/${f}`, source: readFileSync(new URL(`./node_modules/three/examples/jsm/libs/draco/gltf/${f}`, import.meta.url)) });
  },
});

/** Si a la copia de AI Studio le faltan archivos, los nombra todos y no solo el primero. */
const copiaCompleta = (): Plugin => ({
  name: 'copia-completa',
  buildEnd(error) {
    const f = faltan(process.cwd());
    if (!f.length) return;
    const di = `A esta copia le faltan ${f.length} archivos que sí están en GitHub:\n  ${f.join('\n  ')}\nEn AI Studio: "Pull changes" otra vez y recargar. No le des a "Fix".`;
    if (error) error.message = `${di}\n\n${error.message}`;
    else this.warn(di);
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), draco(), copiaCompleta()],
  define: { __MEDIAPIPE_VERSION__: JSON.stringify(version) },
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: (id) => (/node_modules\/(three|three-mesh-bvh|postprocessing)\//.test(id) ? 'three' : undefined) } },
  },
  test: { environment: 'node' },
});
