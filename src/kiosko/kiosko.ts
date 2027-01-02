import type { Conexion } from '../estudio/linea';
import { create } from 'zustand';
import { esDelAlmacen, DEFAULT_SPRAY_SETTINGS, type SpraySettings } from '../types/graffiti';
import { cambia, elMotor, nombreDeObra, pon, ponManos, suena, useEstudio } from '../estudio/estudio';
import { enmarca } from '../estudio/foto';
import { empaca as empacaObra, mandaObra } from './obra';
import { paraElTelefono } from '../estudio/linea';
import { abreEnlace, cuenta, despide, ponAnfitrion, sueltaTelefono } from '../estudio/telefono';
import { ponLang } from '../i18n';
import { AVISO, BASE, delEnlace, limpiaConfig, loQueToca, mira, type Config, type Reloj } from './config';

export type Fase = 'ajustes' | 'espera' | 'turno' | 'final';
export type Con = 'dedo' | 'telefono' | 'manos';
interface Cuenta {
  dia: string;
  turnos: number;
  fotos: number;
}
export interface Kiosko {
  cfg: Config;
  fase: Fase;
  con: Con;
  queda: number | null;
  corre: boolean;
  aviso: number | null;
  /** La foto del final: para la pantalla, y la cola con que se recoge. */
  foto: { url: string; cola: string } | null;
  /** Cambia en cada turno: el QR de antes ya no abre. */
  cola: string;
  hoy: Cuenta;
  prepara: { van: number; son: number; fallan: number } | null;
}

const LLAVE = 'sgx.rffiti.kiosko';
const hoyEs = () => new Date().toLocaleDateString('sv');
const nuevaCola = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => (x % 36).toString(36)).join('');
const deHoy = (c?: Partial<Cuenta>): Cuenta => (c?.dia === hoyEs() ? { dia: c.dia, turnos: Number(c.turnos) || 0, fotos: Number(c.fotos) || 0 } : { dia: hoyEs(), turnos: 0, fotos: 0 });

function guardado(): { cfg: Config; corria: boolean; hoy: Cuenta } {
  let g: { cfg?: unknown; corre?: boolean; hoy?: Partial<Cuenta> } = {};
  try {
    g = JSON.parse(localStorage.getItem(LLAVE) ?? '{}') ?? {};
  } catch {
    /* ventana privada, o algo que no es nuestro */
  }
  const mia = limpiaConfig(g.cfg);
  // Un enlace con ajustes manda sobre lo guardado, menos en la clave, que no viaja.
  const llega = delEnlace(new URLSearchParams(location.search).get('kiosko') ?? '');
  return { cfg: llega ? { ...llega, clave: mia.clave } : mia, corria: g.corre === true, hoy: deHoy(g.hoy) };
}
const alAbrir = guardado();
/** Si se recargó a mitad del evento, vuelve solo a la espera. */
export const corria = alAbrir.corria;

export const useKiosko = create<Kiosko>(() => ({
  cfg: alAbrir.cfg, fase: 'ajustes', con: 'dedo', queda: null, corre: false, aviso: null, foto: null, cola: nuevaCola(), hoy: alAbrir.hoy, prepara: null,
}));
const k = useKiosko.getState;
const pone = useKiosko.setState;
const e = useEstudio.getState;

function guarda(): void {
  const { cfg, fase, hoy } = k();
  try {
    localStorage.setItem(LLAVE, JSON.stringify({ cfg, corre: fase !== 'ajustes', hoy }));
  } catch {
    /* ventana privada: los ajustes duran lo que dure la página */
  }
}
export function ajusta(p: Partial<Config>): void {
  pone({ cfg: limpiaConfig({ ...k().cfg, ...p }) });
  guarda();
}
export const ceroHoy = () => (pone({ hoy: deHoy() }), guarda());

/* ================ la espera: la pieza que se ve pintándose es la que toca pintar ================ */
const MUESTRA = 24000;
let muestra = { desde: 0, lista: 0, fallas: 0 };
const yaEsta = (): boolean => {
  const { s, pieza, sitio } = e();
  return s.canvasMode === 'wall' ? sitio !== '' : pieza === 'lista';
};
function ensena(): void {
  muestra = { ...muestra, desde: Date.now(), lista: 0 };
  const { s } = e();
  // Si las piezas no llegan dos veces seguidas (se cayó el internet), el muro sale sin bajar nada.
  pon({ ...loQueToca(k().cfg, s, muestra.fallas > 1), lightingMood: 'summit', assetAutoRotate: true, stencil: 'none', symmetry: 'off' });
  elMotor()?.enBlanco();
  elMotor()?.resetCamera();
}
function cuidaLaEspera(ahora: number): void {
  const { pieza, s, tele } = e();
  if (!muestra.lista) {
    if (s.canvasMode === 'asset3d' && (pieza === 'error' || ahora - muestra.desde > 40000)) {
      muestra.fallas++;
      return ensena();
    }
    if (!yaEsta() || ahora - muestra.desde < 900) return;
    muestra = { ...muestra, lista: ahora, fallas: s.canvasMode === 'asset3d' ? 0 : muestra.fallas };
    elMotor()?.loadDemoMural();
  } else if (ahora - muestra.lista > MUESTRA && !tele.isReplaying) {
    // Cada tanto se vuelve a probar con las piezas.
    if (muestra.fallas > 1 && Math.random() < 0.34) muestra.fallas = 1;
    ensena();
  }
}

/* ================ los turnos ================ */
let reloj: Reloj = { entro: 0, pinto: null, toco: 0 };
/** El teléfono de este turno. Ningún otro entra hasta el próximo. */
let dueno = '';
export const toca = (): void => {
  reloj.toco = Date.now();
};

export function aEspera(): void {
  const { foto, cfg } = k();
  if (foto) URL.revokeObjectURL(foto.url);
  if (e().enlace.conectado) sueltaTelefono({ type: 'adios' });
  if (e().manos) ponManos(false);
  dueno = '';
  cambia({ suena: false, mueve: false });
  ponLang(cfg.idioma === 'en' ? 'en' : 'es');
  pone({ fase: 'espera', foto: null, queda: null, corre: false, aviso: null, cola: nuevaCola() });
  ensena();
}

export function empieza(con: Con): void {
  if (k().fase !== 'espera') return;
  const { cfg } = k();
  const ahora = Date.now();
  reloj = { entro: ahora, pinto: null, toco: ahora };
  const { color, secondaryColor, capType, size, pressure, scatter, dripIntensity, wallDistance } = DEFAULT_SPRAY_SETTINGS;
  pon({ color, secondaryColor, capType, size, pressure, scatter, dripIntensity, wallDistance, stencil: 'none', symmetry: 'off', assetAutoRotate: false, assetRotationY: 0 });
  elMotor()?.enBlanco();
  elMotor()?.resetCamera();
  cambia({ suena: cfg.sonido });
  if (con === 'manos') ponManos(true, false);
  pone({ fase: 'turno', con, queda: cfg.turno || null, corre: false, aviso: null });
  suena.coqui();
}

/** Otra pieza y otro lugar, sin perder el turno. */
export function otra(): void {
  if (k().fase !== 'turno' || !k().cfg.otra) return;
  toca();
  pon({ ...loQueToca(k().cfg, e().s), stencil: 'none' });
  elMotor()?.enBlanco();
  elMotor()?.resetCamera();
}

/* ---- la foto ---- */
interface Recuerdo {
  datos: ArrayBuffer;
  pieza: string;
  enlace: string;
  /** Lo pintado, para seguirlo en el teléfono. */
  obra: Promise<ArrayBuffer | null> | null;
  vence: number;
}
/** Solo en la memoria de esta pantalla, y tres minutos: lo que tarda alguien en escanear. */
const fotos = new Map<string, Recuerdo>();
const LADO = 1800;

async function retrata(): Promise<{ blob: Blob; r: Recuerdo } | null> {
  const motor = elMotor();
  if (!motor) return null;
  const { s, archivo } = e();
  const obra = motor.obraParaLlevar().then((o) => o && empacaObra(o));
  obra.catch(() => undefined);
  const cruda = motor.retrata(null);
  // De pie y con la pieza grande, como se ve en un teléfono. El muro sí sale a lo ancho.
  const de = s.canvasMode === 'asset3d' ? 0.8 : Math.max(0.8, cruda.width / cruda.height);
  const ancho = Math.min(cruda.width, cruda.height * de);
  const alto = Math.min(cruda.height, cruda.width / de);
  const q = Math.min(1, LADO / Math.max(ancho, alto));
  const out = document.createElement('canvas');
  out.width = Math.round(ancho * q);
  out.height = Math.round(alto * q);
  out.getContext('2d')!.drawImage(cruda, (cruda.width - ancho) / 2, (cruda.height - alto) / 2, ancho, alto, 0, 0, out.width, out.height);
  const pieza = nombreDeObra(s, archivo);
  await enmarca(out, pieza, k().cfg.evento);
  const blob = await new Promise<Blob | null>((si) => out.toBlob(si, 'image/jpeg', 0.9));
  if (!blob) return null;
  const enlace = `${paraElTelefono}${s.canvasMode === 'wall' ? `?muro=${s.wallPreset}` : esDelAlmacen(s.assetId) ? `?pieza=${s.assetId.slice(2)}` : ''}`;
  return { blob, r: { datos: await blob.arrayBuffer(), pieza, enlace: k().cfg.pase ? enlace : '', obra: k().cfg.pase ? obra : null, vence: Date.now() + 180000 } };
}
const carta = (r: Recuerdo) => ({ type: 'foto' as const, datos: r.datos, pieza: r.pieza, evento: k().cfg.evento, enlace: r.enlace, obra: !!r.obra });
const detras = (r: Recuerdo) => (r.obra ? (c: Conexion) => void mandaObra(c, r.obra!) : undefined);

let acabando = false;
export async function termina(): Promise<void> {
  if (k().fase !== 'turno' || acabando) return;
  acabando = true;
  try {
    const { cfg, cola, hoy } = k();
    elMotor()?.stopExternalSpray();
    elMotor()?.stopReplay();
    const pinto = e().tele.strokeCount > 0;
    const sale = pinto && cfg.foto ? await retrata().catch((x) => (console.error('Kiosko: la foto', x), null)) : null;
    if (k().fase !== 'turno') return;
    const dia = deHoy(hoy);
    pone({ hoy: pinto ? { ...dia, turnos: dia.turnos + 1, fotos: dia.fotos + (sale ? 1 : 0) } : dia });
    guarda();
    if (!sale) return aEspera();
    for (const [c, f] of fotos) if (f.vence < Date.now()) fotos.delete(c);
    fotos.set(cola, sale.r);
    if (e().enlace.conectado) sueltaTelefono(carta(sale.r), detras(sale.r));
    if (e().manos) ponManos(false);
    suena.premio();
    reloj.toco = Date.now();
    pone({ fase: 'final', foto: { url: URL.createObjectURL(sale.blob), cola }, queda: cfg.final, aviso: null });
  } finally {
    acabando = false;
  }
}

/* ================ el teléfono ================ */
const DEL_TELEFONO: (keyof SpraySettings)[] = ['color', 'secondaryColor', 'capType', 'size', 'pressure', 'scatter', 'dripIntensity', 'wallDistance', 'symmetry'];
const PLANTILLA: (keyof SpraySettings)[] = ['stencil', 'stencilAngle', 'stencilScale', 'stencilLocked', 'customTagText'];

const entrega = (c: Conexion, r?: Recuerdo) => (r && r.vence > Date.now() ? despide(c, carta(r), detras(r)) : despide(c, { type: 'adios' }));

const anfitrion = {
  get cola() {
    return k().cola;
  },
  entra(c: Conexion): boolean {
    const m = (c.metadata ?? {}) as { t?: unknown; yo?: unknown; foto?: unknown };
    const t = String(m.t ?? '');
    if (m.foto) {
      const r = fotos.get(t);
      entrega(c, r);
      return false;
    }
    const { cfg, fase, cola } = k();
    const yo = String(m.yo ?? '').slice(0, 24);
    const vale = cfg.telefono && yo && t === cola && (fase === 'espera' || fase === 'turno') && (!dueno || dueno === yo);
    if (!vale) {
      // Volvió a buscar su foto con el enlace de la lata.
      const r = fotos.get(t);
      entrega(c, r);
      return false;
    }
    dueno = yo;
    return true;
  },
  entro() {
    if (k().fase === 'espera') empieza('telefono');
    else if (k().fase === 'turno') pone({ con: 'telefono' });
    toca();
  },
  toca,
  deja(p: Partial<SpraySettings>): Partial<SpraySettings> {
    const si = k().cfg.plantillas ? [...DEL_TELEFONO, ...PLANTILLA] : DEL_TELEFONO;
    return Object.fromEntries(Object.entries(p).filter(([c]) => si.includes(c as keyof SpraySettings)));
  },
  manda(a: string): boolean {
    if (a === 'export' || a === 'termina') void termina();
    else if (a === 'otra_pieza') otra();
    // Lo demás que cambia la pantalla de todos se queda fuera.
    else return ['toggle_ar', 'load_demo', 'replay'].includes(a) || (!k().cfg.plantillas && /stencil/.test(a));
    return true;
  },
  cuenta: () => ({ queda: k().queda, plantillas: k().cfg.plantillas }),
};

/* ================ el latido ================ */
function late(): void {
  const ahora = Date.now();
  const { fase, cfg } = k();
  // Si no abre, la línea vuelve a intentar sola.
  if ((cfg.telefono || cfg.foto) && fase !== 'ajustes' && e().enlace.estado === 'apagado') abreEnlace();
  if (fase === 'espera') cuidaLaEspera(ahora);
  else if (fase === 'turno') {
    const { tele } = e();
    if (tele.isSpraying) {
      reloj.pinto ??= ahora;
      reloj.toco = ahora;
    }
    // Con la cámara no hay quien toque: mientras se vea una mano, hay alguien.
    if (e().manos && e().manosN > 0) reloj.toco = ahora;
    const m = mira(reloj, cfg, ahora);
    const aviso = m.aviso === null ? null : Math.min(AVISO, m.aviso);
    const { queda, corre, aviso: antes } = k();
    if (m.queda !== queda || m.corre !== corre || aviso !== antes) pone({ queda: m.queda, corre: m.corre, aviso });
    if (m.acaba) void termina();
  } else if (fase === 'final') {
    const queda = Math.max(0, Math.ceil(cfg.final - (ahora - reloj.toco) / 1000));
    if (queda !== k().queda) pone({ queda });
    if (!queda) aEspera();
  }
}
let pulso = 0;
useKiosko.subscribe((a, b) => {
  if (a.queda !== b.queda || a.cfg !== b.cfg) cuenta();
});

/* ---- pantalla completa y sin dormirse ---- */
export const pantallaCompleta = (): void => {
  if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined);
};
let cerrojo: WakeLockSentinel | null = null;
const despierta = (): void => {
  if (document.hidden || k().fase === 'ajustes' || !('wakeLock' in navigator)) return;
  void navigator.wakeLock.request('screen').then((c) => (cerrojo = c), () => undefined);
};

/* ---- lo que se guarda por si se cae el internet ---- */
async function guardia(): Promise<void> {
  try {
    await navigator.serviceWorker?.register('./sw-kiosko.js');
    await Promise.race([navigator.serviceWorker?.ready, new Promise((si) => setTimeout(si, 4000))]);
    if (navigator.serviceWorker && !navigator.serviceWorker.controller) await new Promise<void>((si) => (navigator.serviceWorker.addEventListener('controllerchange', () => si(), { once: true }), setTimeout(si, 3000)));
    if (!navigator.serviceWorker?.controller) return;
    // Lo que bajó antes de que hubiera quien guardara: la página, el código y las letras.
    const ya = performance.getEntriesByType('resource').map((r) => r.name);
    await Promise.allSettled([...new Set([location.href, ...ya.filter((u) => /^https?:/.test(u) && !/\/(health|puente)/.test(u))])].map((u) => fetch(u)));
  } catch (x) {
    console.error('Kiosko: sin guardado para cuando no haya internet', x);
  }
}
async function sinGuardia(): Promise<void> {
  for (const r of (await navigator.serviceWorker?.getRegistrations().catch(() => [])) ?? []) await r.unregister();
  await globalThis.caches?.delete('rffiti-kiosko-1').catch(() => undefined);
}

export async function arranca(): Promise<void> {
  ponAnfitrion(anfitrion);
  clearInterval(pulso);
  pulso = window.setInterval(late, 250);
  document.addEventListener('visibilitychange', despierta);
  muestra.fallas = 0;
  aEspera();
  guarda();
  despierta();
  await guardia();
}
export function aAjustes(): void {
  clearInterval(pulso);
  document.removeEventListener('visibilitychange', despierta);
  void cerrojo?.release().catch(() => undefined);
  if (k().foto) URL.revokeObjectURL(k().foto!.url);
  if (e().enlace.conectado) sueltaTelefono({ type: 'adios' });
  if (e().manos) ponManos(false);
  cambia({ suena: false });
  elMotor()?.enBlanco();
  pone({ fase: 'ajustes', foto: null, queda: null, aviso: null, cola: nuevaCola() });
  guarda();
}
/** Deja el equipo como estaba y abre la app de siempre. */
export async function sale(): Promise<void> {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
  await sinGuardia();
  location.href = location.pathname;
}

/** Pasa por cada lugar y cada clase de pieza una vez, para que queden guardados antes de abrir el evento. */
export async function preparaTodo(): Promise<void> {
  const { cfg } = k();
  const { PRIMERAS, CASA, modeloDe } = await import('../almacen/indice');
  await guardia();
  const espera = (que: () => boolean | 'no', seg: number) =>
    new Promise<boolean>((si) => {
      const t0 = Date.now();
      const v = setInterval(() => {
        const r = que();
        if (r === false && Date.now() - t0 < seg * 1000) return;
        clearInterval(v);
        si(r === true);
      }, 200);
    });
  const baja = async (u: string) => (await fetch(u).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))).byteLength > 0;
  const pieza = (id: string) => () => (pon({ canvasMode: 'asset3d', assetId: `a:${id}`, assetFinish: 'original', assetWireframe: false }), espera(() => (e().pieza === 'error' ? 'no' : e().pieza === 'lista'), 45));
  const pasos: (() => Promise<boolean>)[] = cfg.lugares.map((l) => () => (pon({ stagePreset: l }), espera(() => e().sitio === l, 40)));
  if (cfg.fija) pasos.push(pieza(cfg.fija));
  else {
    if (cfg.que.includes('careta')) {
      for (const m of ['dragon', 'banda', 'gotas', 'gajos', 'risa', 'talla', 'coco', 'te', 'sol']) for (const x of ['glb', 'bin']) pasos.push(() => baja(`${CASA}/moldes/${m}.${x}`));
      pasos.push(pieza('careta-azar-3'));
    }
    if (cfg.que.includes('cemi')) pasos.push(pieza('cemi-azar-2'));
    if (cfg.que.includes('almacen')) pasos.push(...PRIMERAS.map((id) => () => baja(modeloDe(id))));
  }
  let fallan = 0;
  for (let i = 0; i < pasos.length; i++) {
    pone({ prepara: { van: i, son: pasos.length, fallan } });
    if (!(await pasos[i]().catch(() => false))) fallan++;
    if (k().fase !== 'ajustes') return pone({ prepara: null });
  }
  pone({ prepara: { van: pasos.length, son: pasos.length, fallan } });
}
export { BASE };
// Para las pruebas.
if (import.meta.env.MODE === 'development') Object.assign(window, { sgxKiosko: { k, pone, ajusta, empieza, termina, aEspera, arranca, reloj: () => reloj, adelanta: (s: number) => ((reloj = { entro: reloj.entro - s * 1000, pinto: reloj.pinto && reloj.pinto - s * 1000, toco: reloj.toco }), undefined), fotos } });
