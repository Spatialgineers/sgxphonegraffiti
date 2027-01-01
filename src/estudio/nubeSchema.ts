import {
  DEFAULT_SPRAY_SETTINGS,
  type AssetSurfaceFinish,
  type CanvasMode,
  type CapType,
  type LightingMood,
  type PaintableAssetId,
  type SpraySettings,
  type StagePreset,
  type StencilType,
  type SymmetryMode,
  type WallPreset,
} from '../types/graffiti';

/* ---- Blueprint-synchronized constants & regex guards ---- */
export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const ASSET_ID_REGEX = /^(a:[a-z0-9-]{1,40}|story|showcase|spark|stage|system|synthesize|sgx_icon|spray_can)$/;
export const PRESET_NAME_MAX = 40;
export const MAX_PRESETS_FETCH = 25;

export const CAP_TYPES: readonly CapType[] = ['skinny', 'fat', 'flare', 'calligraphy', 'chrome', 'neon_uv'];
export const STENCILS: readonly StencilType[] = ['none', 'sgx_bolt', 'sgx_gear', 'sgx_seal', 'crown', 'arrow', 'target', 'custom_tag'];
export const SYMMETRIES: readonly SymmetryMode[] = ['off', 'mirror_x', 'quad'];
export const NON_AR_WALLS: readonly Exclude<WallPreset, 'ar_live'>[] = [
  'pr_encalado', 'pr_roto', 'pr_madera', 'pr_zinc', 'pr_muralla', 'pr_adoquin',
  'concrete', 'ph_brick', 'ph_shutter', 'ph_cracked', 'ph_container', 'subway',
  'sgx_circuit', 'sgx_pillars', 'sgx_gears', 'sgx_holodeck', 'sgx_energy_net',
];
export const STAGE_PRESETS: readonly StagePreset[] = [
  'monte', 'viejo_san_juan', 'batey', 'guild_hall',
  'gallery', 'subway_tunnel', 'rooftop_skyline', 'sgx_hangar',
];
export const LIGHTING_MOODS: readonly LightingMood[] = ['gallery', 'night_neon', 'summit'];
export const CANVAS_MODES: readonly CanvasMode[] = ['wall', 'asset3d', 'spatial3d'];
export const ASSET_FINISHES: readonly AssetSurfaceFinish[] = ['original', 'encalado', 'clay_primer', 'sgx_metal', 'chrome'];

const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
const pick = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;

export interface StudioFieldsPayload {
  ownerId: string;
  color: string;
  secondaryColor: string;
  capType: CapType;
  size: number;
  pressure: number;
  scatter: number;
  dripIntensity: number;
  stencil: StencilType;
  symmetry: SymmetryMode;
  wallPreset: Exclude<WallPreset, 'ar_live'>;
  stagePreset: StagePreset;
  lightingMood: LightingMood;
  canvasMode: CanvasMode;
  assetId: PaintableAssetId;
  assetFinish: AssetSurfaceFinish;
}

export interface SavedPreset extends StudioFieldsPayload {
  id: string;
  name: string;
}

export function sanitizaStudioFields(s: SpraySettings, ownerId: string): StudioFieldsPayload {
  const color = HEX_COLOR_REGEX.test(s.color) ? s.color.toUpperCase() : DEFAULT_SPRAY_SETTINGS.color.toUpperCase();
  const secondaryColor = HEX_COLOR_REGEX.test(s.secondaryColor) ? s.secondaryColor.toUpperCase() : DEFAULT_SPRAY_SETTINGS.secondaryColor.toUpperCase();
  const assetId = ASSET_ID_REGEX.test(s.assetId) ? s.assetId : DEFAULT_SPRAY_SETTINGS.assetId;
  return {
    ownerId,
    color,
    secondaryColor,
    capType: pick(s.capType, CAP_TYPES, DEFAULT_SPRAY_SETTINGS.capType),
    size: Number(clamp(s.size, 0.25, 2.2).toFixed(3)),
    pressure: Number(clamp(s.pressure, 0.15, 1.0).toFixed(3)),
    scatter: Number(clamp(s.scatter, 0.2, 2.5).toFixed(3)),
    dripIntensity: Number(clamp(s.dripIntensity, 0, 2.0).toFixed(3)),
    stencil: pick(s.stencil, STENCILS, DEFAULT_SPRAY_SETTINGS.stencil),
    symmetry: pick(s.symmetry, SYMMETRIES, DEFAULT_SPRAY_SETTINGS.symmetry),
    wallPreset: pick(s.wallPreset === 'ar_live' ? DEFAULT_SPRAY_SETTINGS.wallPreset : s.wallPreset, NON_AR_WALLS, 'pr_encalado'),
    stagePreset: pick(s.stagePreset, STAGE_PRESETS, DEFAULT_SPRAY_SETTINGS.stagePreset),
    lightingMood: pick(s.lightingMood, LIGHTING_MOODS, DEFAULT_SPRAY_SETTINGS.lightingMood),
    canvasMode: pick(s.canvasMode, CANVAS_MODES, DEFAULT_SPRAY_SETTINGS.canvasMode),
    assetId,
    assetFinish: pick(s.assetFinish, ASSET_FINISHES, DEFAULT_SPRAY_SETTINGS.assetFinish),
  };
}

export function sanitizaNombrePreset(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, PRESET_NAME_MAX);
}

export function sinMetaPreset(fields: StudioFieldsPayload): Omit<StudioFieldsPayload, 'ownerId'> {
  return {
    color: fields.color,
    secondaryColor: fields.secondaryColor,
    capType: fields.capType,
    size: fields.size,
    pressure: fields.pressure,
    scatter: fields.scatter,
    dripIntensity: fields.dripIntensity,
    stencil: fields.stencil,
    symmetry: fields.symmetry,
    wallPreset: fields.wallPreset,
    stagePreset: fields.stagePreset,
    lightingMood: fields.lightingMood,
    canvasMode: fields.canvasMode,
    assetId: fields.assetId,
    assetFinish: fields.assetFinish,
  };
}
