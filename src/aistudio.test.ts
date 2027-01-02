import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { archivos, lista } from '../herramientas/archivos.mjs';

/** Lo que AI Studio necesita del repo para correr y publicar la app. */
describe('listo para AI Studio', () => {
  const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  it('archivos.txt nombra todos los archivos (si falla: npm run archivos)', () => {
    expect(lista()).toEqual(archivos('.'));
  });
  it('arranca con server.js, y a producción solo va lo que el servidor carga', () => {
    expect(p.scripts.start).toBe('node server.js');
    const pide = [...fs.readFileSync('server.js', 'utf8').matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]).filter((m) => !m.startsWith('node:'));
    expect([...new Set(pide)].sort()).toEqual(Object.keys(p.dependencies).sort());
  });
  it('ninguna llave secreta viaja al navegador', () => {
    for (const f of archivos('.').filter((x) => /\.(ts|tsx|mjs)$/.test(x))) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/sk-ant-|VITE_\w*(KEY|TOKEN|SECRET)/);
  });
});
