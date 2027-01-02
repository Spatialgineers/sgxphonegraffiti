import { create } from 'zustand';
import { guarda, guardaMuro, obraDe, traeMuro, type Muro } from '../almacen/obras';
import type { Conexion } from '../estudio/linea';
import type { Trazo } from '../pintura/pintura3d';
import { WALL_LIST, type PeerMessage, type WallPreset } from '../types/graffiti';

/**
 * La obra viaja del kiosko al teléfono detrás de la foto, comprimida y en
 * trozos, para seguir pintándola allá. Solo se guarda si la persona lo pide.
 */
export type Obra = { en: 'pieza'; pieza: string; trazos: readonly Trazo[] } | { en: 'muro'; muro: WallPreset; obra: Muro };

const TROZO = 180_000;
const TOPE = 16_000_000;

/* ---- empacar: una cabecera en JSON y los números pegados detrás ---- */
type Cabeza =
  | { en: 'pieza'; pieza: string; trazos: { id: string; color: string; n: number; min: number[]; paso: number[]; gordo: number }[] }
  | { en: 'muro'; muro: WallPreset; trazos: number; largo: [number, number, number]; tipo: string };

const pasa = async (b: Blob, t: CompressionStream | DecompressionStream) => new Response(b.stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer();

/** Cada partícula va en 16 bytes en vez de 24: la posición, a una décima de milímetro. */
export function aprieta(t: Trazo): { cabeza: Extract<Cabeza, { en: 'pieza' }>['trazos'][number]; datos: BlobPart[] } {
  const { positions: p, normals, colors, sizes, count: n } = t.hecho;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let gordo = 0;
  for (let i = 0; i < n * 3; i++) {
    const e = i % 3;
    if (p[i] < min[e]) min[e] = p[i];
    if (p[i] > max[e]) max[e] = p[i];
  }
  for (let i = 0; i < n; i++) gordo = Math.max(gordo, sizes[i]);
  const paso = min.map((m, e) => (max[e] - m) / 65535 || 1e-9);
  gordo ||= 1e-9;
  const pos = new Uint16Array(n * 3);
  const gor = new Uint16Array(n);
  for (let i = 0; i < n * 3; i++) pos[i] = Math.round((p[i] - min[i % 3]) / paso[i % 3]);
  for (let i = 0; i < n; i++) gor[i] = Math.round((sizes[i] / gordo) * 65535);
  return { cabeza: { id: t.id, color: t.color, n, min, paso, gordo }, datos: [pos, gor, normals.slice(0, n * 4), colors.slice(0, n * 4)] };
}

export async function empaca(o: Obra): Promise<ArrayBuffer | null> {
  let cabeza: Cabeza;
  let datos: BlobPart[];
  if (o.en === 'pieza') {
    const t = o.trazos.filter((x) => x.hecho.count > 0).map(aprieta);
    cabeza = { en: 'pieza', pieza: o.pieza, trazos: t.map((x) => x.cabeza) };
    datos = t.flatMap((x) => x.datos);
  } else {
    const dabs = new Blob([JSON.stringify(o.obra.dabs)]);
    cabeza = { en: 'muro', muro: o.muro, trazos: o.obra.trazos, largo: [o.obra.pintura.size, o.obra.brillo.size, dabs.size], tipo: o.obra.pintura.type };
    datos = [o.obra.pintura, o.obra.brillo, dabs];
  }
  const c = new TextEncoder().encode(JSON.stringify(cabeza));
  const sale = await pasa(new Blob([new Uint32Array([c.length]), c, ...datos]), new CompressionStream('gzip'));
  return sale.byteLength <= TOPE ? sale : null;
}

export async function desempaca(b: ArrayBuffer): Promise<Obra> {
  const d = await pasa(new Blob([b]), new DecompressionStream('gzip'));
  const largo = new Uint32Array(d, 0, 1)[0];
  const c = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, largo))) as Cabeza;
  let va = 4 + largo;
  const coge = (n: number) => {
    if (va + n > d.byteLength) throw new Error('La obra llegó incompleta');
    return d.slice(va, (va += n));
  };
  if (c.en === 'muro') {
    if (!WALL_LIST.some((w) => w.id === c.muro)) throw new Error('Muro que no está');
    const [pintura, brillo] = [0, 1].map((i) => new Blob([coge(c.largo[i])], { type: c.tipo }));
    return { en: 'muro', muro: c.muro, obra: { pintura, brillo, trazos: c.trazos, dabs: JSON.parse(new TextDecoder().decode(coge(c.largo[2]))) } };
  }
  return {
    en: 'pieza',
    pieza: String(c.pieza),
    trazos: c.trazos.map(({ id, color, n, min, paso, gordo }) => {
      const pos = new Uint16Array(coge(n * 6));
      const gor = new Uint16Array(coge(n * 2));
      const normals = new Int8Array(coge(n * 4));
      const colors = new Uint8Array(coge(n * 4));
      return { id, color, hecho: { positions: Float32Array.from(pos, (v, i) => min[i % 3] + v * paso[i % 3]), sizes: Float32Array.from(gor, (v) => (v / 65535) * gordo), normals, colors, count: n } };
    }),
  };
}

/* ---- el kiosko la manda ---- */
export async function mandaObra(c: Conexion, obra: Promise<ArrayBuffer | null>): Promise<void> {
  const b = await obra.catch((x) => (console.error('Kiosko: la obra', x), null));
  const de = b ? Math.ceil(b.byteLength / TROZO) : 0;
  if (!b) return c.send({ type: 'obra', i: 0, de: 0, datos: new ArrayBuffer(0) });
  for (let i = 0; i < de; i++) c.send({ type: 'obra', i, de, datos: b.slice(i * TROZO, (i + 1) * TROZO) });
}

/* ---- el teléfono la recoge ---- */
export const useObra = create<{ estado: 'no' | 'viene' | 'lista' | 'falla'; obra: Obra | null }>(() => ({ estado: 'no', obra: null }));

/** Llegó la foto. Si detrás viene la obra, espera por ella antes de soltar el enlace. */
export function recoge(c: Conexion, foto: Extract<PeerMessage, { type: 'foto' }>): void {
  if (!foto.obra) {
    useObra.setState({ estado: 'no', obra: null });
    return c.close();
  }
  useObra.setState({ estado: 'viene', obra: null });
  const trozos: ArrayBuffer[] = [];
  let hay = 0;
  let completa = false;
  let acabo = false;
  const acaba = (estado: 'lista' | 'falla', obra: Obra | null = null) => {
    if (acabo) return;
    acabo = true;
    clearTimeout(tope);
    useObra.setState({ estado, obra });
    c.close();
  };
  const tope = window.setTimeout(() => acaba('falla'), 75000);
  c.on('data', (raw) => {
    const m = raw as PeerMessage;
    if (acabo || m?.type !== 'obra') return;
    if (!m.de) return acaba('falla');
    if (!trozos[m.i]) hay++;
    trozos[m.i] = m.datos;
    if (hay < m.de) return;
    completa = true;
    void new Blob(trozos).arrayBuffer().then(desempaca).then((o) => acaba('lista', o), (x) => (console.error('La obra:', x), acaba('falla')));
  });
  c.on('close', () => void (completa || acaba('falla')));
}

/** ¿Hay ya algo pintado ahí, en este teléfono? */
export async function ocupado(o: Obra): Promise<boolean> {
  if (o.en === 'muro') return !!(await traeMuro())?.trazos;
  const suyos = new Set(o.trazos.map((t) => t.id));
  return (await obraDe(o.pieza)).some((t) => !suyos.has(t.id));
}
/** La deja en este teléfono. Dice si de verdad quedó: una ventana privada puede no dejar. */
export async function deja(o: Obra): Promise<boolean> {
  if (o.en === 'muro') {
    await guardaMuro(o.obra);
    return (await traeMuro())?.trazos === o.obra.trazos;
  }
  await guarda(o.pieza, [...o.trazos]);
  const hay = new Set((await obraDe(o.pieza)).map((t) => t.id));
  return o.trazos.every((t) => hay.has(t.id));
}
