import type { DataConnection, Peer } from 'peerjs';
import { insiste } from '../insiste';
import type { PeerMessage } from '../types/graffiti';

/**
 * La línea entre el teléfono y la pantalla. Primero directo, de equipo a equipo
 * (WebRTC). Si en dos segundos y medio no abre, por el puente de nuestro
 * servidor: así conecta también con el teléfono en datos o en una red que
 * separa a sus equipos. Para quien la usa, es la misma conexión.
 */
type Evento = 'open' | 'data' | 'close';
export interface Conexion {
  readonly open: boolean;
  readonly metadata: unknown;
  readonly por: 'directo' | 'puente';
  send(m: PeerMessage): void;
  close(): void;
  on(e: Evento, f: (d?: unknown) => void): void;
}
const VENTAJA = 2500;

/* ---- dónde está lo publicado: en la vista previa de AI Studio un teléfono no puede abrir esa dirección ---- */
export const PUBLICADA = 'https://sgxrffiti.ai.studio/';
export const enPrevia = (() => {
  try {
    return window.top !== window || /(^|\.)(usercontent\.goog|aistudio\.google\.com|idx\.google\.com)$|ais-(dev|pre)/.test(location.hostname);
  } catch {
    return true;
  }
})();
export const paraElTelefono = enPrevia ? PUBLICADA : `${location.origin}${location.pathname}`;
const PUENTE = new URL('puente', paraElTelefono);

/* ---- el sobre: lo único que no cabe en JSON son la foto y la obra ---- */
const a64 = (b: ArrayBuffer): string => {
  const u = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};
export const empaca = (m: PeerMessage): unknown => (m.type === 'foto' || m.type === 'obra' ? { ...m, datos: a64(m.datos) } : m);
export const desempaca = (x: unknown): PeerMessage => {
  const m = x as PeerMessage & { datos?: unknown };
  if ((m?.type === 'foto' || m?.type === 'obra') && typeof m.datos === 'string') return { ...m, datos: Uint8Array.from(atob(m.datos), (c) => c.charCodeAt(0)).buffer } as PeerMessage;
  return m;
};

/** Una conexión hecha a mano: avisa, y se acuerda de si está abierta. */
class Linea implements Conexion {
  open = false;
  private acabo = false;
  private oyen: Record<Evento, ((d?: unknown) => void)[]> = { open: [], data: [], close: [] };
  constructor(readonly metadata: unknown, public por: 'directo' | 'puente', private readonly via: { send(m: PeerMessage): void; close(): void }) {}
  on(e: Evento, f: (d?: unknown) => void): void {
    this.oyen[e].push(f);
  }
  emite(e: Evento, d?: unknown): void {
    if (e === 'open') this.open = true;
    if (e === 'close') {
      if (this.acabo) return;
      this.acabo = true;
      this.open = false;
    }
    this.oyen[e].forEach((f) => f(d));
  }
  send(m: PeerMessage): void {
    if (this.open) this.via.send(m);
  }
  close(): void {
    this.via.close();
  }
}

/* ================ el puente ================ */
type Sobre = { t: string; de?: string; meta?: unknown; m?: unknown };
/** Un tubo hasta el servidor que se vuelve a conectar solo. WebSocket y, si la red no lo deja, HTTP. */
class Tubo {
  private ws: WebSocket | null = null;
  private es: EventSource | null = null;
  private vivo = true;
  private fallas = 0;
  private porHttp = false;
  private cola: string[] = [];
  private va = 0;
  private reloj = 0;
  private tarda = 0;
  listo = false;
  constructor(private readonly q: Record<string, string>, private readonly alLlegar: (s: Sobre) => void, private readonly alCaer: (porque: string) => void, private readonly tope = 6) {
    this.abre();
  }
  private url(camino: string, ws = false): string {
    const u = new URL(PUENTE);
    u.pathname += camino;
    if (ws) u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    for (const [k, v] of Object.entries(this.q)) u.searchParams.set(k, v);
    return u.href;
  }
  private llega(t: string): void {
    let s: Sobre;
    try {
      s = JSON.parse(t);
    } catch {
      return;
    }
    if (s.t === 'ok') {
      clearTimeout(this.tarda);
      this.listo = true;
      this.fallas = 0;
      this.vacia();
    } else if (s.t === 'nosala' || s.t === 'lleno' || s.t === 'mal') return this.otra(s.t);
    this.alLlegar(s);
  }
  private otra(porque: string): void {
    this.listo = false;
    clearTimeout(this.tarda);
    this.suelta();
    if (!this.vivo) return;
    if (++this.fallas > this.tope) {
      this.vivo = false;
      return this.alCaer(porque);
    }
    clearTimeout(this.reloj);
    this.reloj = window.setTimeout(() => this.abre(), Math.min(4000, 350 * this.fallas));
  }
  private suelta(): void {
    const { ws, es } = this;
    this.ws = null;
    this.es = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      ws.close();
    }
    es?.close();
  }
  private abre(): void {
    if (!this.vivo) return;
    // Hay redes que ni contestan, o que abren y no dejan pasar nada.
    this.tarda = window.setTimeout(() => {
      if (!this.porHttp) this.porHttp = true;
      this.otra('red');
    }, this.porHttp ? 8000 : 4000);
    if (this.porHttp) {
      const es = (this.es = new EventSource(this.url('/oye')));
      es.onmessage = (e) => this.es === es && this.llega(e.data);
      es.onerror = () => this.es === es && this.otra('red');
      return;
    }
    try {
      const ws = (this.ws = new WebSocket(this.url('', true)));
      let abrio = false;
      const falla = () => {
        if (this.ws !== ws) return;
        if (!abrio) this.porHttp = true;
        this.otra('red');
      };
      ws.onmessage = (e) => {
        abrio = true;
        if (this.ws === ws) this.llega(String(e.data));
      };
      ws.onclose = ws.onerror = falla;
    } catch {
      this.porHttp = true;
      this.otra('red');
    }
  }
  /** `suelto`: un dato que pierde valor (por dónde apunta la lata). Si hay cola, el nuevo toma su sitio. */
  manda(s: unknown, suelto = false): void {
    if (!this.vivo) return;
    const t = JSON.stringify(s);
    if (suelto && this.cola.length && this.cola[this.cola.length - 1].startsWith('~')) this.cola.pop();
    this.cola.push(suelto ? `~${t}` : t);
    this.vacia();
  }
  private vacia(): void {
    if (!this.listo) return;
    if (this.ws) {
      // Si la red va lenta, lo suelto espera y se queda con lo último.
      while (this.cola.length && (this.ws.bufferedAmount < 32768 || !this.cola[0].startsWith('~'))) this.ws.send(this.cola.shift()!.replace(/^~/, ''));
      if (this.cola.length) setTimeout(() => this.vacia(), 30);
      return;
    }
    if (!this.cola.length || this.va) return;
    // Por HTTP, de viaje en viaje: cada uno lleva todo lo que se juntó.
    let n = 0;
    let peso = 0;
    while (n < this.cola.length && (!n || peso + this.cola[n].length < 600_000)) peso += this.cola[n++].length;
    const lote = this.cola.splice(0, n).map((x) => x.replace(/^~/, ''));
    this.va = 1;
    void fetch(this.url('/di'), { method: 'POST', body: lote.join('\n'), keepalive: lote.join('').length < 50000 })
      .then((r) => r.status === 410 && this.otra('nosala'), () => this.cola.unshift(...lote.filter((x) => !/"type":"pad"/.test(x))))
      .finally(() => {
        this.va = 0;
        setTimeout(() => this.vacia(), 15);
      });
  }
  cierra(): void {
    if (!this.vivo) return;
    this.manda({ t: 'adios' });
    this.vivo = false;
    clearTimeout(this.reloj);
    clearTimeout(this.tarda);
    setTimeout(() => this.suelta(), 400);
  }
}
const nuevoId = (): string => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');

/* ================ directo ================ */
/** Para probar en casa: VITE_PEER_HOST y VITE_PEER_PORT con un servidor `peer` local. */
async function abrePeer(id?: string): Promise<Peer> {
  const { Peer } = await insiste(() => import('peerjs'));
  const host = import.meta.env.VITE_PEER_HOST as string | undefined;
  // Los puentes que trae la librería ya no existen: solo se pregunta la dirección de cada quien.
  const config = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
  const o = host ? { host, port: Number(import.meta.env.VITE_PEER_PORT ?? 9000), path: '/', secure: false, config } : { config };
  return id ? new Peer(id, o) : new Peer(o);
}
const LATIDO = 2500;
const CALLADO = 9000;
const viste = (c: DataConnection): Linea => {
  const l = new Linea(c.metadata, 'directo', { send: (m) => c.send(m), close: () => c.close() });
  // Si el otro lado se apaga de golpe, el navegador tarda medio minuto en decirlo. Con un latido se sabe enseguida.
  let oido = 0;
  let late = 0;
  const acaba = () => {
    clearInterval(late);
    l.emite('close');
  };
  c.on('open', () => {
    oido = Date.now();
    late = window.setInterval(() => {
      if (Date.now() - oido > CALLADO) {
        c.close();
        return acaba();
      }
      if (c.open) void c.send({ type: 'late' });
    }, LATIDO);
    l.emite('open');
  });
  c.on('data', (d) => {
    oido = Date.now();
    if ((d as { type?: string })?.type !== 'late') l.emite('data', d);
  });
  c.on('close', acaba);
  c.on('error', () => undefined);
  return l;
};

/* ================ la pantalla: atiende por los dos lados, con el mismo número ================ */
export function atiende(alLlegar: (c: Conexion) => void, alEstado: (e: 'listo' | 'falla') => void): { id: string; cierra(): void } {
  const id = nuevoId();
  const llave = nuevoId();
  const latas = new Map<string, Linea>();
  let peer: Peer | null = null;
  let vivo = true;
  const por = { directo: false, puente: false };
  const cuenta = () => vivo && alEstado(por.directo || por.puente ? 'listo' : 'falla');

  let tubo: Tubo;
  const abreTubo = () => {
    tubo = new Tubo(
      { sala: id, yo: llave.slice(0, 20), llave, papel: 'pantalla' },
      (s) => {
        if (s.t === 'ok') {
          por.puente = true;
          cuenta();
        } else if (s.t === 'entra' && s.de) {
          const de = s.de;
          latas.get(de)?.emite('close');
          const l = new Linea(s.meta, 'puente', { send: (m) => tubo.manda({ t: 'm', a: de, m: empaca(m) }), close: () => (tubo.manda({ t: 'cierra', a: de }), latas.delete(de), l.emite('close')) });
          latas.set(de, l);
          alLlegar(l);
          l.emite('open');
        } else if (s.t === 'm' && s.de) latas.get(s.de)?.emite('data', desempaca(s.m));
        else if (s.t === 'sale' && s.de) {
          latas.get(s.de)?.emite('close');
          latas.delete(s.de);
        }
      },
      () => {
        por.puente = false;
        latas.forEach((l) => l.emite('close'));
        latas.clear();
        cuenta();
        if (vivo) setTimeout(() => vivo && abreTubo(), 15000);
      },
    );
  };
  abreTubo();

  const abreDirecto = async () => {
    try {
      const p = await abrePeer(id);
      if (!vivo) return p.destroy();
      peer = p;
      p.on('open', () => {
        por.directo = true;
        cuenta();
      });
      p.on('connection', (c) => alLlegar(viste(c)));
      p.on('disconnected', () => setTimeout(() => vivo && !p.destroyed && p.disconnected && p.reconnect(), 2000));
      p.on('error', (e) => {
        if (/peer-unavailable|webrtc/.test(e.type)) return;
        por.directo = false;
        if (p.destroyed && vivo) setTimeout(() => void abreDirecto(), 15000);
      });
    } catch {
      por.directo = false;
    }
  };
  void abreDirecto();
  return {
    id,
    cierra() {
      vivo = false;
      tubo.cierra();
      peer?.destroy();
    },
  };
}

/* ================ el teléfono: llama, y se queda con la primera que abra ================ */
export function llama(host: string, metadata: Record<string, unknown>): Conexion {
  const yo = nuevoId().slice(0, 24);
  let gana: Linea | null = null;
  let peer: Peer | null = null;
  let tubo: Tubo | null = null;
  let vivo = true;
  /** Por dónde apunta, mientras no cambie el gatillo: si la red va lenta, basta con lo último. */
  let tiraba = false;
  const suelto = (m: PeerMessage) => {
    if (m.type !== 'pad') return false;
    const igual = m.isSpraying === tiraba;
    tiraba = m.isSpraying;
    return igual;
  };
  /** Por dónde ya se sabe que no. Cuando no queda ninguno, se cierra. */
  const no = { directo: false, puente: false };
  const l = new Linea(metadata, 'directo', { send: (m) => gana?.send(m), close: () => cierra() });
  const cierra = () => {
    if (!vivo) return;
    vivo = false;
    clearTimeout(luego);
    tubo?.cierra();
    // Lo último que se dijo tiene que salir antes de cortar.
    setTimeout(() => peer?.destroy(), 300);
    l.emite('close');
  };
  const coge = (c: Linea) => {
    if (!vivo || gana) return;
    gana = c;
    l.por = c.por;
    clearTimeout(luego);
    if (c.por === 'directo') tubo?.cierra();
    else setTimeout(() => peer?.destroy(), 0);
    l.emite('open');
  };
  const cayo = (por: 'directo' | 'puente', c: Linea | null) => {
    if (!vivo) return;
    if (gana) return void (gana === c && cierra());
    no[por] = true;
    if (no.directo && no.puente) cierra();
    else if (no.directo) porElPuente();
  };
  const conecta = (c: Linea) => {
    c.on('open', () => coge(c));
    c.on('data', (d) => gana === c && l.emite('data', d));
    c.on('close', () => cayo(c.por, c));
  };
  const porElPuente = () => {
    if (!vivo || gana || tubo) return;
    const c: Linea = new Linea(metadata, 'puente', { send: (m) => tubo?.manda({ t: 'm', m: empaca(m) }, suelto(m)), close: () => tubo?.cierra() });
    conecta(c);
    let abrio = false;
    tubo = new Tubo(
      { sala: host, yo, papel: 'lata', meta: JSON.stringify(metadata) },
      (s) => {
        if (s.t === 'ok' && !abrio) {
          abrio = true;
          c.emite('open');
        } else if (s.t === 'm') c.emite('data', desempaca(s.m));
        else if (s.t === 'fin') c.emite('close');
      },
      () => cayo('puente', c),
      4,
    );
  };
  const luego = window.setTimeout(porElPuente, VENTAJA);
  void abrePeer().then(
    (p) => {
      if (!vivo || gana) return p.destroy();
      peer = p;
      p.on('open', () => vivo && !gana && conecta(viste(p.connect(host, { reliable: true, metadata }))));
      // Directo no se pudo: no hay por qué esperar.
      p.on('error', () => cayo('directo', null));
    },
    () => cayo('directo', null),
  );
  return l;
}
