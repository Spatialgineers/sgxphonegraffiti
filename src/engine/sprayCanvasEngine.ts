import * as THREE from 'three';
import {
  CapType,
  RecordedDab,
  SpraySettings,
  StencilType,
  SymmetryMode,
} from '../types/graffiti';
import {
  computeNeonColorPalette,
  computeNozzlePhysics,
  computeSymmetryPoints,
  hexToRgba,
  resolveStencilCenter,
} from './sprayMath';
import { traceLocalStencilPath } from './wallTextures';
import { drawSgxSealBadge } from './sgxSealRenderer';

interface ActiveDrip {
  x: number;
  y: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  emissive: boolean;
}

interface HistorySnapshot {
  albedo: ImageData;
  emissive: ImageData;
  recordedCount: number;
}

/**
 * High-Resolution (2048x1024) Dual-Layer Aerosol Surface Engine
 * - Albedo layer: full-color atomized spray paint, cap physics, stencils, symmetry & gravity drips
 * - Emissive UV layer: glowing blacklight-reactive pigment for NEON UV strokes in Night Neon mode
 * - Records compact vector spray dabs for live cinematic Timelapse Replay!
 */
export class SprayCanvasEngine {
  public readonly width = 2048;
  public readonly height = 1024;
  public readonly canvas: HTMLCanvasElement;
  public readonly emissiveCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  public readonly emissiveTexture: THREE.CanvasTexture;

  private ctx: CanvasRenderingContext2D;
  private ectx: CanvasRenderingContext2D;
  private tagBufferCanvas: HTMLCanvasElement;
  private tagBufferCtx: CanvasRenderingContext2D;

  private drips: ActiveDrip[] = [];
  private undoStack: HistorySnapshot[] = [];
  private redoStack: HistorySnapshot[] = [];
  private readonly maxHistory = 16;

  private recordedDabs: RecordedDab[] = [];
  private lastUByChannel: [number | null, number | null] = [null, null];
  private lastVByChannel: [number | null, number | null] = [null, null];
  private dwellByChannel: [number, number] = [0, 0];
  private isDirty = false;
  private isEmissiveDirty = false;
  private strokeCount = 0;

  private strokeStencilAnchorU: [number | null, number | null] = [null, null];
  private strokeStencilAnchorV: [number | null, number | null] = [null, null];

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;

    this.emissiveCanvas = document.createElement('canvas');
    this.emissiveCanvas.width = this.width;
    this.emissiveCanvas.height = this.height;
    this.ectx = this.emissiveCanvas.getContext('2d', { willReadFrequently: true })!;

    // Reusable offscreen buffer for Custom Text Tag stencil masking
    this.tagBufferCanvas = document.createElement('canvas');
    this.tagBufferCanvas.width = 640;
    this.tagBufferCanvas.height = 320;
    this.tagBufferCtx = this.tagBufferCanvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;

    this.emissiveTexture = new THREE.CanvasTexture(this.emissiveCanvas);
    this.emissiveTexture.colorSpace = THREE.SRGBColorSpace;
    this.emissiveTexture.anisotropy = maxAnisotropy;
    this.emissiveTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.emissiveTexture.magFilter = THREE.LinearFilter;
    this.emissiveTexture.needsUpdate = true;
  }

  public getStrokeCount(): number {
    return this.strokeCount;
  }

  public getRecordedDabs(): RecordedDab[] {
    return this.recordedDabs;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public beginStroke(
    u: number,
    v: number,
    stencil: StencilType,
    recordHistory = true,
    channel: 0 | 1 = 0
  ) {
    if (recordHistory) {
      this.pushUndoSnapshot();
      this.redoStack = [];
    }
    this.lastUByChannel[channel] = u;
    this.lastVByChannel[channel] = v;
    this.dwellByChannel[channel] = 0;
    this.strokeCount += 1;

    if (stencil !== 'none') {
      this.strokeStencilAnchorU[channel] = u;
      this.strokeStencilAnchorV[channel] = v;
    } else {
      this.strokeStencilAnchorU[channel] = null;
      this.strokeStencilAnchorV[channel] = null;
    }
  }

  public endStroke(channel?: 0 | 1) {
    if (channel === undefined) {
      this.lastUByChannel = [null, null];
      this.lastVByChannel = [null, null];
      this.dwellByChannel = [0, 0];
      this.strokeStencilAnchorU = [null, null];
      this.strokeStencilAnchorV = [null, null];
      return;
    }
    this.lastUByChannel[channel] = null;
    this.lastVByChannel[channel] = null;
    this.dwellByChannel[channel] = 0;
    this.strokeStencilAnchorU[channel] = null;
    this.strokeStencilAnchorV[channel] = null;
  }

  /**
   * Deposits an aerosol spray segment from previous UV to current UV across all active symmetry mirrors.
   * Supports channel 0 (primary hand/mouse/phone) and channel 1 (2nd AR hand) simultaneously.
   */
  public spraySegment(
    u: number,
    v: number,
    settings: SpraySettings,
    pressureMod = 1.0,
    canPressure = 1.0,
    record = true,
    isFirstInStroke = false,
    channel: 0 | 1 = 0
  ) {
    if (record && this.recordedDabs.length < 4500) {
      this.recordedDabs.push({
        u,
        v,
        newStroke: isFirstInStroke,
        pressureMod,
        settings: {
          color: settings.color,
          capType: settings.capType,
          size: settings.size,
          pressure: settings.pressure,
          scatter: settings.scatter,
          dripIntensity: settings.dripIntensity,
          wallDistance: settings.wallDistance,
          stencil: settings.stencil,
          stencilAngle: settings.stencilAngle,
          stencilScale: settings.stencilScale,
          stencilLocked: settings.stencilLocked,
          stencilAnchorU: settings.stencilAnchorU,
          stencilAnchorV: settings.stencilAnchorV,
          customTagText: settings.customTagText,
          symmetry: settings.symmetry,
        },
      });
    }

    const isAsset3d = settings.canvasMode === 'asset3d';
    let prevU = this.lastUByChannel[channel] !== null ? this.lastUByChannel[channel]! : u;
    let prevV = this.lastVByChannel[channel] !== null ? this.lastVByChannel[channel]! : v;
    if (
      isAsset3d &&
      ((prevU < 0.5) !== (u < 0.5) || Math.hypot(u - prevU, v - prevV) > 0.16)
    ) {
      prevU = u;
      prevV = v;
    }
    const symPrev = computeSymmetryPoints(prevU, prevV, settings.symmetry, isAsset3d);
    const symCurr = computeSymmetryPoints(u, v, settings.symmetry, isAsset3d);

    // If stencil is locked on the wall/asset, always clip around its pinned anchor!
    const anchorCenter = settings.stencilLocked
      ? resolveStencilCenter(u, v, settings)
      : this.strokeStencilAnchorU[channel] !== null && this.strokeStencilAnchorV[channel] !== null
      ? { u: this.strokeStencilAnchorU[channel]!, v: this.strokeStencilAnchorV[channel]! }
      : { u, v };
    const symAnchors = computeSymmetryPoints(anchorCenter.u, anchorCenter.v, settings.symmetry, isAsset3d);

    const physics = computeNozzlePhysics(settings, pressureMod, canPressure);
    const dxPrimary = (u - prevU) * this.width;
    const dyPrimary = ((1 - v) - (1 - prevV)) * this.height;
    const primaryDist = Math.hypot(dxPrimary, dyPrimary);

    if (primaryDist < 6) {
      this.dwellByChannel[channel] += 0.14 * physics.effectivePressure * (0.4 + settings.dripIntensity);
    } else {
      this.dwellByChannel[channel] = Math.max(0, this.dwellByChannel[channel] - 0.04);
    }

    const spawnDrip =
      settings.dripIntensity > 0.05 &&
      settings.stencil === 'none' &&
      (this.dwellByChannel[channel] > 0.44 ||
        (physics.effectivePressure > 0.78 && Math.random() < 0.055 * settings.dripIntensity));

    for (let m = 0; m < symCurr.length; m++) {
      const x1 = symPrev[m].u * this.width;
      const y1 = (1 - symPrev[m].v) * this.height;
      const x2 = symCurr[m].u * this.width;
      const y2 = (1 - symCurr[m].v) * this.height;
      const ax = symAnchors[m].u * this.width;
      const ay = (1 - symAnchors[m].v) * this.height;

      const mirrorFlipX = m === 1 || m === 3;
      const effectiveAngleDeg = mirrorFlipX ? -settings.stencilAngle : settings.stencilAngle;

      this.paintSegmentOnTarget(
        this.ctx,
        x1,
        y1,
        x2,
        y2,
        ax,
        ay,
        effectiveAngleDeg,
        settings,
        physics,
        false
      );

      if (physics.isEmissive) {
        this.paintSegmentOnTarget(
          this.ectx,
          x1,
          y1,
          x2,
          y2,
          ax,
          ay,
          effectiveAngleDeg,
          settings,
          physics,
          true
        );
        this.isEmissiveDirty = true;
      }

      if (spawnDrip && this.drips.length < 44) {
        const dripOffset = (Math.random() - 0.5) * physics.baseRadiusPx * 0.6;
        this.drips.push({
          x: x2 + dripOffset,
          y: y2 + physics.baseRadiusPx * 0.18,
          vy: 28 + Math.random() * 52 * settings.dripIntensity,
          radius: Math.max(2.2, Math.min(7.5, physics.baseRadiusPx * 0.14 * (0.6 + Math.random() * 0.6))),
          life: 0,
          maxLife: 0.7 + Math.random() * 1.9 * settings.dripIntensity,
          color: settings.color,
          alpha: Math.min(0.95, 0.55 + physics.effectivePressure * 0.4),
          emissive: physics.isEmissive,
        });
      }
    }

    if (spawnDrip) {
      this.dwellByChannel[channel] *= 0.45;
    }

    this.lastUByChannel[channel] = u;
    this.lastVByChannel[channel] = v;
    this.isDirty = true;
  }

  private paintSegmentOnTarget(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    anchorX: number,
    anchorY: number,
    angleDeg: number,
    settings: SpraySettings,
    physics: ReturnType<typeof computeNozzlePhysics>,
    isEmissivePass: boolean
  ) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.min(48, Math.ceil(dist / physics.stepSpacingPx)));

    if (settings.stencil === 'custom_tag' || settings.stencil === 'sgx_seal') {
      this.paintBufferedMaskStencil(
        ctx,
        x2,
        y2,
        anchorX,
        anchorY,
        angleDeg,
        settings,
        physics,
        isEmissivePass
      );
      return;
    }

    ctx.save();
    const scaleFactor = (settings.stencilScale || 1.0) * (0.65 + settings.size * 0.45);
    if (settings.stencil !== 'none') {
      const stencilR = 132 * scaleFactor;
      ctx.translate(anchorX, anchorY);
      ctx.rotate((angleDeg * Math.PI) / 180);
      traceLocalStencilPath(ctx, settings.stencil, stencilR);
      ctx.clip('evenodd');
      ctx.rotate((-angleDeg * Math.PI) / 180);
      ctx.translate(-anchorX, -anchorY);
    }

    for (let s = 0; s < steps; s++) {
      const t = steps === 1 ? 1 : s / (steps - 1);
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      this.depositAerosolDab(ctx, px, py, settings, physics, isEmissivePass);
    }
    ctx.restore();
  }

  /**
   * Masks real-time aerosol spray atomization through custom graffiti text OR the official SGX LLC Seal stencil!
   */
  private paintBufferedMaskStencil(
    targetCtx: CanvasRenderingContext2D,
    x: number,
    y: number,
    anchorX: number,
    anchorY: number,
    angleDeg: number,
    settings: SpraySettings,
    physics: ReturnType<typeof computeNozzlePhysics>,
    isEmissivePass: boolean
  ) {
    const bw = this.tagBufferCanvas.width;
    const bh = this.tagBufferCanvas.height;
    const bctx = this.tagBufferCtx;
    const scale = (settings.stencilScale || 1.0) * (0.65 + settings.size * 0.45);
    const drawW = bw * scale;
    const drawH = bh * scale;
    const rad = (angleDeg * Math.PI) / 180;

    // Transform wall hit point into stencil-local buffer coordinates
    const relX = x - anchorX;
    const relY = y - anchorY;
    const cos = Math.cos(-rad);
    const sin = Math.sin(-rad);
    const localX = (relX * cos - relY * sin) / scale + bw / 2;
    const localY = (relX * sin + relY * cos) / scale + bh / 2;

    bctx.clearRect(0, 0, bw, bh);
    bctx.save();
    bctx.globalCompositeOperation = 'source-over';
    this.depositAerosolDab(bctx, localX, localY, settings, physics, isEmissivePass);

    bctx.globalCompositeOperation = 'destination-in';
    if (settings.stencil === 'sgx_seal') {
      drawSgxSealBadge(
        bctx,
        bw / 2,
        bh / 2,
        Math.min(bw, bh) * 0.44,
        {
          ringColor: '#FFFFFF',
          accentColor: '#FFFFFF',
          textColor: '#FFFFFF',
        },
        ''
      );
    } else {
      const label = (settings.customTagText || 'SGX').trim().slice(0, 10).toUpperCase() || 'SGX';
      const fontSize = Math.min(180, Math.floor((bw * 0.86) / Math.max(2.2, label.length * 0.66)));
      bctx.font = `900 ${fontSize}px "Orbitron", "Chakra Petch", sans-serif`;
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillStyle = '#FFFFFF';
      bctx.fillText(label, bw / 2, bh / 2);
    }
    bctx.restore();

    targetCtx.save();
    targetCtx.translate(anchorX, anchorY);
    targetCtx.rotate(rad);
    targetCtx.drawImage(this.tagBufferCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
    targetCtx.restore();
  }

  private depositAerosolDab(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    settings: SpraySettings,
    physics: ReturnType<typeof computeNozzlePhysics>,
    isEmissivePass: boolean
  ) {
    const cap: CapType = settings.capType;
    const color = settings.color;
    const radius = physics.baseRadiusPx;
    const pressure = physics.effectivePressure;

    if (cap === 'calligraphy') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 4);
      ctx.scale(1.65, 0.28);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      grad.addColorStop(0, hexToRgba(color, Math.min(0.88, pressure * 0.62)));
      grad.addColorStop(0.65, hexToRgba(color, pressure * 0.28));
      grad.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (cap === 'chrome') {
      const outerR = radius * 1.1;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, outerR);
      grad.addColorStop(0, hexToRgba('#FFFFFF', Math.min(0.72, pressure * 0.54)));
      grad.addColorStop(0.35, hexToRgba(color, Math.min(0.82, pressure * 0.58)));
      grad.addColorStop(0.75, hexToRgba(color, pressure * 0.22));
      grad.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, outerR, 0, Math.PI * 2);
      ctx.fill();
    } else if (cap === 'neon_uv') {
      const { coreHex, neonHex, haloHex } = computeNeonColorPalette(color);

      if (isEmissivePass) {
        // 1. Wide, soft, deeply saturated chromatic neon bloom aura (accumulates across overlapping dabs without turning white!)
        const bloomR = radius * 3.35;
        const bloomGrad = ctx.createRadialGradient(x, y, 0, x, y, bloomR);
        bloomGrad.addColorStop(0, hexToRgba(neonHex, Math.min(0.26, pressure * 0.22)));
        bloomGrad.addColorStop(0.24, hexToRgba(haloHex, Math.min(0.2, pressure * 0.16)));
        bloomGrad.addColorStop(0.52, hexToRgba(haloHex, pressure * 0.075));
        bloomGrad.addColorStop(0.8, hexToRgba(haloHex, pressure * 0.024));
        bloomGrad.addColorStop(1, hexToRgba(haloHex, 0));
        ctx.fillStyle = bloomGrad;
        ctx.beginPath();
        ctx.arc(x, y, bloomR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Tight incandescent plasma filament along the exact centerline
        const coreR = radius * 0.36;
        const coreGrad = ctx.createRadialGradient(x, y, 0, x, y, coreR);
        coreGrad.addColorStop(0, hexToRgba('#FFFFFF', Math.min(0.38, pressure * 0.32)));
        coreGrad.addColorStop(0.55, hexToRgba(coreHex, Math.min(0.24, pressure * 0.2)));
        coreGrad.addColorStop(1, hexToRgba(neonHex, 0));
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(x, y, coreR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Albedo layer: rich saturated electric neon tube with a slim white-hot filament center
        const tubeR = radius * 1.18;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, tubeR);
        grad.addColorStop(0, hexToRgba('#FFFFFF', Math.min(0.52, pressure * 0.44)));
        grad.addColorStop(0.18, hexToRgba(coreHex, Math.min(0.76, pressure * 0.64)));
        grad.addColorStop(0.38, hexToRgba(neonHex, Math.min(0.88, pressure * 0.74)));
        grad.addColorStop(0.72, hexToRgba(haloHex, pressure * 0.42));
        grad.addColorStop(1, hexToRgba(haloHex, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, tubeR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const coreAlpha =
        cap === 'flare'
          ? pressure * 0.22
          : cap === 'skinny'
          ? Math.min(0.82, pressure * 0.56)
          : Math.min(0.68, pressure * 0.42);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, hexToRgba(color, coreAlpha));
      grad.addColorStop(0.45, hexToRgba(color, coreAlpha * 0.55));
      grad.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Micro-droplet overspray splatter halo
    const dropletCount = isEmissivePass ? Math.floor(physics.dropletCount * 0.55) : physics.dropletCount;
    const maxSpread = physics.maxSpreadPx;
    const dropletColor = cap === 'neon_uv' ? computeNeonColorPalette(color).neonHex : color;
    ctx.fillStyle = dropletColor;

    for (let i = 0; i < dropletCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rNorm = Math.pow(Math.random(), cap === 'skinny' ? 1.8 : 0.65);
      const dist = rNorm * maxSpread;
      let ox = Math.cos(angle) * dist;
      let oy = Math.sin(angle) * dist;

      if (cap === 'calligraphy') {
        const rx = ox * 1.25;
        const ry = oy * 0.32;
        const c = 0.7071;
        ox = rx * c - ry * c;
        oy = rx * c + ry * c;
      }

      const dotSize = (0.7 + Math.random() * 2.1) * (1 - rNorm * 0.45) * (isEmissivePass ? 1.65 : 1.0);
      ctx.globalAlpha = Math.max(0.06, (1 - rNorm) * pressure * (isEmissivePass ? 0.48 : 0.58));
      ctx.fillRect(x + ox, y + oy, dotSize, dotSize);
    }

    if (cap === 'chrome' || cap === 'neon_uv') {
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * radius * 0.65;
        ctx.globalAlpha = 0.45 + Math.random() * 0.45;
        ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.0, 2.0);
      }
    }

    ctx.globalAlpha = 1;
  }

  public updateDrips(dt: number) {
    if (this.drips.length === 0) return;
    const clampedDt = Math.min(dt, 0.05);

    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.life += clampedDt;
      if (d.life >= d.maxLife || d.y > this.height - 4) {
        this.drips.splice(i, 1);
        continue;
      }

      const progress = d.life / d.maxLife;
      const curSpeed = d.vy * (1 - progress * 0.72);
      const prevY = d.y;
      d.y += curSpeed * clampedDt;
      d.x += (Math.random() - 0.5) * 0.45;
      const curRadius = Math.max(1.2, d.radius * (1 - progress * 0.58));

      const drawDripOn = (c: CanvasRenderingContext2D, isEmissiveDrip: boolean) => {
        c.save();
        if (isEmissiveDrip) {
          const { coreHex, neonHex, haloHex } = computeNeonColorPalette(d.color);
          // Outer neon drip glow aura
          c.strokeStyle = hexToRgba(haloHex, d.alpha * 0.36 * (1 - progress * 0.3));
          c.lineWidth = curRadius * 4.8;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(d.x, prevY);
          c.lineTo(d.x, d.y);
          c.stroke();

          // Hot inner neon drip filament
          c.strokeStyle = hexToRgba(coreHex, d.alpha * 0.85 * (1 - progress * 0.25));
          c.lineWidth = curRadius * 1.6;
          c.beginPath();
          c.moveTo(d.x, prevY);
          c.lineTo(d.x, d.y);
          c.stroke();

          c.fillStyle = hexToRgba(neonHex, d.alpha * 0.75);
          c.beginPath();
          c.arc(d.x, d.y, curRadius * 1.8, 0, Math.PI * 2);
          c.fill();
        } else {
          const strokeColor = d.emissive ? computeNeonColorPalette(d.color).neonHex : d.color;
          c.strokeStyle = hexToRgba(strokeColor, d.alpha * (1 - progress * 0.3));
          c.lineWidth = curRadius * 2;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(d.x, prevY);
          c.lineTo(d.x, d.y);
          c.stroke();

          c.fillStyle = hexToRgba(strokeColor, d.alpha);
          c.beginPath();
          c.arc(d.x, d.y, curRadius * 1.15, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      };

      drawDripOn(this.ctx, false);
      this.isDirty = true;
      if (d.emissive) {
        drawDripOn(this.ectx, true);
        this.isEmissiveDirty = true;
      }
    }
  }

  public flushTexture() {
    if (this.isDirty) {
      this.texture.needsUpdate = true;
      this.isDirty = false;
    }
    if (this.isEmissiveDirty) {
      this.emissiveTexture.needsUpdate = true;
      this.isEmissiveDirty = false;
    }
  }

  private pushUndoSnapshot() {
    this.undoStack.push({
      albedo: this.ctx.getImageData(0, 0, this.width, this.height),
      emissive: this.ectx.getImageData(0, 0, this.width, this.height),
      recordedCount: this.recordedDabs.length,
    });
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
  }

  public undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push({
      albedo: this.ctx.getImageData(0, 0, this.width, this.height),
      emissive: this.ectx.getImageData(0, 0, this.width, this.height),
      recordedCount: this.recordedDabs.length,
    });
    this.ctx.putImageData(prev.albedo, 0, 0);
    this.ectx.putImageData(prev.emissive, 0, 0);
    this.recordedDabs.length = prev.recordedCount;
    this.drips = [];
    this.strokeCount = Math.max(0, this.strokeCount - 1);
    this.texture.needsUpdate = true;
    this.emissiveTexture.needsUpdate = true;
    return true;
  }

  public redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push({
      albedo: this.ctx.getImageData(0, 0, this.width, this.height),
      emissive: this.ectx.getImageData(0, 0, this.width, this.height),
      recordedCount: this.recordedDabs.length,
    });
    this.ctx.putImageData(next.albedo, 0, 0);
    this.ectx.putImageData(next.emissive, 0, 0);
    this.drips = [];
    this.strokeCount += 1;
    this.texture.needsUpdate = true;
    this.emissiveTexture.needsUpdate = true;
    return true;
  }

  public clear(preserveRecordings = false) {
    if (!preserveRecordings) {
      this.pushUndoSnapshot();
      this.redoStack = [];
      this.recordedDabs = [];
    }
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ectx.clearRect(0, 0, this.width, this.height);
    this.drips = [];
    this.strokeCount = 0;
    this.texture.needsUpdate = true;
    this.emissiveTexture.needsUpdate = true;
  }

  /**
   * Builds a curated multi-layered Spatialgineers SGX Street Mural dab sequence
   * for 1-click showcase loading and live Timelapse Replay demonstration!
   */
  public buildSgxDemoSequence(): RecordedDab[] {
    const dabs: RecordedDab[] = [];
    const base = {
      size: 1.15,
      pressure: 0.9,
      scatter: 1.0,
      dripIntensity: 0.9,
      wallDistance: 18,
      stencil: 'none' as StencilType,
      stencilAngle: 0,
      stencilScale: 1.0,
      stencilLocked: false,
      stencilAnchorU: 0.5,
      stencilAnchorV: 0.5,
      customTagText: 'SGX',
      symmetry: 'off' as SymmetryMode,
    };

    const addStroke = (
      pts: [number, number][],
      overrides: Partial<RecordedDab['settings']>
    ) => {
      pts.forEach(([u, v], idx) => {
        dabs.push({
          u,
          v,
          newStroke: idx === 0,
          pressureMod: 1.0,
          settings: { ...base, ...overrides } as RecordedDab['settings'],
        });
      });
    };

    // 1. Wide SGX Blue atmospheric backdrop flare
    addStroke(
      [
        [0.16, 0.52],
        [0.32, 0.58],
        [0.5, 0.54],
        [0.68, 0.58],
        [0.84, 0.5],
      ],
      { color: '#32527B', capType: 'flare', size: 1.85, pressure: 0.65, dripIntensity: 0.2 }
    );

    // 2. Symmetrical Cyan Neon UV energy arcs
    const arcPts: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      arcPts.push([0.15 + t * 0.28, 0.28 + Math.sin(t * Math.PI) * 0.42]);
    }
    addStroke(arcPts, {
      color: '#00DDFF',
      capType: 'neon_uv',
      size: 0.85,
      symmetry: 'mirror_x',
      dripIntensity: 0.6,
    });

    // 3. Bold Chrome Wildstyle sweeping underline
    addStroke(
      [
        [0.2, 0.26],
        [0.38, 0.29],
        [0.54, 0.24],
        [0.72, 0.29],
        [0.82, 0.25],
      ],
      { color: '#DCE3EC', capType: 'chrome', size: 1.15, dripIntensity: 1.1 }
    );

    // 4. Center Locked Custom Tag "SGX" Stencil sprayed in SGX Yellow
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      dabs.push({
        u: 0.36 + t * 0.28,
        v: 0.54 + Math.sin(t * Math.PI * 2) * 0.08,
        newStroke: i === 0,
        pressureMod: 1.0,
        settings: {
          ...base,
          color: '#FDCC0D',
          capType: 'neon_uv',
          size: 1.55,
          pressure: 0.95,
          stencil: 'custom_tag',
          stencilScale: 1.25,
          stencilLocked: true,
          stencilAnchorU: 0.5,
          stencilAnchorV: 0.54,
          customTagText: 'SGX',
          stencilAngle: -4,
        },
      });
    }

    // 5. SGX Bolt Stencils flanking both sides with Mirror Symmetry
    for (let i = 0; i < 6; i++) {
      dabs.push({
        u: 0.22 + (i % 3 - 1) * 0.02,
        v: 0.58 + (Math.floor(i / 3) - 0.5) * 0.05,
        newStroke: i === 0,
        pressureMod: 1.0,
        settings: {
          ...base,
          color: '#FDCC0D',
          capType: 'fat',
          size: 1.2,
          stencil: 'sgx_bolt',
          symmetry: 'mirror_x',
          stencilAngle: 8,
        },
      });
    }

    // 6. Street Crown above the SGX piece in Neon Orange / Copper
    for (let i = 0; i < 6; i++) {
      dabs.push({
        u: 0.48 + (i / 5) * 0.04,
        v: 0.8 + (i % 2 === 0 ? 0.01 : -0.01),
        newStroke: i === 0,
        pressureMod: 1.0,
        settings: {
          ...base,
          color: '#FFBB00',
          capType: 'neon_uv',
          size: 0.95,
          stencil: 'crown',
          stencilAngle: -6,
        },
      });
    }

    // 7. Crisp Calligraphic Handstyle signature flourish
    addStroke(
      [
        [0.64, 0.2],
        [0.7, 0.25],
        [0.75, 0.19],
        [0.82, 0.23],
      ],
      { color: '#00DDFF', capType: 'calligraphy', size: 0.95, dripIntensity: 0.3 }
    );

    return dabs;
  }

  public dispose() {
    this.texture.dispose();
    this.emissiveTexture.dispose();
  }
}
