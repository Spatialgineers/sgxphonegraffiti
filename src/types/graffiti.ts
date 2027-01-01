export type CapType = 'skinny' | 'fat' | 'flare' | 'calligraphy' | 'chrome' | 'neon_uv';

export type StencilType =
  | 'none'
  | 'sgx_bolt'
  | 'sgx_gear'
  | 'sgx_seal'
  | 'crown'
  | 'arrow'
  | 'target'
  | 'custom_tag';

export type WallPreset =
  | 'pr_encalado'
  | 'pr_roto'
  | 'pr_madera'
  | 'pr_zinc'
  | 'pr_muralla'
  | 'pr_adoquin'
  | 'concrete'
  | 'ph_brick'
  | 'ph_shutter'
  | 'ph_cracked'
  | 'ph_container'
  | 'subway'
  | 'sgx_circuit'
  | 'sgx_pillars'
  | 'sgx_gears'
  | 'sgx_holodeck'
  | 'sgx_energy_net'
  | 'ar_live';

export type StagePreset =
  | 'monte'
  | 'viejo_san_juan'
  | 'batey'
  | 'guild_hall'
  | 'gallery'
  | 'subway_tunnel'
  | 'rooftop_skyline'
  | 'sgx_hangar';

export type LightingMood = 'gallery' | 'night_neon' | 'summit';

export type SymmetryMode = 'off' | 'mirror_x' | 'quad';

export type CanvasMode = 'wall' | 'asset3d' | 'spatial3d';

export type PaintableAssetId =
  | 'story'
  | 'showcase'
  | 'spark'
  | 'stage'
  | 'system'
  | 'synthesize'
  | 'sgx_icon'
  | 'spray_can'
  | 'custom_model'
  /** Una pieza del SGX Almacén, por su id: a:careta-vejigante. */
  | `a:${string}`;

export const esDelAlmacen = (id: PaintableAssetId): id is `a:${string}` => id.startsWith('a:');

export type AssetSurfaceFinish = 'original' | 'encalado' | 'sgx_metal' | 'clay_primer' | 'chrome';

export type InputSource = 'mouse' | 'hand_ar' | 'phone_can';

export type PhoneRole = 'can_and_palette' | 'palette_only';

export type TwoHandMode = 'dual_spray' | 'offhand_controls';

export type FingerGestureSlot = 'middle' | 'ring' | 'pinky';

export type GestureAction =
  | 'next_color'
  | 'prev_color'
  | 'next_cap'
  | 'cycle_size'
  | 'toggle_stencil_lock'
  | 'cycle_stencil'
  | 'cycle_symmetry'
  | 'cycle_lighting'
  | 'cycle_stage'
  | 'shake_can'
  | 'undo'
  | 'none';

export type GestureBindings = Record<FingerGestureSlot, GestureAction>;

export interface SpraySettings {
  color: string;
  secondaryColor: string;
  dualHandDifferentColor: boolean;
  twoHandMode: TwoHandMode;
  capType: CapType;
  size: number;            // 0.25 .. 2.2
  pressure: number;        // 0.15 .. 1.0
  scatter: number;         // 0.2 .. 2.5
  dripIntensity: number;   // 0 .. 2.0
  wallDistance: number;    // 8 .. 42
  stencil: StencilType;
  stencilAngle: number;    // -180 .. 180 degrees
  stencilScale: number;    // 0.4 .. 2.4
  stencilLocked: boolean;  // true = fixed at (stencilAnchorU, stencilAnchorV) on wall/asset
  stencilAnchorU: number;  // 0 .. 1 normalized UV X
  stencilAnchorV: number;  // 0 .. 1 normalized UV Y
  customTagText: string;   // text for 'custom_tag' stencil
  symmetry: SymmetryMode;
  wallPreset: WallPreset;
  stagePreset: StagePreset;
  lightingMood: LightingMood;
  canvasMode: CanvasMode;
  assetId: PaintableAssetId;
  assetRotationY: number;  // -180 .. 180 degrees turntable yaw
  assetAutoRotate: boolean;
  assetFinish: AssetSurfaceFinish;
  assetWireframe: boolean;
  exportSeal: boolean;     // Stamp SGX Icon emblem on PNG export
}

export interface PaintableAssetSpec {
  id: PaintableAssetId;
  label: string;
  shortLabel: string;
  accentHex: string;
  category: 'pillar' | 'brand' | 'custom';
}

export interface SwatchDef {
  id: string;
  name: string;
  hex: string;
  pillar?: string;
  group: 'sgx' | 'street';
}

export interface CapSpec {
  id: CapType;
  label: string;
  shortLabel: string;
  description: string;
  spreadMultiplier: number;
  densityMultiplier: number;
  nozzleColor: string;
  ringColor: string;
  filterFreq: number;
  filterQ: number;
  emissiveBoost?: boolean;
}

export interface StencilSpec {
  id: StencilType;
  label: string;
  shortLabel: string;
}

export interface WallSpec {
  id: WallPreset;
  label: string;
  shortLabel: string;
  sourceTag: 'PUERTO RICO' | 'PROCEDURAL' | 'POLY HAVEN' | 'SGX MCP' | 'AR';
}

export interface StageSpec {
  id: StagePreset;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export interface LightingSpec {
  id: LightingMood;
  label: string;
  shortLabel: string;
}

export interface SymmetrySpec {
  id: SymmetryMode;
  label: string;
  shortLabel: string;
}

export interface GestureActionSpec {
  id: GestureAction;
  label: string;
  shortLabel: string;
}

export interface RecordedDab {
  u: number;
  v: number;
  newStroke: boolean;
  pressureMod: number;
  settings: Pick<
    SpraySettings,
    | 'color'
    | 'capType'
    | 'size'
    | 'pressure'
    | 'scatter'
    | 'dripIntensity'
    | 'wallDistance'
    | 'stencil'
    | 'stencilAngle'
    | 'stencilScale'
    | 'stencilLocked'
    | 'stencilAnchorU'
    | 'stencilAnchorV'
    | 'customTagText'
    | 'symmetry'
  >;
}

/** Official Spatialgineers 6 Pillars in strict brand order (`sgx-pilares` MCP skill) */
export const SGX_PALETTE: SwatchDef[] = [
  { id: 'story', name: 'SGX.Story', hex: '#32527B', pillar: 'STORY', group: 'sgx' },
  { id: 'showcase', name: 'SGX.Showcase', hex: '#00DDFF', pillar: 'SHOWCASE', group: 'sgx' },
  { id: 'spark', name: 'SGX.Spark', hex: '#B87000', pillar: 'SPARK', group: 'sgx' },
  { id: 'stage', name: 'SGX.Stage', hex: '#FDCC0D', pillar: 'STAGE', group: 'sgx' },
  { id: 'system', name: 'SGX.System', hex: '#888888', pillar: 'SYSTEM', group: 'sgx' },
  { id: 'synthesize', name: 'SGX.Synthesize', hex: '#FFFFFF', pillar: 'SYNTH', group: 'sgx' },
];

export const STREET_PALETTE: SwatchDef[] = [
  { id: 'acid', name: 'Acid Volt', hex: '#D4FF00', group: 'street' },
  { id: 'crimson', name: 'Tag Red', hex: '#FF2A4B', group: 'street' },
  { id: 'signal', name: 'Signal Orange', hex: '#FF6A00', group: 'street' },
  { id: 'ultraviolet', name: 'Wild Violet', hex: '#A347FF', group: 'street' },
  { id: 'mint', name: 'Subway Mint', hex: '#00F5A0', group: 'street' },
  { id: 'chrome', name: 'Chrome', hex: '#DCE3EC', group: 'street' },
  { id: 'inkblack', name: 'Outline Black', hex: '#101012', group: 'street' },
];

export const ALL_SWATCHES: SwatchDef[] = [...SGX_PALETTE, ...STREET_PALETTE];

export const CAP_SPECS: Record<CapType, CapSpec> = {
  skinny: {
    id: 'skinny',
    label: 'Skinny Pro',
    shortLabel: 'SKINNY',
    description: 'Trazo fino para contornos y tags precisos',
    spreadMultiplier: 0.42,
    densityMultiplier: 1.55,
    nozzleColor: '#111111',
    ringColor: '#FDCC0D',
    filterFreq: 3800,
    filterQ: 2.2,
  },
  fat: {
    id: 'fat',
    label: 'NY Fat Cap',
    shortLabel: 'FAT',
    description: 'Relleno rápido con borde pulverizado clásico',
    spreadMultiplier: 1.25,
    densityMultiplier: 1.15,
    nozzleColor: '#FFFFFF',
    ringColor: '#FF2A4B',
    filterFreq: 1950,
    filterQ: 0.9,
  },
  flare: {
    id: 'flare',
    label: 'Ultra Flare',
    shortLabel: 'FLARE',
    description: 'Cono expansivo de alta presión para degradados',
    spreadMultiplier: 2.25,
    densityMultiplier: 0.72,
    nozzleColor: '#FDCC0D',
    ringColor: '#00DDFF',
    filterFreq: 1350,
    filterQ: 0.55,
  },
  calligraphy: {
    id: 'calligraphy',
    label: 'Chisel 45°',
    shortLabel: 'CHISEL',
    description: 'Boquilla biselada para handstyles y letras',
    spreadMultiplier: 1.05,
    densityMultiplier: 1.4,
    nozzleColor: '#00DDFF',
    ringColor: '#111111',
    filterFreq: 2800,
    filterQ: 1.6,
  },
  chrome: {
    id: 'chrome',
    label: 'Chrome Bomb',
    shortLabel: 'CHROME',
    description: 'Pigmento metálico de alta cobertura y brillo',
    spreadMultiplier: 1.45,
    densityMultiplier: 1.35,
    nozzleColor: '#DCE3EC',
    ringColor: '#32527B',
    filterFreq: 2300,
    filterQ: 1.1,
  },
  neon_uv: {
    id: 'neon_uv',
    label: 'Neón UV Glow',
    shortLabel: 'NEÓN UV',
    description: 'Pigmento luminiscente reactivo que brilla en modo Noche Neón',
    spreadMultiplier: 1.15,
    densityMultiplier: 1.3,
    nozzleColor: '#00DDFF',
    ringColor: '#FDCC0D',
    filterFreq: 3100,
    filterQ: 1.4,
    emissiveBoost: true,
  },
};

export const CAP_LIST: CapSpec[] = [
  CAP_SPECS.skinny,
  CAP_SPECS.fat,
  CAP_SPECS.flare,
  CAP_SPECS.calligraphy,
  CAP_SPECS.chrome,
  CAP_SPECS.neon_uv,
];

export const STENCIL_LIST: StencilSpec[] = [
  { id: 'none', label: 'Aerosol Libre', shortLabel: 'LIBRE' },
  { id: 'sgx_bolt', label: 'Rayo SGX', shortLabel: 'RAYO' },
  { id: 'sgx_gear', label: 'Engranaje SGX', shortLabel: 'GEAR' },
  { id: 'sgx_seal', label: 'Icono SGX', shortLabel: 'ICONO SGX' },
  { id: 'crown', label: 'Corona Street', shortLabel: 'CORONA' },
  { id: 'arrow', label: 'Flecha Wildstyle', shortLabel: 'FLECHA' },
  { id: 'target', label: 'Retícula HUD', shortLabel: 'MIRA' },
  { id: 'custom_tag', label: 'Tag de Texto', shortLabel: 'TAG TXT' },
];

export const WALL_LIST: WallSpec[] = [
  { id: 'pr_encalado', label: 'Encalado de San Juan', shortLabel: 'ENCALADO', sourceTag: 'PUERTO RICO' },
  { id: 'pr_roto', label: 'Encalado viejo', shortLabel: 'ENCALADO VIEJO', sourceTag: 'PUERTO RICO' },
  { id: 'pr_madera', label: 'Casa criolla', shortLabel: 'CASA CRIOLLA', sourceTag: 'PUERTO RICO' },
  { id: 'pr_zinc', label: 'Zinc pintado', shortLabel: 'ZINC', sourceTag: 'PUERTO RICO' },
  { id: 'pr_muralla', label: 'Muralla del Morro', shortLabel: 'MURALLA', sourceTag: 'PUERTO RICO' },
  { id: 'pr_adoquin', label: 'Adoquín azul', shortLabel: 'ADOQUÍN', sourceTag: 'PUERTO RICO' },
  { id: 'concrete', label: 'Hormigón Urbano', shortLabel: 'HORMIGÓN', sourceTag: 'PROCEDURAL' },
  { id: 'ph_brick', label: 'Ladrillo PBR (Poly Haven)', shortLabel: 'LADRILLO', sourceTag: 'POLY HAVEN' },
  { id: 'ph_shutter', label: 'Persiana Urbana (Poly Haven)', shortLabel: 'PERSIANA', sourceTag: 'POLY HAVEN' },
  { id: 'ph_cracked', label: 'Concreto Agrietado (Poly Haven)', shortLabel: 'AGRIETADO', sourceTag: 'POLY HAVEN' },
  { id: 'ph_container', label: 'Contenedor Carga (Poly Haven)', shortLabel: 'CONTENEDOR', sourceTag: 'POLY HAVEN' },
  { id: 'subway', label: 'Vagón Acero', shortLabel: 'VAGÓN', sourceTag: 'PROCEDURAL' },
  { id: 'sgx_circuit', label: 'Circuitos SGX (MCP)', shortLabel: 'CIRCUITOS', sourceTag: 'SGX MCP' },
  { id: 'sgx_pillars', label: '6 Pilares SGX (MCP)', shortLabel: '6 PILARES', sourceTag: 'SGX MCP' },
  { id: 'sgx_gears', label: 'Engranajes SGX (MCP)', shortLabel: 'ENGRANAJES', sourceTag: 'SGX MCP' },
  { id: 'sgx_holodeck', label: 'Retícula Holodeck (MCP)', shortLabel: 'HOLODECK', sourceTag: 'SGX MCP' },
  { id: 'sgx_energy_net', label: 'Red de Energía SGX (MCP)', shortLabel: 'RED ENERGÍA', sourceTag: 'SGX MCP' },
  { id: 'ar_live', label: 'AR Cámara Viva', shortLabel: 'AR VIVO', sourceTag: 'AR' },
];

export const PAINTABLE_ASSET_LIST: PaintableAssetSpec[] = [
  { id: 'story', label: 'Pilar SGX.Story', shortLabel: 'STORY', accentHex: '#5F86B4', category: 'pillar' },
  { id: 'showcase', label: 'Pilar SGX.Showcase', shortLabel: 'SHOWCASE', accentHex: '#00DDFF', category: 'pillar' },
  { id: 'spark', label: 'Pilar SGX.Spark', shortLabel: 'SPARK', accentHex: '#E0921B', category: 'pillar' },
  { id: 'stage', label: 'Pilar SGX.Stage', shortLabel: 'STAGE', accentHex: '#FDCC0D', category: 'pillar' },
  { id: 'system', label: 'Pilar SGX.System', shortLabel: 'SYSTEM', accentHex: '#A3A3A3', category: 'pillar' },
  { id: 'synthesize', label: 'Pilar SGX.Synthesize', shortLabel: 'SYNTH', accentHex: '#FFFFFF', category: 'pillar' },
  { id: 'sgx_icon', label: 'Emblema SGX Icon 3D', shortLabel: 'SGX ICON', accentHex: '#FDCC0D', category: 'brand' },
  { id: 'spray_can', label: 'Lata Aerosol 3D', shortLabel: 'LATA 3D', accentHex: '#FDCC0D', category: 'brand' },
];

export const STAGE_LIST: StageSpec[] = [
  { id: 'monte', label: 'El monte', shortLabel: 'EL MONTE', subtitle: 'La cordillera de noche, con bohío, plátanos y palmas reales' },
  { id: 'viejo_san_juan', label: 'Viejo San Juan', shortLabel: 'VIEJO SAN JUAN', subtitle: 'La garita, los balcones y el mar al fondo' },
  { id: 'batey', label: 'Solo el batey', shortLabel: 'BATEY', subtitle: 'El piso de hexágonos y nada más' },
  {
    id: 'guild_hall',
    label: 'SGX Guild Hall',
    shortLabel: 'GUILD HALL',
    subtitle: 'Núcleo 3D SGX Icon Fresnel, Domo Energético y Piso Reactivo',
  },
  {
    id: 'gallery',
    label: 'Galería SGX',
    shortLabel: 'GALERÍA',
    subtitle: 'Luminarias de estudio y caja de latas',
  },
  {
    id: 'subway_tunnel',
    label: 'Túnel Metro',
    shortLabel: 'TÚNEL METRO',
    subtitle: 'Bóveda subterránea, bordillo amarillo y tubos LED',
  },
  {
    id: 'rooftop_skyline',
    label: 'Azotea Skyline',
    shortLabel: 'AZOTEA',
    subtitle: 'Horizonte nocturno urbano con torres iluminadas',
  },
  {
    id: 'sgx_hangar',
    label: 'Hangar Summit',
    shortLabel: 'HANGAR SGX',
    subtitle: 'Pilonas titánicas SGX y pista energética',
  },
];

export const LIGHTING_LIST: LightingSpec[] = [
  { id: 'gallery', label: 'Galería Día', shortLabel: 'GALERÍA' },
  { id: 'night_neon', label: 'Noche Neón UV', shortLabel: 'NOCHE NEÓN' },
  { id: 'summit', label: 'Summit SGX', shortLabel: 'SUMMIT' },
];

export const SYMMETRY_LIST: SymmetrySpec[] = [
  { id: 'off', label: 'Sin Simetría', shortLabel: 'OFF' },
  { id: 'mirror_x', label: 'Espejo Horizontal', shortLabel: 'ESPEJO X' },
  { id: 'quad', label: 'Simetría 4X', shortLabel: 'QUAD 4X' },
];

export const GESTURE_ACTION_LIST: GestureActionSpec[] = [
  { id: 'next_color', label: 'Siguiente color', shortLabel: '+COLOR' },
  { id: 'prev_color', label: 'Color anterior', shortLabel: '-COLOR' },
  { id: 'next_cap', label: 'Cambiar boquilla (Cap)', shortLabel: '+BOQUILLA' },
  { id: 'cycle_size', label: 'Cambiar grosor (S/M/L/XL)', shortLabel: 'GROSOR' },
  { id: 'toggle_stencil_lock', label: 'Fijar / Soltar plantilla', shortLabel: 'FIJAR STENCIL' },
  { id: 'cycle_stencil', label: 'Cambiar plantilla', shortLabel: '+PLANTILLA' },
  { id: 'cycle_symmetry', label: 'Cambiar simetría', shortLabel: 'SIMETRÍA' },
  { id: 'cycle_lighting', label: 'Cambiar iluminación', shortLabel: 'LUZ' },
  { id: 'cycle_stage', label: 'Cambiar escenario 3D', shortLabel: 'ESCENARIO' },
  { id: 'shake_can', label: 'Agitar lata (Presión 100%)', shortLabel: 'AGITAR' },
  { id: 'undo', label: 'Deshacer trazo', shortLabel: 'DESHACER' },
  { id: 'none', label: 'Desactivado', shortLabel: 'OFF' },
];

export const DEFAULT_GESTURE_BINDINGS: GestureBindings = {
  middle: 'next_color',
  ring: 'next_cap',
  pinky: 'toggle_stencil_lock',
};

export const GESTURE_PRESETS: { id: string; label: string; bindings: GestureBindings }[] = [
  {
    id: 'artist',
    label: 'ARTISTA RÁPIDO',
    bindings: { middle: 'next_color', ring: 'next_cap', pinky: 'undo' },
  },
  {
    id: 'stencil',
    label: 'STENCIL PRO',
    bindings: { middle: 'next_color', ring: 'cycle_stencil', pinky: 'toggle_stencil_lock' },
  },
  {
    id: 'neon_fx',
    label: 'SHOWCASE FX',
    bindings: { middle: 'cycle_symmetry', ring: 'cycle_lighting', pinky: 'cycle_stage' },
  },
];

export const DEFAULT_SPRAY_SETTINGS: SpraySettings = {
  color: '#00DDFF',
  secondaryColor: '#FDCC0D',
  dualHandDifferentColor: true,
  twoHandMode: 'dual_spray',
  capType: 'fat',
  size: 1.0,
  pressure: 0.85,
  scatter: 1.0,
  dripIntensity: 0.9,
  wallDistance: 18,
  stencil: 'none',
  stencilAngle: 0,
  stencilScale: 1.0,
  stencilLocked: false,
  stencilAnchorU: 0.5,
  stencilAnchorV: 0.5,
  customTagText: 'SGX',
  symmetry: 'off',
  wallPreset: 'pr_encalado',
  stagePreset: 'monte',
  lightingMood: 'summit',
  canvasMode: 'asset3d',
  assetId: 'a:careta-vejigante',
  assetRotationY: 0,
  assetAutoRotate: false,
  assetFinish: 'original',
  assetWireframe: false,
  exportSeal: true,
};

export const ACCIONES = ['undo', 'redo', 'clear', 'shake', 'export', 'toggle_ar', 'replay', 'load_demo', 'toggle_stencil_lock', 'center_stencil', 'reset_view'] as const;
export type Accion = (typeof ACCIONES)[number];

export type PeerMessage =
  | { type: 'state'; state: Partial<SpraySettings> }
  | { type: 'role'; role: PhoneRole }
  | { type: 'calibrate'; alpha: number; beta: number; gamma: number }
  | {
      type: 'imu';
      alpha: number;
      beta: number;
      gamma: number;
      isSpraying: boolean;
      pressureMod?: number;
    }
  /** El dedo en el teléfono, de −1 a 1 en la vista. */
  | { type: 'pad'; x: number; y: number; isSpraying: boolean }
  | { type: 'action'; action: Accion }
  | {
      type: 'host_sync';
      state: SpraySettings;
      activeInput: InputSource;
      strokeCount: number;
      canPressure: number;
      replaying: boolean;
      manos: boolean;
    };
