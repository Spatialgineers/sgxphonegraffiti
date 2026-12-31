import { ALL_SWATCHES, CAP_LIST, DEFAULT_SPRAY_SETTINGS, esDelAlmacen, LIGHTING_LIST, PAINTABLE_ASSET_LIST, type PaintableAssetId, type SpraySettings, STAGE_LIST, STENCIL_LIST, SYMMETRY_LIST, WALL_LIST } from '../types/graffiti';
import { deAhora } from '../almacen/indice';
import { PALETAS } from '../pintura/paletas';

const RANGO: Partial<Record<keyof SpraySettings, [number, number]>> = {
  size: [0.25, 2.2], pressure: [0.15, 1], scatter: [0.2, 2.5], dripIntensity: [0, 2], wallDistance: [8, 42], stencilAngle: [-180, 180], stencilScale: [0.4, 2.4], stencilAnchorU: [0, 1], stencilAnchorV: [0, 1], assetRotationY: [-180, 180],
};
const ids = (l: readonly { id: string }[]) => l.map((x) => x.id);
const OPCIONES: Partial<Record<keyof SpraySettings, readonly string[]>> = {
  capType: ids(CAP_LIST), stencil: ids(STENCIL_LIST), symmetry: ids(SYMMETRY_LIST), wallPreset: ids(WALL_LIST), stagePreset: ids(STAGE_LIST), lightingMood: ids(LIGHTING_LIST),
  canvasMode: ['wall', 'asset3d', 'spatial3d'], twoHandMode: ['dual_spray', 'offhand_controls'], assetFinish: ['original', 'encalado', 'clay_primer', 'sgx_metal', 'chrome'],
};
const PIEZAS = [...ids(PAINTABLE_ASSET_LIST), 'custom_model'];

/** Lo que llega de afuera (el teléfono, lo guardado) pasa por aquí: solo lo conocido y dentro de su rango. */
export function limpia(x: unknown): Partial<SpraySettings> {
  const sale: Record<string, unknown> = {};
  if (!x || typeof x !== 'object') return {};
  for (const [k, v] of Object.entries(x)) {
    const clave = k as keyof SpraySettings;
    if (!(k in DEFAULT_SPRAY_SETTINGS) || typeof v !== typeof DEFAULT_SPRAY_SETTINGS[clave]) continue;
    const r = RANGO[clave];
    if (r) {
      if (Number.isFinite(v)) sale[k] = Math.min(r[1], Math.max(r[0], v as number));
    } else if (OPCIONES[clave]) {
      if (OPCIONES[clave]!.includes(v as string)) sale[k] = v;
    } else if (clave === 'color' || clave === 'secondaryColor') {
      if (/^#[0-9a-f]{6}$/i.test(v as string)) sale[k] = v;
    } else if (clave === 'assetId') {
      if (PIEZAS.includes(v as string)) sale[k] = v;
      else if (/^a:[a-z0-9-]{1,40}$/.test(v as string)) sale[k] = `a:${deAhora((v as string).slice(2))}`;
    } else if (clave === 'customTagText') sale[k] = (v as string).slice(0, 10);
    else sale[k] = v;
  }
  return sale as Partial<SpraySettings>;
}

/** Al poner una pieza, su capa: las del Almacén con sus colores, las de la casa en metal. */
export function alEscoger(id: PaintableAssetId): Partial<SpraySettings> {
  const enMetal = !esDelAlmacen(id) && id !== 'spray_can' && id !== 'custom_model';
  return { canvasMode: 'asset3d', assetId: id, assetRotationY: 0, assetFinish: enMetal ? 'sgx_metal' : 'original', assetWireframe: enMetal };
}

/** Los colores que recorre el gesto de «próximo color»: lo criollo y después los de la calle. */
export const RUEDA: string[] = [...new Set([...PALETAS.flatMap((p) => p.colores.map(([h]) => h)), ...ALL_SWATCHES.map((s) => s.hex)].map((h) => h.toUpperCase()))];

export const siguiente = <T>(l: readonly T[], actual: T, paso = 1): T => l[(l.indexOf(actual) + paso + l.length) % l.length];
