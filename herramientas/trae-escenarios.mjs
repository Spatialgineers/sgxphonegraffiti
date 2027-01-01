// Trae el cargador de escenarios del Almacén, ya compilado. Uso: node herramientas/trae-escenarios.mjs ../sgxalmacen
// Los escenarios (mallas, luz y cielo) no se traen: la app los pide en vivo a almacen.spatialgineers.com.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const repo = process.argv[2] ?? '../sgxalmacen';
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
const rama = 'origin/desarrollo';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'escenarios-'));
for (const f of ['escenario.ts', 'sombreado.ts', 'mapas.js']) fs.writeFileSync(path.join(dir, f), git('show', `${rama}:motor/escenarios/${f}`));
const r = await build({ entryPoints: [path.join(dir, 'escenario.ts')], bundle: true, format: 'esm', external: ['three'], minify: true, target: 'es2022', charset: 'utf8', legalComments: 'none', write: false });
fs.rmSync(dir, { recursive: true });
fs.writeFileSync(
  'src/almacen/escenarios/escenario.mjs',
  `// Escenarios del SGX Almacén, compilado de sgxalmacen (rama desarrollo, motor/escenarios, ${git('rev-parse', '--short', rama).trim()}). No se edita a mano: node herramientas/trae-escenarios.mjs ../sgxalmacen\n${r.outputFiles[0].text}`,
);
