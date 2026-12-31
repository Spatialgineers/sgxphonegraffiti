// Guarda en public/almacen/copia.json las fichas de hoy, para que la lista salga aunque el Almacén no conteste.
import { writeFileSync } from 'node:fs';
const S = ['caretas', 'navidad', 'calle', 'utileria', 'camino', 'casas', 'cemies', 'poderes', 'flora', 'fauna', 'elenco', 'historias', 'obras', 'claudecopter', 'taller'];
const partes = await Promise.all(S.map(async (s) => {
  const r = await fetch(`https://almacen.spatialgineers.com/piezas/${s}.json`);
  if (!r.ok) throw new Error(`${s}: ${r.status}`);
  return [s, (await r.json()).map(({ id, nombre, grupo, epoca, nota, buscar, triangulos }) => ({ id, nombre, grupo, epoca, nota: nota?.slice(0, 220), buscar, triangulos: [].concat(triangulos ?? 0).slice(0, 1) }))];
}));
writeFileSync(new URL('../public/almacen/copia.json', import.meta.url), JSON.stringify(Object.fromEntries(partes)));
console.log(partes.map(([s, l]) => `${s} ${l.length}`).join(' · '));
