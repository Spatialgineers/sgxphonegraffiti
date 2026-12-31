import * as THREE from 'three';
import { StencilType, WallPreset } from '../types/graffiti';
import { drawSgxSealBadge, traceSgxSealGearPath } from './sgxSealRenderer';

export interface WallTextureSet {
  albedo: THREE.Texture;
  bump: THREE.Texture | null;
  normal: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  roughness: number;
  metalness: number;
  tintHex?: string;
}

interface ExternalWallSource {
  /** Normal en x, normal en y y relieve, uno debajo del otro. */
  planosUrl?: string;
  albedoUrl: string;
  normalUrl?: string;
  bumpUrl?: string;
  roughnessUrl?: string;
  repeatX: number;
  repeatY: number;
  roughness: number;
  metalness: number;
  tintHex?: string;
}

/** Los materiales de Puerto Rico de SGX Tile Lab: color, aspereza, y un tercer dibujo con la normal y el relieve en grises. */
const MATERIAL_PR = 'https://cdn.spatialgineers.com/Apps/sgxstory/texturas/materiales/1024';
const pr = (id: string, metros: number, roughness: number, tintHex?: string): ExternalWallSource => ({
  albedoUrl: `${MATERIAL_PR}/${id}_c.webp`,
  planosUrl: `${MATERIAL_PR}/${id}_p.webp`,
  roughnessUrl: `${MATERIAL_PR}/${id}_r.webp`,
  repeatX: 28 / metros,
  repeatY: 14 / metros,
  roughness,
  metalness: 0.04,
  tintHex,
});

const EXTERNAL_WALL_SOURCES: Partial<Record<WallPreset, ExternalWallSource>> = {
  pr_encalado: pr('encalado', 14, 0.92, '#f0a99c'),
  pr_roto: pr('encalado-roto', 14, 0.94, '#e9bd6a'),
  pr_madera: pr('madera-pintada', 9.33, 0.8, '#8fc7b4'),
  pr_zinc: pr('zinc-pintado', 9.33, 0.6, '#9cc4dc'),
  pr_muralla: pr('muralla', 9.33, 0.95),
  pr_adoquin: pr('adoquin', 4.67, 0.7),
  // Real Poly Haven 1k CC0 PBR Textures (CORS-enabled dl.polyhaven.org)
  ph_brick: {
    albedoUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brick_wall_001/brick_wall_001_diffuse_1k.jpg',
    normalUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brick_wall_001/brick_wall_001_nor_gl_1k.jpg',
    roughnessUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brick_wall_001/brick_wall_001_rough_1k.jpg',
    repeatX: 4,
    repeatY: 2,
    roughness: 0.92,
    metalness: 0.04,
  },
  ph_shutter: {
    albedoUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_diff_1k.jpg',
    normalUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_nor_gl_1k.jpg',
    roughnessUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_rough_1k.jpg',
    repeatX: 3,
    repeatY: 1.5,
    roughness: 0.56,
    metalness: 0.48,
  },
  ph_cracked: {
    albedoUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cracked_concrete_wall/cracked_concrete_wall_diff_1k.jpg',
    normalUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cracked_concrete_wall/cracked_concrete_wall_nor_gl_1k.jpg',
    roughnessUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cracked_concrete_wall/cracked_concrete_wall_rough_1k.jpg',
    repeatX: 4,
    repeatY: 2,
    roughness: 0.9,
    metalness: 0.05,
  },
  ph_container: {
    albedoUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/container_side/container_side_diff_1k.jpg',
    normalUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/container_side/container_side_nor_gl_1k.jpg',
    roughnessUrl: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/container_side/container_side_rough_1k.jpg',
    repeatX: 2.5,
    repeatY: 1.25,
    roughness: 0.62,
    metalness: 0.55,
  },
  // Official Spatialgineers SGX MCP Textures (bundled same-origin from summit.spatialgineers.com/mcp)
  sgx_circuit: {
    albedoUrl: `${import.meta.env.BASE_URL}textures/sgx/circuito-futurista.png`,
    bumpUrl: `${import.meta.env.BASE_URL}textures/sgx/etch-circuito.png`,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.42,
    metalness: 0.62,
    tintHex: '#d8eeff',
  },
  sgx_pillars: {
    albedoUrl: `${import.meta.env.BASE_URL}textures/sgx/los-seis-pilares.png`,
    bumpUrl: `${import.meta.env.BASE_URL}textures/sgx/etch-escudo-hex.png`,
    repeatX: 2,
    repeatY: 1,
    roughness: 0.52,
    metalness: 0.45,
    tintHex: '#f4f7fb',
  },
  sgx_gears: {
    albedoUrl: `${import.meta.env.BASE_URL}textures/sgx/engranajes-sgx.png`,
    bumpUrl: `${import.meta.env.BASE_URL}textures/sgx/etch-engranajes.png`,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.4,
    metalness: 0.66,
    tintHex: '#e6ecf5',
  },
  sgx_holodeck: {
    albedoUrl: `${import.meta.env.BASE_URL}textures/sgx/reticula-holodeck.png`,
    bumpUrl: `${import.meta.env.BASE_URL}textures/sgx/etch-escudo-hex.png`,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.36,
    metalness: 0.58,
    tintHex: '#dff8ff',
  },
  sgx_energy_net: {
    albedoUrl: `${import.meta.env.BASE_URL}textures/sgx/red-de-energia-sgx.png`,
    bumpUrl: `${import.meta.env.BASE_URL}textures/sgx/etch-circuito.png`,
    repeatX: 4,
    repeatY: 2,
    roughness: 0.38,
    metalness: 0.64,
    tintHex: '#f5f0dc',
  },
};

function createOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTiledTexture(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean
) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
}

/**
 * Generates an instant procedural architectural wall texture set (also acts as zero-flash fallback
 * while Poly Haven PBR or SGX MCP textures stream in).
 */
export function createWallTextureSet(preset: WallPreset, maxAnisotropy: number): WallTextureSet {
  const W = 1024;
  const H = 512;
  const [albedoCanvas, ctx] = createOffscreen(W, H);
  const [bumpCanvas, bctx] = createOffscreen(W, H);

  if (preset === 'ph_brick') {
    ctx.fillStyle = '#23201e';
    ctx.fillRect(0, 0, W, H);
    bctx.fillStyle = '#242424';
    bctx.fillRect(0, 0, W, H);
    const brickH = 28;
    const brickW = 74;
    const mortar = 4;
    const rows = Math.ceil(H / brickH);
    const cols = Math.ceil(W / brickW) + 1;
    for (let r = 0; r < rows; r++) {
      const offsetX = r % 2 === 0 ? 0 : -brickW / 2;
      for (let c = 0; c < cols; c++) {
        const x = c * brickW + offsetX;
        const y = r * brickH;
        const tone = Math.random();
        const red = Math.floor(82 + tone * 44);
        const grn = Math.floor(34 + tone * 22);
        const blu = Math.floor(26 + tone * 14);
        ctx.fillStyle = `rgb(${red},${grn},${blu})`;
        ctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, brickH - mortar);
        bctx.fillStyle = `rgb(${165 + Math.floor(tone * 45)},${165 + Math.floor(tone * 45)},${165 + Math.floor(tone * 45)})`;
        bctx.fillRect(x + mortar / 2, y + mortar / 2, brickW - mortar, brickH - mortar);
      }
    }
  } else if (preset === 'subway' || preset === 'ph_shutter' || preset === 'ph_container') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#5a6370');
    grad.addColorStop(0.5, '#3b424d');
    grad.addColorStop(1, '#262b33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, W, H);

    // Corrugated steel ribs
    const isVertical = preset === 'ph_container';
    if (isVertical) {
      for (let x = 0; x < W; x += 24) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, 0, 8, H);
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(x + 8, 0, 8, H);
      }
    } else {
      for (let y = 24; y < H - 24; y += 16) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(0, y, W, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y + 3, W, 3);
        bctx.fillStyle = '#c8c8c8';
        bctx.fillRect(0, y, W, 3);
      }
    }
    if (preset === 'subway') {
      ctx.fillStyle = '#FDCC0D';
      ctx.fillRect(0, H * 0.48, W, 12);
      ctx.fillStyle = '#32527B';
      ctx.fillRect(0, H * 0.48 + 12, W, 8);
    }
  } else if (
    preset === 'sgx_circuit' ||
    preset === 'sgx_pillars' ||
    preset === 'sgx_gears' ||
    preset === 'sgx_holodeck' ||
    preset === 'sgx_energy_net'
  ) {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, W, H);
    bctx.fillStyle = '#404040';
    bctx.fillRect(0, 0, W, H);
    const step = 32;
    ctx.strokeStyle = 'rgba(50, 82, 123, 0.45)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 221, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, W - 40, H - 40);
  } else {
    // Architectural Concrete / Cracked Concrete base
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, '#3a3d44');
    baseGrad.addColorStop(0.55, '#2e3137');
    baseGrad.addColorStop(1, '#202227');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 380; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      const r = 12 + Math.random() * 72;
      const light = Math.random() > 0.5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, light ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.048)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      bctx.fillStyle = light ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      bctx.beginPath();
      bctx.arc(x, y, r * 0.4, 0, Math.PI * 2);
      bctx.fill();
    }

    const cols = 4;
    const rows = 2;
    ctx.strokeStyle = 'rgba(10,12,14,0.62)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = '#202020';
    bctx.lineWidth = 3;
    for (let c = 1; c < cols; c++) {
      const x = (W / cols) * c;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, H); bctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = (H / rows) * r;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }

    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const px = (W / cols) * c;
        const py = (H / rows) * r;
        const pw = W / cols;
        const ph = H / rows;
        const holes = [
          [px + pw * 0.22, py + ph * 0.28],
          [px + pw * 0.78, py + ph * 0.28],
          [px + pw * 0.22, py + ph * 0.72],
          [px + pw * 0.78, py + ph * 0.72],
        ];
        for (const [hx, hy] of holes) {
          ctx.fillStyle = 'rgba(12,13,15,0.65)';
          ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.stroke();
          bctx.fillStyle = '#181818';
          bctx.beginPath(); bctx.arc(hx, hy, 5, 0, Math.PI * 2); bctx.fill();
        }
      }
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  const isMetal = preset === 'subway' || preset === 'ph_shutter' || preset === 'ph_container';
  const isSgx =
    preset === 'sgx_circuit' ||
    preset === 'sgx_pillars' ||
    preset === 'sgx_gears' ||
    preset === 'sgx_holodeck' ||
    preset === 'sgx_energy_net';

  return {
    albedo,
    bump,
    normal: null,
    roughnessMap: null,
    roughness: isMetal ? 0.45 : isSgx ? 0.5 : 0.88,
    metalness: isMetal ? 0.6 : isSgx ? 0.5 : 0.06,
  };
}

const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');

function loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Composites an official SGX MCP RGBA pattern PNG onto a brushed dark architectural titanium wall canvas
 * so transparent regions show crisp metallic SGX panels instead of raw black/white opaque alpha.
 */
function buildCompositedSgxWallTexture(
  img: HTMLImageElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  accentHex: string
): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const [c, ctx] = createOffscreen(W, H);

  // Brushed dark SGX metallic gradient base
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#101828');
  grad.addColorStop(0.5, '#0b111d');
  grad.addColorStop(1, '#121b2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal brushed-metal grain
  for (let y = 0; y < H; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, W, 1);
  }

  // Tile official SGX MCP texture cleanly across the wall
  const tileW = W / repeatX;
  const tileH = H / repeatY;
  ctx.save();
  ctx.globalAlpha = 0.92;
  for (let rx = 0; rx < repeatX; rx++) {
    for (let ry = 0; ry < repeatY; ry++) {
      ctx.drawImage(img, rx * tileW, ry * tileH, tileW, tileH);
    }
  }
  ctx.restore();

  // Architectural SGX panel seam lines + subtle accent glow border
  ctx.strokeStyle = 'rgba(50, 82, 123, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo((W / 4) * i, 0);
    ctx.lineTo((W / 4) * i, H);
    ctx.stroke();
  }
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Arma el mapa de normales con los dos primeros grises. */
async function normalDePlanos(src: ExternalWallSource, aniso: number): Promise<THREE.Texture | null> {
  const img = await loadHtmlImage(src.planosUrl!);
  if (!img) return null;
  const w = img.naturalWidth;
  const h = Math.floor(img.naturalHeight / 3);
  const [c, ctx] = createOffscreen(w, h * 2);
  ctx.drawImage(img, 0, 0);
  const g = ctx.getImageData(0, 0, w, h * 2).data;
  const n = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const x = g[i * 4];
    const y = g[(i + w * h) * 4];
    n.data[i * 4] = x;
    n.data[i * 4 + 1] = y;
    n.data[i * 4 + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - (x / 127.5 - 1) ** 2 - (y / 127.5 - 1) ** 2));
    n.data[i * 4 + 3] = 255;
  }
  c.height = h;
  ctx.putImageData(n, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  configureTiledTexture(tex, src.repeatX, src.repeatY, aniso, false);
  return tex;
}

/**
 * Asynchronously upgrades a WallTextureSet with real Poly Haven 1k PBR maps
 * or official Spatialgineers SGX MCP circuit/pillar/gear textures.
 */
export function loadExternalWallTextureSet(
  preset: WallPreset,
  maxAnisotropy: number,
  onReady: (set: WallTextureSet) => void
) {
  const src = EXTERNAL_WALL_SOURCES[preset];
  if (!src) return;

  const isSgxLocal =
    preset === 'sgx_circuit' ||
    preset === 'sgx_pillars' ||
    preset === 'sgx_gears' ||
    preset === 'sgx_holodeck' ||
    preset === 'sgx_energy_net';

  const loadTex = (url: string, isColor: boolean): Promise<THREE.Texture | null> =>
    new Promise((resolve) => {
      textureLoader.load(
        url,
        (tex) => {
          configureTiledTexture(tex, src.repeatX, src.repeatY, maxAnisotropy, isColor);
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });

  if (isSgxLocal) {
    Promise.all([
      loadHtmlImage(src.albedoUrl),
      src.bumpUrl ? loadTex(src.bumpUrl, false) : Promise.resolve(null),
    ]).then(([img, bump]) => {
      if (!img) return;
      const accent =
        preset === 'sgx_circuit' || preset === 'sgx_holodeck'
          ? '#00DDFF'
          : preset === 'sgx_pillars' || preset === 'sgx_energy_net'
          ? '#FDCC0D'
          : '#32527B';
      const albedo = buildCompositedSgxWallTexture(
        img,
        src.repeatX,
        src.repeatY,
        maxAnisotropy,
        accent
      );
      onReady({
        albedo,
        normal: null,
        bump,
        roughnessMap: null,
        roughness: src.roughness,
        metalness: src.metalness,
        tintHex: '#ffffff',
      });
    });
    return;
  }

  Promise.all([
    loadTex(src.albedoUrl, true),
    src.planosUrl ? normalDePlanos(src, maxAnisotropy) : src.normalUrl ? loadTex(src.normalUrl, false) : Promise.resolve(null),
    src.bumpUrl ? loadTex(src.bumpUrl, false) : Promise.resolve(null),
    src.roughnessUrl ? loadTex(src.roughnessUrl, false) : Promise.resolve(null),
  ]).then(([albedo, normal, bump, roughnessMap]) => {
    if (!albedo) return;
    onReady({
      albedo,
      normal,
      bump,
      roughnessMap,
      roughness: src.roughness,
      metalness: src.metalness,
      tintHex: src.tintHex,
    });
  });
}

/**
 * Generates a soft multi-droplet aerosol sprite texture for the 3D spray mist plume.
 */
export function createSpraySpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createOffscreen(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.48)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.pow(Math.random(), 0.7) * 52;
    const r = 0.8 + Math.random() * 2.8;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.55})`;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Traces a stencil clipping path centered at local origin (0, 0) so callers can translate & rotate freely.
 */
export function traceLocalStencilPath(
  ctx: CanvasRenderingContext2D,
  stencil: StencilType,
  radius: number
) {
  ctx.beginPath();

  if (stencil === 'sgx_bolt') {
    const pts: [number, number][] = [
      [0.12, -1.0],
      [-0.58, 0.08],
      [-0.06, 0.08],
      [-0.24, 1.0],
      [0.62, -0.14],
      [0.08, -0.14],
    ];
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * radius, py * radius);
      else ctx.lineTo(px * radius, py * radius);
    });
    ctx.closePath();
  } else if (stencil === 'sgx_gear') {
    const teeth = 8;
    const outerR = radius;
    const innerR = radius * 0.76;
    for (let i = 0; i < teeth * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a0 = (i / (teeth * 2)) * Math.PI * 2;
      const a1 = ((i + 0.7) / (teeth * 2)) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      else ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
      ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
    }
    ctx.closePath();
    ctx.moveTo(radius * 0.34, 0);
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2, true);
  } else if (stencil === 'crown') {
    const pts: [number, number][] = [
      [-0.88, 0.56],
      [-0.95, -0.45],
      [-0.42, 0.05],
      [0.0, -0.78],
      [0.42, 0.05],
      [0.95, -0.45],
      [0.88, 0.56],
    ];
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * radius, py * radius);
      else ctx.lineTo(px * radius, py * radius);
    });
    ctx.closePath();
  } else if (stencil === 'arrow') {
    const pts: [number, number][] = [
      [-0.95, -0.22],
      [0.18, -0.22],
      [0.05, -0.68],
      [0.98, 0.0],
      [0.05, 0.68],
      [0.18, 0.22],
      [-0.95, 0.22],
    ];
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * radius, py * radius);
      else ctx.lineTo(px * radius, py * radius);
    });
    ctx.closePath();
  } else if (stencil === 'sgx_seal') {
    traceSgxSealGearPath(ctx, radius, 8);
  } else if (stencil === 'target') {
    ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2, false);
    ctx.moveTo(radius * 0.68, 0);
    ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2, true);
    const bw = radius * 0.12;
    ctx.rect(-radius, -bw / 2, radius * 0.55, bw);
    ctx.rect(radius * 0.45, -bw / 2, radius * 0.55, bw);
    ctx.rect(-bw / 2, -radius, bw, radius * 0.55);
    ctx.rect(-bw / 2, radius * 0.45, bw, radius * 0.55);
  }
}

/**
 * Generates a translucent HUD projection texture for the active stencil (including custom tag text!).
 * - Unlocked: Cyan (#00DDFF) dashed guide moving with aim
 * - Locked (FIJADO): Solid SGX Yellow (#FDCC0D) frame
 */
export function renderStencilPreviewCanvas(
  canvas: HTMLCanvasElement,
  stencil: StencilType,
  customTagText: string,
  locked = false
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (stencil === 'none') return;

  const primaryStroke = locked ? 'rgba(253, 204, 13, 0.96)' : 'rgba(0, 221, 255, 0.92)';
  const primaryFill = locked ? 'rgba(253, 204, 13, 0.16)' : 'rgba(0, 221, 255, 0.14)';
  const frameStroke = locked ? 'rgba(253, 204, 13, 0.72)' : 'rgba(0, 221, 255, 0.45)';

  ctx.save();
  ctx.translate(w / 2, h / 2);

  // Outer HUD stencil card guide frame
  ctx.strokeStyle = frameStroke;
  ctx.lineWidth = locked ? 3 : 2;
  if (!locked) ctx.setLineDash([8, 6]);
  ctx.strokeRect(-w * 0.46, -h * 0.46, w * 0.92, h * 0.92);
  ctx.setLineDash([]);

  // Corner L-brackets
  const bx = w * 0.46;
  const by = h * 0.46;
  const bl = 22;
  ctx.strokeStyle = locked ? '#FDCC0D' : '#00DDFF';
  ctx.lineWidth = locked ? 4 : 3;
  ctx.beginPath();
  ctx.moveTo(-bx, -by + bl); ctx.lineTo(-bx, -by); ctx.lineTo(-bx + bl, -by);
  ctx.moveTo(bx - bl, -by); ctx.lineTo(bx, -by); ctx.lineTo(bx, -by + bl);
  ctx.moveTo(-bx, by - bl); ctx.lineTo(-bx, by); ctx.lineTo(-bx + bl, by);
  ctx.moveTo(bx - bl, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by - bl);
  ctx.stroke();

  if (stencil === 'custom_tag') {
    const label = (customTagText || 'SGX').trim().slice(0, 10).toUpperCase() || 'SGX';
    ctx.font = '700 100px "SGX Volt Title", Orbitron, sans-serif';
    ctx.font = `700 ${Math.min(150, (72 * w) / ctx.measureText(label).width)}px "SGX Volt Title", Orbitron, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = primaryFill;
    ctx.fillText(label, 0, 0);
    ctx.strokeStyle = primaryStroke;
    ctx.lineWidth = 3;
    ctx.strokeText(label, 0, 0);
  } else if (stencil === 'sgx_seal') {
    drawSgxSealBadge(
      ctx,
      0,
      0,
      Math.min(w, h) * 0.39,
      {
        ringColor: primaryStroke,
        accentColor: locked ? '#FDCC0D' : '#00DDFF',
        textColor: primaryStroke,
      },
      ''
    );
  } else {
    traceLocalStencilPath(ctx, stencil, w * 0.36);
    ctx.fillStyle = primaryFill;
    ctx.fill('evenodd');
    ctx.strokeStyle = primaryStroke;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.restore();
}
