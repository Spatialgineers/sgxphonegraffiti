import type { Server } from 'node:http';
import type { Express, Response } from 'express';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';

/**
 * El puente entre el teléfono y la pantalla, para cuando no se ven directo: uno
 * en datos y la otra en Wi-Fi, o una red que separa a sus equipos. Solo pasa
 * mensajes: no los lee, no los guarda, y una sala dura lo que dure la pantalla.
 * Entra por WebSocket o, donde no lo dejan pasar, por HTTP (oye / di).
 */
type Papel = 'pantalla' | 'lata';
interface Parte {
  yo: string;
  papel: Papel;
  meta: unknown;
  /** Por dónde se le habla ahora. null mientras vuelve a conectarse. */
  di: ((t: string) => void) | null;
  cuelga: () => void;
  espera: string[];
  adios: NodeJS.Timeout | null;
}
interface Sala {
  llave: string;
  pantalla: Parte;
  latas: Map<string, Parte>;
}
const MAX = { salas: 400, latas: 12, mensaje: 4_000_000, cola: 60 };
/** Cloud Run corta cada conexión cada tanto: se guarda el sitio mientras vuelve. */
const GRACIA = 9000;
const ID = /^[\w-]{6,64}$/;

export function creaPuente(gracia = GRACIA) {
  const salas = new Map<string, Sala>();
  const manda = (p: Parte, m: unknown) => {
    const t = typeof m === 'string' ? m : JSON.stringify(m);
    if (p.di) p.di(t);
    else if (p.espera.length < MAX.cola) p.espera.push(t);
  };
  const conecta = (p: Parte, di: (t: string) => void, cuelga: () => void) => {
    const antes = p.cuelga;
    p.di = di;
    p.cuelga = cuelga;
    antes();
    if (p.adios) clearTimeout(p.adios);
    p.adios = null;
    di('{"t":"ok"}');
    p.espera.splice(0).forEach(di);
  };
  const fuera = (id: string, sala: Sala, p: Parte) => {
    if (p.adios) clearTimeout(p.adios);
    p.di = null;
    if (p.papel === 'pantalla') {
      if (salas.get(id) !== sala) return;
      salas.delete(id);
      for (const l of sala.latas.values()) {
        manda(l, { t: 'fin' });
        l.cuelga();
      }
    } else if (sala.latas.get(p.yo) === p) {
      sala.latas.delete(p.yo);
      manda(sala.pantalla, { t: 'sale', de: p.yo });
    }
  };

  /** Devuelve cómo avisar que se cayó, o por qué no entra. */
  function entra(q: Record<string, unknown>, di: (t: string) => void, cuelga: () => void): { cae(): void } | { no: string } {
    const s = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : '');
    const [id, yo, llave, papel] = [s('sala'), s('yo'), s('llave'), s('papel') as Papel];
    if (!ID.test(id) || !ID.test(yo)) return { no: 'mal' };
    const nueva = (meta: unknown): Parte => ({ yo, papel, meta, di: null, cuelga: () => undefined, espera: [], adios: null });
    let sala = salas.get(id);
    let p: Parte;
    if (papel === 'pantalla') {
      if (!ID.test(llave) || (sala && sala.llave !== llave)) return { no: 'mal' };
      if (!sala) {
        if (salas.size >= MAX.salas) return { no: 'lleno' };
        sala = { llave, pantalla: nueva(null), latas: new Map() };
        salas.set(id, sala);
      }
      p = sala.pantalla;
    } else {
      if (!sala) return { no: 'nosala' };
      const ya = sala.latas.get(yo);
      if (!ya && sala.latas.size >= MAX.latas) return { no: 'lleno' };
      let meta: unknown = null;
      try {
        meta = JSON.parse(s('meta').slice(0, 400) || 'null');
      } catch {
        /* sin tarjeta */
      }
      p = ya ?? nueva(meta);
      if (!ya) {
        sala.latas.set(yo, p);
        manda(sala.pantalla, { t: 'entra', de: yo, meta });
      }
    }
    conecta(p, di, cuelga);
    const suya = sala;
    return {
      cae() {
        if (p.di !== di) return; // ya volvió por otro lado
        p.di = null;
        p.cuelga = () => undefined;
        p.adios = setTimeout(() => fuera(id, suya, p), gracia);
      },
    };
  }

  /** Lo que dice una parte, con el sobre que pone cada cliente. */
  function oye(q: Record<string, unknown>, texto: string): boolean {
    const sala = salas.get(String(q.sala ?? ''));
    const yo = String(q.yo ?? '');
    if (!sala || texto.length > MAX.mensaje) return false;
    const pantalla = q.papel === 'pantalla';
    if (pantalla && sala.llave !== q.llave) return false;
    const lata = pantalla ? null : sala.latas.get(yo);
    if (!pantalla && !lata) return false;
    for (const linea of texto.split('\n')) {
      if (!linea) continue;
      let m: { t?: string; a?: string; m?: unknown };
      try {
        m = JSON.parse(linea);
      } catch {
        continue;
      }
      if (lata) {
        if (m.t === 'm') manda(sala.pantalla, { t: 'm', de: yo, m: m.m });
        else if (m.t === 'adios') fuera(String(q.sala), sala, lata);
      } else if (m.t === 'adios') fuera(String(q.sala), sala, sala.pantalla);
      else {
        const l = sala.latas.get(String(m.a ?? ''));
        if (!l) continue;
        if (m.t === 'm') manda(l, { t: 'm', m: m.m });
        else if (m.t === 'cierra') {
          manda(l, { t: 'fin' });
          l.cuelga();
          fuera(String(q.sala), sala, l);
        }
      }
    }
    return true;
  }
  return { entra, oye, salas };
}

export function ponPuente(app: Express, server: Server): void {
  const puente = creaPuente();

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX.mensaje });
  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url ?? '/', 'http://x');
    if (u.pathname !== '/puente') return void socket.destroy();
    wss.handleUpgrade(req, socket, head, (w: WebSocket & { vivo?: boolean }) => {
      const q = Object.fromEntries(u.searchParams);
      const e = puente.entra(q, (t) => w.readyState === w.OPEN && w.send(t), () => w.close());
      if ('no' in e) {
        w.send(JSON.stringify({ t: e.no }));
        return w.close();
      }
      w.vivo = true;
      w.on('pong', () => (w.vivo = true));
      w.on('message', (d) => puente.oye(q, d.toString()));
      w.on('close', () => e.cae());
      w.on('error', () => w.close());
    });
  });
  setInterval(() => {
    for (const w of wss.clients as Set<WebSocket & { vivo?: boolean }>) {
      if (!w.vivo) w.terminate();
      w.vivo = false;
      w.ping();
    }
  }, 20000).unref();

  // El mismo puente, por HTTP. La pantalla en la vista previa le habla a la app publicada: por eso acepta otros orígenes.
  const abierto = (r: Response) => r.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  app.get('/puente/oye', (q, r) => {
    abierto(r).set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no', 'Content-Encoding': 'identity' });
    r.flushHeaders();
    // Hay intermediarios que guardan los primeros bytes: se les llena el cubo.
    r.write(`:${' '.repeat(2048)}\n\n`);
    const e = puente.entra(q.query as Record<string, unknown>, (t) => void r.write(`data: ${t}\n\n`), () => r.end());
    if ('no' in e) return void r.end(`data: ${JSON.stringify({ t: e.no })}\n\n`);
    const late = setInterval(() => r.write(': sigue\n\n'), 12000);
    q.on('close', () => {
      clearInterval(late);
      e.cae();
    });
  });
  app.post('/puente/di', express.text({ type: '*/*', limit: MAX.mensaje }), (q, r) => {
    const ok = puente.oye(q.query as Record<string, unknown>, typeof q.body === 'string' ? q.body : '');
    abierto(r).status(ok ? 204 : 410).end();
  });
}
