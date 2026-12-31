// Trae el generador de caretas y el tallador de cemíes de Brawlrikua, ya compilados. Uso: node herramientas/trae-generador.mjs ../sgxalmacen
// Los moldes no se traen: la app los pide en vivo a almacen.spatialgineers.com/moldes/.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const repo = process.argv[2] ?? '../sgxalmacen';
const rama = 'origin/desarrollo';
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'generador-'));
for (const f of git('ls-tree', '-r', '--name-only', rama, 'motor/caretas/', 'motor/cemies/', 'motor/forja/').split('\n').filter((f) => /\.mjs$/.test(f))) {
  fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
  fs.writeFileSync(path.join(dir, f), git('show', `${rama}:${f}`));
}

// El mismo camino con que el Almacén hornea sus piezas (hornea.cjs), sin cámara ni espectáculo.
const ENTRADA = `
import * as THREE from 'three';
import { creaCaretas } from './motor/caretas/caretas.mjs';
import { estudio } from './motor/caretas/estudio.mjs';
import { animal } from './motor/caretas/caras.mjs';
import { empaca as empacaCareta } from './motor/caretas/llevar.mjs';
import { caraDe, sorpresa } from './motor/cemies/talla.mjs';
import { figura, pintaCara, ruido, taller } from './motor/cemies/tallador.mjs';
import { empaca as empacaCemi, hornea } from './motor/cemies/glb.mjs';
const METROS = { cuclillas: .75, sentado: .75, tres: .34 };
// Los dos antifaces de Highcoon no salen: él va solo con su introducción y sus enlaces.
export const recetaCemi = n => { const R = sorpresa(n); return R.cara === 'antifaz' || R.cara === 'mapache' ? sorpresa(n, { cara: 'lisa' }) : R; };
export function creaGenerador({ ren, D, lector, obrero }) {
  const esc = new THREE.Scene(), ob = taller(obrero); let ca = null, base = null;
  return {
    async careta({ de, trad, cara, semilla, colores }) {
      ca ??= creaCaretas({ esc, cam: new THREE.PerspectiveCamera(), ren, D, estudio: () => estudio(ren, esc, .9, 2.45) });
      await ca.todo({ quien: animal(de), trad, cara, semilla, colores }, lector); const h = await ca.aGlb({ liviana: true, lado: 1024 }); return h && empacaCareta(h, { nombre: 'careta', extra: h.extra });
    },
    async cemi(n) {
      base ??= { uRu: { value: ruido() }, uT: { value: 0 } }; const R = recetaCemi(n), C = caraDe(R.cara), o = await ob.pide(R, C, .0055); if (!o) return null;
      const cara = pintaCara(C), f = figura(o, cara, base, null, 1); try { return empacaCemi(await hornea(ren, f, { metros: METROS[R.forma], niveles: [16000], lado: 1024, obrero: ob.enObrero ? ob.ligera : null }), { nombre: 'cemi' }); } finally { f.suelta(); cara?.t.dispose(); }
    },
  };
}`;
const compila = async (contents) =>
  (await build({ stdin: { contents, resolveDir: dir, loader: 'js' }, bundle: true, format: 'esm', external: ['three'], minify: true, target: 'es2022', charset: 'utf8', legalComments: 'none', write: false })).outputFiles[0].text;
const nota = `de sgxalmacen (rama desarrollo, motor/caretas y motor/cemies, ${git('rev-parse', '--short', rama).trim()}). No se edita aquí: node herramientas/trae-generador.mjs ../sgxalmacen\n`;
fs.mkdirSync('src/almacen/generador', { recursive: true });
fs.writeFileSync('src/almacen/generador/generador.mjs', `// Generador de caretas y cemíes, compilado ${nota}${await compila(ENTRADA)}`);
fs.writeFileSync('src/almacen/generador/obrero.mjs', `// El obrero que talla los cemíes en otro hilo, compilado ${nota}${await compila("import './motor/cemies/obrero.mjs';")}`);
fs.rmSync(dir, { recursive: true });
