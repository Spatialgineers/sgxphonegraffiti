import { create } from 'zustand';
import { piezaDe } from '../almacen/almacen';
import { leeAzar } from '../almacen/azar';
import type { AerosolAudioEngine } from '../engine/audioEngine';
import type { GraffitiSceneEngine, SceneTelemetry } from '../engine/graffitiScene';
import type { EstadoPieza } from '../engine/taller3d';
import { getT, nombreDe, useLang } from '../i18n';
import { alPintar, logra } from '../pase/pase';
import { enKiosko } from '../kiosko/modo';
import { nombreColor } from '../pintura/paletas';
import { huecoDe } from '../pintura/plantillas';
import {
  CAP_LIST, DEFAULT_GESTURE_BINDINGS, DEFAULT_SPRAY_SETTINGS, esDelAlmacen, LIGHTING_LIST, PAINTABLE_ASSET_LIST, STAGE_LIST, STENCIL_LIST, SYMMETRY_LIST, WALL_LIST,
  type Accion, type FingerGestureSlot, type GestureAction, type GestureBindings, type InputSource, type PhoneRole, type SpraySettings, type WallPreset,
} from '../types/graffiti';
import { avisa } from '../ui/toast';
import { alEscoger, limpia, RUEDA, siguiente } from './ajustes';
import { enmarca, entrega } from './foto';

export type PanelId = 'pieza' | 'lata' | 'color' | 'escena' | 'modos' | 'ajustes';
/** Con qué se pinta. El kiosko es otra pantalla: aquí solo se explica y se abre. */
export type Modo = 'dedo' | 'telefono' | 'manos' | 'kiosko';
export type Calidad = 'auto' | 'alta' | 'ligera';
export type EstadoManos = 'apagado' | 'cargando' | 'listo' | 'falla';

export interface Estudio {
  s: SpraySettings;
  panel: PanelId | null;
  sola: boolean;
  mueve: boolean;
  suena: boolean;
  visto: boolean;
  gestos: GestureBindings;
  /** El dedo del último gesto, para encenderlo en el panel. */
  dedo: FingerGestureSlot | null;
  pieza: EstadoPieza;
  /** El lugar que ya se ve; mientras baja otro, sigue el de antes. */
  sitio: string;
  archivo: string;
  /** Las caretas y los cemíes al azar que han salido aquí, del último al primero. */
  azares: string[];
  tele: SceneTelemetry;
  manos: boolean;
  manosEstado: EstadoManos;
  manosN: number;
  /** Con las manos, ver el cuarto por la cámara detrás de la obra. */
  cuarto: boolean;
  enlace: { id: string; estado: 'apagado' | 'abriendo' | 'listo' | 'falla'; conectado: boolean; rol: PhoneRole; /** directo, o por el puente del servidor */ por: 'directo' | 'puente' };
  /** El que se está viendo en el panel de Modos. */
  modo: Modo;
  calidad: Calidad;
}

const LLAVE = 'sgx.rffiti.estudio';
function guardado(): Partial<Estudio> {
  if (enKiosko) return { visto: true };
  try {
    const g = JSON.parse(localStorage.getItem(LLAVE) ?? '{}');
    const s = { ...DEFAULT_SPRAY_SETTINGS, ...limpia(g.s), stencilLocked: false };
    // El archivo de la persona y la cámara no vuelven solos.
    if (s.assetId === 'custom_model') Object.assign(s, alEscoger(DEFAULT_SPRAY_SETTINGS.assetId));
    if (s.wallPreset === 'ar_live') s.wallPreset = DEFAULT_SPRAY_SETTINGS.wallPreset;
    return { s, suena: g.suena !== false, calidad: g.calidad === 'alta' || g.calidad === 'ligera' ? g.calidad : 'auto', visto: g.visto === true, cuarto: g.cuarto !== false, azares: Array.isArray(g.azares) ? g.azares.filter((x: unknown) => typeof x === 'string' && leeAzar(x)).slice(0, 12) : [], gestos: { ...DEFAULT_GESTURE_BINDINGS, ...g.gestos } };
  } catch {
    return {};
  }
}

export const useEstudio = create<Estudio>(() => ({
  s: DEFAULT_SPRAY_SETTINGS,
  panel: matchMedia('(min-width:1024px) and (min-height:600px)').matches ? 'pieza' : null,
  sola: false,
  mueve: false,
  suena: true,
  visto: false,
  gestos: DEFAULT_GESTURE_BINDINGS,
  dedo: null,
  pieza: 'cargando',
  sitio: '',
  archivo: '',
  azares: [],
  tele: { x: 0, y: 0, z: 0, isSpraying: false, isReplaying: false, canPressure: 1, strokeCount: 0, recordedCount: 0, canUndo: false, canRedo: false, isSoftwareGl: false },
  manos: false,
  manosEstado: 'apagado',
  manosN: 0,
  cuarto: true,
  enlace: { id: '', estado: 'apagado', conectado: false, rol: 'can_and_palette', por: 'directo' },
  modo: 'dedo',
  calidad: 'auto',
  ...guardado(),
}));
const lee = useEstudio.getState;
export const cambia = useEstudio.setState;

let guardando = 0;
useEstudio.subscribe((a, b) => {
  if (enKiosko) return;
  if (a.s === b.s && a.suena === b.suena && a.calidad === b.calidad && a.visto === b.visto && a.gestos === b.gestos && a.cuarto === b.cuarto && a.azares === b.azares) return;
  clearTimeout(guardando);
  guardando = window.setTimeout(() => {
    const { s, suena, calidad, visto, gestos, cuarto, azares } = lee();
    try {
      localStorage.setItem(LLAVE, JSON.stringify({ s, suena, calidad, visto, gestos, cuarto, azares }));
    } catch {
      /* ventana privada */
    }
  }, 300);
});

/* ---- el motor y el sonido, que monta la escena ---- */
let motor: GraffitiSceneEngine | null = null;
let audio: AerosolAudioEngine | null = null;
export const elMotor = () => motor;
export const elVideo = { ahora: null as HTMLVideoElement | null };

export function monta(m: GraffitiSceneEngine | null, a: AerosolAudioEngine | null): void {
  motor = m;
  audio = a;
  a?.setMuted(!lee().suena);
  m?.setOrbitMode(lee().mueve);
  m?.ponCalidad(lee().calidad);
}
useEstudio.subscribe((a, b) => {
  if (a.s !== b.s) motor?.applySettings(a.s);
  // Cuando una al azar sale bien, se queda a mano para volver a ella.
  const id = a.s.assetId.slice(2);
  if (a.pieza === 'lista' && b.pieza !== 'lista' && a.s.canvasMode === 'asset3d' && leeAzar(id) && !a.azares.includes(id)) cambia({ azares: [id, ...a.azares].slice(0, 12) });
  if (a.calidad !== b.calidad) motor?.ponCalidad(a.calidad);
  if (a.mueve !== b.mueve) motor?.setOrbitMode(a.mueve);
  if (a.suena !== b.suena) audio?.setMuted(!a.suena);
});

export const suena = {
  tecla: () => audio?.playCapClick(),
  premio: () => audio?.playReward(),
  coqui: () => audio?.playCoqui(),
};

export const nombreDeObra = (s: SpraySettings, archivo: string): string => {
  const { lang } = useLang.getState();
  if (s.canvasMode === 'spatial3d') return getT().mAire;
  if (s.canvasMode === 'wall') return s.wallPreset === 'ar_live' ? getT().mMuro : nombreDe(s.wallPreset, lang);
  if (esDelAlmacen(s.assetId)) return piezaDe(s.assetId.slice(2))?.nombre ?? '';
  return s.assetId === 'custom_model' && archivo ? archivo : nombreDe(s.assetId, lang);
};

/* ---- lo que se puede hacer: lo llaman la consola, el teclado, los gestos y el teléfono ---- */
export function pon(p: Partial<SpraySettings>): void {
  const s = { ...lee().s, ...p };
  if (s.stencil === 'none') s.stencilLocked = false;
  cambia({ s });
  if (p.stagePreset || p.lightingMood || p.canvasMode) audio?.playTransition();
  else if (p.capType || p.stencil || p.symmetry || p.wallPreset || p.assetFinish || p.color) audio?.playCapClick();
}

function fijaPlantilla(alCentro: boolean): void {
  const { s } = lee();
  const t = getT();
  if (s.stencil === 'none') return pon({ stencil: 'sgx_bolt' });
  if (s.stencilLocked && !alCentro) {
    pon({ stencilLocked: false });
    audio?.playCapClick();
    return avisa(t.soltada);
  }
  // Primero se suelta: así una que ya estaba fija se vuelve a fijar en el sitio nuevo.
  if (s.stencilLocked) cambia({ s: { ...s, stencilLocked: false } });
  const uv = (alCentro ? motor?.getDefaultStencilCenterUV() : motor?.getCurrentWallUV()) ?? { u: 0.5, v: 0.5 };
  pon({ stencilLocked: true, stencilAnchorU: uv.u, stencilAnchorV: uv.v });
  audio?.playConfirm();
  avisa(t.fijada);
}

let muroDeAntes: WallPreset = DEFAULT_SPRAY_SETTINGS.wallPreset;
/** Prende o apaga las manos, y con ellas el cuarto de fondo. */
export function ponManos(manos: boolean, cuarto = lee().cuarto): void {
  const { s } = lee();
  const enAR = s.wallPreset === 'ar_live';
  if (manos && cuarto && !enAR) muroDeAntes = s.wallPreset;
  const wallPreset = manos && cuarto ? 'ar_live' : enAR ? muroDeAntes : s.wallPreset;
  cambia({ manos, cuarto, s: { ...s, wallPreset }, ...(manos ? {} : { manosN: 0, manosEstado: 'apagado' as const }) });
  if (!manos) motor?.stopExternalSpray();
}

export async function tomaFoto(): Promise<void> {
  const t = getT();
  const { s, archivo } = lee();
  try {
    if (!motor) return;
    const out = motor.retrata(elVideo.ahora);
    const nombre = nombreDeObra(s, archivo);
    if (s.exportSeal) await enmarca(out, nombre);
    if (!(await entrega(out, `sgx-rffiti-${s.canvasMode === 'asset3d' ? s.assetId.replace(/[^a-z0-9]+/g, '-') : s.canvasMode}-${new Date().toISOString().slice(0, 10)}.png`))) return;
    audio?.playReward();
    avisa(t.fotoOk);
    logra('foto');
  } catch (e) {
    console.error(e);
    avisa(t.fotoNo);
  }
}

export function hace(a: Accion): void {
  const t = getT();
  if (a === 'undo') motor?.undo();
  else if (a === 'redo') motor?.redo();
  else if (a === 'clear') {
    if (!lee().tele.strokeCount) return;
    motor?.clearAll();
    audio?.playWarn();
    avisa(t.limpio, { boton: { texto: t.deshace, haz: () => motor?.undo() } });
  } else if (a === 'shake') {
    motor?.triggerShakeEffect();
    audio?.playShakeRattle();
    avisa(t.agitada);
  } else if (a === 'export') void tomaFoto();
  else if (a === 'toggle_ar') ponManos(!lee().manos);
  else if (a === 'replay') {
    if (lee().tele.isReplaying) motor?.stopReplay();
    else if (!motor?.startReplay()) avisa(t.sinObra);
  } else if (a === 'load_demo') motor?.loadDemoMural();
  else if (a === 'toggle_stencil_lock') fijaPlantilla(false);
  else if (a === 'center_stencil') fijaPlantilla(true);
  else if (a === 'reset_view') motor?.resetCamera();
}

/** Lata, color, escena, gestos y ajustes como vinieron. La pieza se queda, y lo pintado también. */
export function deFabrica(): void {
  const { s, manos } = lee();
  if (manos) ponManos(false);
  const { canvasMode, assetId } = s;
  cambia({ gestos: DEFAULT_GESTURE_BINDINGS, calidad: 'auto', suena: true, cuarto: true, mueve: false });
  pon({ ...DEFAULT_SPRAY_SETTINGS, canvasMode, assetId });
}

export function gira(grados: number): void {
  const { s } = lee();
  if (s.canvasMode !== 'asset3d') return;
  const r = s.assetRotationY + grados;
  pon({ assetAutoRotate: false, assetRotationY: ((((r + 180) % 360) + 360) % 360) - 180 });
}

/** Un gesto de dedos, o su botón de prueba. */
export function gesto(a: GestureAction): void {
  if (a === 'none') return;
  const { s } = lee();
  const { lang } = useLang.getState();
  const id = <T extends string>(l: readonly { id: T }[], actual: T) => siguiente(l.map((x) => x.id), actual);
  const di = (k: string) => avisa(nombreDe(k, lang));
  if (a === 'next_color' || a === 'prev_color') {
    const color = siguiente(RUEDA, s.color.toUpperCase(), a === 'next_color' ? 1 : -1);
    pon({ color });
    avisa(nombreColor(color, lang));
  } else if (a === 'next_cap') {
    const capType = id(CAP_LIST, s.capType);
    pon({ capType });
    di(capType);
  } else if (a === 'cycle_size') {
    const size = [0.55, 1, 1.5, 2].find((x) => x > s.size + 0.1) ?? 0.55;
    pon({ size });
    avisa(`${getT().grosor}: ${Math.round(size * 100)}%`);
  } else if (a === 'cycle_stencil') {
    const stencil = id(STENCIL_LIST, s.stencil);
    pon({ stencil });
    di(stencil);
  } else if (a === 'cycle_symmetry') {
    const symmetry = id(SYMMETRY_LIST, s.symmetry);
    pon({ symmetry });
    avisa(`${getT().simetria}: ${nombreDe(symmetry, lang)}`);
  } else if (a === 'cycle_lighting') {
    const lightingMood = id(LIGHTING_LIST, s.lightingMood);
    pon({ lightingMood });
    di(`luz:${lightingMood}`);
  } else if (a === 'cycle_stage') {
    const stagePreset = id(STAGE_LIST, s.stagePreset);
    pon({ stagePreset });
    di(stagePreset);
  } else if (a === 'shake_can') hace('shake');
  else hace(a);
}

let apagaDedo = 0;
export function gestoDeDedo(dedo: FingerGestureSlot): void {
  cambia({ dedo });
  clearTimeout(apagaDedo);
  apagaDedo = window.setTimeout(() => cambia({ dedo: null }), 900);
  gesto(lee().gestos[dedo]);
}

export async function subeModelo(f: File): Promise<void> {
  const t = getT();
  if (!motor) return;
  avisa(t.subiendo);
  try {
    // El motor pone la pieza; el ajuste solo se entera, y no la vuelve a pedir.
    await motor.loadCustomAssetFile(f);
    cambia({ archivo: f.name.replace(/\.[^.]+$/, '').slice(0, 40) });
    pon(alEscoger('custom_model'));
  } catch (e) {
    console.error(e);
    avisa(t.subeFalla);
    motor.vuelveA(lee().s.assetId);
  }
}

/** Con qué se está pintando ahora. */
export function entrada(): InputSource {
  const { manos, enlace } = lee();
  return manos ? 'hand_ar' : enlace.conectado && enlace.rol === 'can_and_palette' ? 'phone_can' : 'mouse';
}

export function alTrazo(t: { color: string; pintura: number; con: 'pointer' | 'externo' }): void {
  // En un evento las misiones se hacen en el teléfono de cada quien, no en el pase de quien montó el equipo.
  if (enKiosko) return;
  const { s } = lee();
  const pieza = s.canvasMode === 'asset3d' && esDelAlmacen(s.assetId) ? piezaDe(s.assetId.slice(2)) : null;
  alPintar({ cap: s.capType, pieza, con: t.con === 'pointer' ? 'mouse' : entrada(), conPlantilla: s.stencil !== 'none', colores: motor?.coloresDeLaObra().size ?? 1, pintura: t.pintura });
}

// Solo en la vista previa y en las pruebas: el motor a mano, desde la consola del navegador.
if (import.meta.env.MODE === 'development') Object.assign(window, { sgx: { cambia, pon, hace, lee, motor: elMotor, huecoDe, STAGE_LIST, STENCIL_LIST, WALL_LIST, PAINTABLE_ASSET_LIST } });
