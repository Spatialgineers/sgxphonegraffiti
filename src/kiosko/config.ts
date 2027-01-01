import { alAzar } from '../almacen/azar';
import { PRIMERAS } from '../almacen/indice';
import { alEscoger } from '../estudio/ajustes';
import { STAGE_LIST, WALL_LIST, type SpraySettings, type StagePreset, type WallPreset } from '../types/graffiti';

export const QUE = ['careta', 'cemi', 'almacen', 'muro'] as const;
export type Que = (typeof QUE)[number];
export type Idioma = 'es' | 'en' | 'persona';

/** Cómo son los turnos de este equipo. Lo escoge el equipo del evento en la pantalla de ajustes. */
export interface Config {
  /** Sale en la espera y en la foto. */
  evento: string;
  llamada: string;
  /** Segundos de cada turno. 0: sin reloj, hasta que la persona termine. */
  turno: number;
  /** Segundos sin tocar antes de preguntar si sigue ahí. */
  quieto: number;
  /** Segundos que se queda la foto al final. */
  final: number;
  dedo: boolean;
  telefono: boolean;
  manos: boolean;
  que: Que[];
  /** Siempre la misma pieza, por su id. Vacío: la que toque. */
  fija: string;
  otra: boolean;
  plantillas: boolean;
  lugares: StagePreset[];
  foto: boolean;
  pase: boolean;
  sonido: boolean;
  idioma: Idioma;
  /** Cuatro números para salir. Vacío: sin clave. */
  clave: string;
}

const LUGARES = STAGE_LIST.map((l) => l.id);
export const BASE: Config = {
  evento: '', llamada: '', turno: 120, quieto: 30, final: 30, dedo: true, telefono: true, manos: false, que: ['careta', 'cemi'], fija: '',
  otra: true, plantillas: false, lugares: LUGARES, foto: true, pase: true, sonido: true, idioma: 'es', clave: '',
};

/** Para empezar de algo: cada uno cambia solo lo suyo. */
export const SESIONES = [
  { id: 'fila', es: 'Fila larga', en: 'Long line', nota: '1 min', pone: { turno: 60, quieto: 15, final: 20, otra: false, plantillas: false } },
  { id: 'evento', es: 'Evento', en: 'Event', nota: '2 min', pone: { turno: 120, quieto: 30, final: 30, otra: true, plantillas: false } },
  { id: 'taller', es: 'Taller', en: 'Workshop', nota: '10 min', pone: { turno: 600, quieto: 90, final: 45, otra: true, plantillas: true } },
  { id: 'libre', es: 'Sin reloj', en: 'No clock', nota: '∞', pone: { turno: 0, quieto: 60, final: 30, otra: true, plantillas: true } },
] as const satisfies readonly { id: string; es: string; en: string; nota: string; pone: Partial<Config> }[];

export const LIMITES = { turno: [30, 1200], quieto: [10, 180], final: [10, 90] } as const;

/** Lo guardado y lo que llega en un enlace pasa por aquí: solo lo conocido, dentro de su rango y que se pueda jugar. */
export function limpiaConfig(x: unknown): Config {
  const c: Config = { ...BASE };
  if (!x || typeof x !== 'object') return c;
  const d = x as Record<string, unknown>;
  for (const k of ['dedo', 'telefono', 'manos', 'otra', 'plantillas', 'foto', 'pase', 'sonido'] as const) if (typeof d[k] === 'boolean') c[k] = d[k];
  for (const k of ['turno', 'quieto', 'final'] as const) {
    const v = d[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    c[k] = k === 'turno' && v === 0 ? 0 : Math.round(Math.min(LIMITES[k][1], Math.max(LIMITES[k][0], v)));
  }
  // eslint-disable-next-line no-control-regex
  const texto = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '');
  c.evento = texto(d.evento, 40);
  c.llamada = texto(d.llamada, 32);
  if (Array.isArray(d.que)) c.que = QUE.filter((q) => (d.que as unknown[]).includes(q));
  if (Array.isArray(d.lugares)) c.lugares = LUGARES.filter((l) => (d.lugares as unknown[]).includes(l));
  if (typeof d.fija === 'string' && /^[a-z0-9-]{0,40}$/.test(d.fija)) c.fija = d.fija;
  if (d.idioma === 'es' || d.idioma === 'en' || d.idioma === 'persona') c.idioma = d.idioma;
  if (typeof d.clave === 'string' && /^(\d{4})?$/.test(d.clave)) c.clave = d.clave;
  // Sin nada que escoger no hay turno: se vuelve a lo de siempre.
  if (!c.que.length) c.que = BASE.que;
  if (!c.lugares.length) c.lugares = BASE.lugares;
  if (!c.dedo && !c.telefono && !c.manos) c.dedo = true;
  return c;
}

/** Los ajustes en el enlace, para montar varios equipos iguales. La clave de salida no viaja. */
export function alEnlace(c: Config): string {
  const d = Object.fromEntries(Object.entries(c).filter(([k, v]) => k !== 'clave' && JSON.stringify(v) !== JSON.stringify(BASE[k as keyof Config])));
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function delEnlace(t: string): Config | null {
  if (!t) return null;
  try {
    return limpiaConfig(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0)))));
  } catch {
    return null;
  }
}

const unoDe = <T>(l: readonly T[], no?: T): T => {
  const L = l.length > 1 ? l.filter((x) => x !== no) : l;
  return L[Math.floor(Math.random() * L.length)];
};
const MUROS = WALL_LIST.filter((w) => w.sourceTag === 'PUERTO RICO').map((w) => w.id);

/** Lo que toca ahora: una pieza y un lugar, distintos a los de antes. */
export function loQueToca(c: Config, s: SpraySettings, soloMuro = false): Partial<SpraySettings> {
  const stagePreset = unoDe(c.lugares, s.stagePreset);
  if (soloMuro) return { stagePreset, canvasMode: 'wall', wallPreset: unoDe(MUROS, s.wallPreset) as WallPreset };
  if (c.fija) return { stagePreset, ...alEscoger(`a:${c.fija}`) };
  const que = unoDe(c.que);
  if (que === 'muro') return { stagePreset, canvasMode: 'wall', wallPreset: unoDe(MUROS, s.wallPreset) as WallPreset };
  return { stagePreset, ...alEscoger(`a:${que === 'almacen' ? unoDe(PRIMERAS, s.assetId.slice(2)) : alAzar(que)}`) };
}

/* ---- el reloj del turno, sin pantalla ni motor: se le pregunta qué toca en este instante ---- */
export interface Reloj {
  /** Cuándo entró la persona. */
  entro: number;
  /** El primer trazo. El tiempo corre desde ahí, o desde que pasa la gracia. */
  pinto: number | null;
  /** El último toque. */
  toco: number;
}
/** Lo que se le da a la persona para mirar antes de que corra el tiempo. */
export const GRACIA = 15;
/** La cuenta de «¿sigues ahí?». */
export const AVISO = 10;

export function mira(r: Reloj, c: Pick<Config, 'turno' | 'quieto'>, ahora: number): { queda: number | null; corre: boolean; aviso: number | null; acaba: boolean } {
  const desde = Math.min(r.pinto ?? Infinity, r.entro + GRACIA * 1000);
  const corre = ahora >= desde;
  const queda = c.turno ? Math.max(0, Math.ceil(c.turno - (corre ? (ahora - desde) / 1000 : 0))) : null;
  const sin = (ahora - r.toco) / 1000 - c.quieto;
  return { queda, corre, aviso: sin >= 0 ? Math.max(0, Math.ceil(AVISO - sin)) : null, acaba: queda === 0 || sin >= AVISO };
}
export const enReloj = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
