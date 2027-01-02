import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import compression from 'compression';
import express from 'express';
import { ponPuente } from './servidor/puente';

/**
 * El servidor de SGX-Rffiti. En producción corre compilado (server.js) y solo
 * entrega dist/. Con --previa, que es lo que corre `npm run dev`, empaqueta la
 * app al arrancar y otra vez cuando algo cambia: la vista previa de AI Studio
 * baja pocos archivos en vez de cientos sueltos. No usa llaves ni guarda nada. También lleva
 * el puente entre el teléfono y la pantalla (servidor/puente.ts).
 */
const RAIZ = process.cwd();
const DIST = path.join(RAIZ, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const previa = process.argv.includes('--previa');
let falla = '';

/** Lo que hay publicado, por su contenido. La app lo mira para saber si salió otra versión. */
const version = (): string | null => {
  try {
    return createHash('sha256').update(fs.readFileSync(path.join(DIST, 'index.html'))).digest('hex').slice(0, 12);
  } catch {
    return null;
  }
};
const limpio = (t: string) => t.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const espera = () =>
  `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="6"><title>SGX-Rffiti</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:20px;background:#05080f;color:#fff;font:16px/1.5 system-ui"><b style="color:#fdcc0d;font-size:22px">${falla ? 'A la app le falta algo' : 'Preparando la lata'}</b><span>Esta página se recarga sola.</span>${falla ? `<pre style="white-space:pre-wrap;max-width:90vw;font-size:13px;color:#dbe3ef">${limpio(falla)}</pre>` : ''}`;

const app = express();
app.disable('x-powered-by');
app.use(compression({ filter: (q, r) => !q.path.startsWith('/puente') && compression.filter(q, r) }));
app.use((_q, r, sigue) => {
  r.setHeader('X-Content-Type-Options', 'nosniff');
  r.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  sigue();
});

app.get('/health', (_q, r) => {
  const v = version();
  r.setHeader('Cache-Control', 'no-store');
  r.status(v ? 200 : 503).json({ ok: !!v, app: 'sgx-rffiti', version: v });
});

app.use(
  express.static(DIST, {
    index: false,
    // Lo de assets/ lleva su huella en el nombre. Lo demás se pregunta cada vez, y si no cambió contesta 304.
    setHeaders: (r, archivo) => r.setHeader('Cache-Control', path.relative(DIST, archivo).startsWith(`assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  }),
);

const servidor = createServer(app);
ponPuente(app, servidor);

app.get('*', (q, r) => {
  // Un archivo que no está contesta 404, nunca la página: así se nota lo que falta.
  if (path.extname(q.path) && q.path !== '/index.html') return void r.status(404).type('text').send('No existe');
  // Las rutas de la app son relativas: todo vive en la raíz.
  if (q.path !== '/') return r.redirect(302, `/${q.url.includes('?') ? q.url.slice(q.url.indexOf('?')) : ''}`);
  r.setHeader('Cache-Control', 'no-cache');
  if (falla || !version()) return void r.status(503).type('html').send(espera());
  r.sendFile(path.join(DIST, 'index.html'), { cacheControl: false });
});

servidor.listen(PORT, '0.0.0.0', () => console.log(`SGX-Rffiti en http://localhost:${PORT}`));

/* ---- la vista previa: empaqueta, y mira por fecha y peso si algo cambió ---- */
function firma(): string {
  const sale: string[] = [];
  const mira = (p: string) => {
    const s = fs.statSync(p, { throwIfNoEntry: false });
    if (!s) return;
    if (s.isDirectory()) for (const f of fs.readdirSync(p)) mira(path.join(p, f));
    else sale.push(`${p}:${s.mtimeMs}:${s.size}`);
  };
  for (const f of ['src', 'public', 'herramientas', 'index.html', 'vite.config.ts', 'package.json']) mira(path.join(RAIZ, f));
  return sale.join('\n');
}

async function vigila(): Promise<void> {
  let ultima = '';
  for (;;) {
    const f = firma();
    if (f !== ultima) {
      ultima = f;
      try {
        const { build } = await import('vite');
        await build({ root: RAIZ, mode: 'development', logLevel: 'warn' });
        falla = '';
      } catch (e) {
        falla = e instanceof Error ? e.message : String(e);
        console.error(falla);
      }
    }
    await new Promise((si) => setTimeout(si, 1500));
  }
}
if (previa) {
  fs.rmSync(DIST, { recursive: true, force: true });
  void vigila();
}
