// La lista de los archivos de la app. AI Studio solo baja lo que cambia y a veces le falta alguno: con esta lista
// el build nombra todos los que no llegaron. Después de añadir o quitar un archivo: npm run archivos
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LISTA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'archivos.txt');

export function archivos(raiz) {
  const sale = ['firebase-applet-config.json', 'index.html', 'server.js', 'server.ts'];
  const anda = (dir) => {
    for (const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })) {
      if (/\.test\.ts$|^\.DS_Store$/.test(e.name)) continue;
      if (e.isDirectory()) anda(`${dir}/${e.name}`);
      else sale.push(`${dir}/${e.name}`);
    }
  };
  anda('src');
  anda('public');
  anda('servidor');
  return sale.sort();
}
export const lista = () => (fs.existsSync(LISTA) ? fs.readFileSync(LISTA, 'utf8').trim().split('\n') : []);
export const faltan = (raiz) => lista().filter((f) => !fs.existsSync(path.join(raiz, f)));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) fs.writeFileSync(LISTA, archivos(process.cwd()).join('\n') + '\n');
