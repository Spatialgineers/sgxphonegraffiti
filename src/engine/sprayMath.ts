import * as THREE from 'three';
import { CAP_SPECS, FingerGestureSlot, SpraySettings, SymmetryMode } from '../types/graffiti';

export interface UVPoint {
  u: number;
  v: number;
}

export interface NozzlePhysics {
  effectivePressure: number;
  baseRadiusPx: number;
  stepSpacingPx: number;
  dropletCount: number;
  maxSpreadPx: number;
  isEmissive: boolean;
}

export interface PinchEvaluation {
  isPinching: boolean;
  pressure: number;
}

export interface FingerPinchRatios {
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

export interface FingerPinchState {
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

export interface FingerPinchEvaluation {
  state: FingerPinchState;
  sprayPressure: number;
  triggered: FingerGestureSlot | null;
}

export function createInitialFingerPinchState(): FingerPinchState {
  return { index: false, middle: false, ring: false, pinky: false };
}

/**
 * Pure color converter supporting 3-char and 6-char hex codes with safe SGX Yellow fallback.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(253, 204, 13, ${clampedAlpha.toFixed(3)})`;
  }
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${clampedAlpha.toFixed(3)})`;
}

export interface NeonColorPalette {
  coreHex: string;
  neonHex: string;
  haloHex: string;
}

/**
 * Transforms any user-selected swatch hex into a 3-stage Neon UV plasma palette:
 * - `coreHex`: white-hot incandescent filament center tinted with the hue
 * - `neonHex`: high-saturation, high-luminance electric neon tube color
 * - `haloHex`: deeply saturated outer atmospheric bloom aura
 */
export function computeNeonColorPalette(hex: string): NeonColorPalette {
  const base = new THREE.Color();
  try {
    base.set(hex || '#00DDFF');
  } catch {
    base.set('#00DDFF');
  }

  const hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);

  let h = hsl.h;
  let s = hsl.s;
  let l = hsl.l;

  if (s < 0.16) {
    // Achromatic swatches: dark/black becomes UV blacklight violet; white/grey becomes electric ice-cyan
    if (l < 0.28) {
      h = 272 / 360;
      s = 1.0;
      l = 0.62;
    } else {
      h = 192 / 360;
      s = 0.95;
      l = 0.68;
    }
  } else {
    s = Math.max(s, 0.96);
    l = Math.max(0.56, Math.min(0.66, l));
  }

  const neonCol = new THREE.Color().setHSL(h, s, l);
  const coreCol = new THREE.Color().setHSL(h, Math.min(1, s * 0.95), 0.82);
  const haloCol = new THREE.Color().setHSL(h, 1.0, 0.5);

  return {
    coreHex: `#${coreCol.getHexString()}`,
    neonHex: `#${neonCol.getHexString()}`,
    haloHex: `#${haloCol.getHexString()}`,
  };
}

/**
 * Computes mirrored UV coordinates for Symmetry painting (OFF, Horizontal Mirror, 4X Quad).
 * When `isAsset3d` is true, mirrors horizontally within the active Front (0..0.5) or Back (0.5..1.0) UV hemisphere.
 */
export function computeSymmetryPoints(
  u: number,
  v: number,
  mode: SymmetryMode,
  isAsset3d = false
): UVPoint[] {
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));
  if (mode === 'off') {
    return [{ u: cu, v: cv }];
  }
  const mirrorU = isAsset3d
    ? cu < 0.5
      ? Math.max(0.01, Math.min(0.49, 0.5 - cu))
      : Math.max(0.51, Math.min(0.99, 1.5 - cu))
    : 1 - cu;
  if (mode === 'mirror_x') {
    return [
      { u: cu, v: cv },
      { u: mirrorU, v: cv },
    ];
  }
  return [
    { u: cu, v: cv },
    { u: mirrorU, v: cv },
    { u: cu, v: 1 - cv },
    { u: mirrorU, v: 1 - cv },
  ];
}

/**
 * Resolves the wall UV center of the active stencil:
 * - If stencilLocked is true, keeps the stencil fixed at (stencilAnchorU, stencilAnchorV)
 *   so touch/mouse/AR strokes paint through the fixed mask without dragging it!
 * - Otherwise, follows the active aim/stroke point (u, v).
 */
export function resolveStencilCenter(
  u: number,
  v: number,
  settings: Pick<SpraySettings, 'stencilLocked' | 'stencilAnchorU' | 'stencilAnchorV'>
): UVPoint {
  if (settings.stencilLocked) {
    return {
      u: Math.max(0, Math.min(1, settings.stencilAnchorU)),
      v: Math.max(0, Math.min(1, settings.stencilAnchorV)),
    };
  }
  return {
    u: Math.max(0, Math.min(1, u)),
    v: Math.max(0, Math.min(1, v)),
  };
}

/**
 * Computes nozzle aerosol physics from settings, live pressure modulator, and can pressure tank level.
 */
export function computeNozzlePhysics(
  settings: Pick<SpraySettings, 'capType' | 'size' | 'pressure' | 'scatter' | 'wallDistance'>,
  pressureMod = 1.0,
  canPressure = 1.0
): NozzlePhysics {
  const spec = CAP_SPECS[settings.capType];
  const tankFactor = 0.55 + 0.45 * Math.max(0, Math.min(1, canPressure));
  const effectivePressure = Math.max(0.1, Math.min(1.0, settings.pressure * pressureMod * tankFactor));
  const distScale = 0.65 + (settings.wallDistance / 36) * 0.85;
  const baseRadiusPx = 18 * settings.size * spec.spreadMultiplier * distScale;
  const stepSpacingPx = Math.max(3.5, baseRadiusPx * 0.22);
  const dropletCount = Math.floor(
    (14 + baseRadiusPx * 0.45) * spec.densityMultiplier * (0.4 + settings.scatter * 0.6)
  );
  const maxSpreadPx =
    baseRadiusPx * (settings.capType === 'flare' ? 1.85 : 1.35) * settings.scatter;

  return {
    effectivePressure,
    baseRadiusPx,
    stepSpacingPx,
    dropletCount,
    maxSpreadPx,
    isEmissive: Boolean(spec.emissiveBoost),
  };
}

/**
 * Hysteresis pinch evaluator for MediaPipe Hand Tracking (Thumb + Index).
 */
export function computePinchState(pinchRatio: number, wasPinching: boolean): PinchEvaluation {
  const enterThreshold = 0.42;
  const exitThreshold = 0.54;
  const isPinching = wasPinching ? pinchRatio < exitThreshold : pinchRatio < enterThreshold;
  const pressure = isPinching
    ? Math.max(0.35, Math.min(1.0, 1 - (pinchRatio - 0.12) / 0.38))
    : 0;
  return { isPinching, pressure };
}

/**
 * Multi-finger pinch gesture detector for Full-AR hands-free variable control.
 * - Thumb + Index: continuous spray trigger (priority while painting).
 * - Thumb + Middle / Ring / Pinky: discrete rising-edge trigger with hysteresis,
 *   selecting only the tightest clearly pinched secondary finger to avoid accidental misfires.
 */
export function detectFingerPinchGesture(
  ratios: FingerPinchRatios,
  prev: FingerPinchState
): FingerPinchEvaluation {
  const indexEval = computePinchState(ratios.index, prev.index);

  const enterAux = 0.39;
  const exitAux = 0.53;

  // Release hysteresis for secondary fingers
  let middle = prev.middle ? ratios.middle < exitAux : false;
  let ring = prev.ring ? ratios.ring < exitAux : false;
  let pinky = prev.pinky ? ratios.pinky < exitAux : false;

  let triggered: FingerGestureSlot | null = null;

  // Only allow discrete auxiliary gesture entry when not actively index-pinching
  if (!indexEval.isPinching && !middle && !ring && !pinky) {
    const candidates: { slot: FingerGestureSlot; ratio: number }[] = [
      { slot: 'middle', ratio: ratios.middle },
      { slot: 'ring', ratio: ratios.ring },
      { slot: 'pinky', ratio: ratios.pinky },
    ];
    candidates.sort((a, b) => a.ratio - b.ratio);
    const best = candidates[0];
    if (best.ratio < enterAux) {
      if (best.slot === 'middle') middle = true;
      if (best.slot === 'ring') ring = true;
      if (best.slot === 'pinky') pinky = true;
      triggered = best.slot;
    }
  }

  return {
    state: {
      index: indexEval.isPinching,
      middle,
      ring,
      pinky,
    },
    sprayPressure: indexEval.pressure,
    triggered,
  };
}

/**
 * Converts phone DeviceOrientation Euler degrees (alpha, beta, gamma) to a gimbal-lock-free Quaternion.
 */
export function deviceEulerToQuaternion(alpha: number, beta: number, gamma: number): THREE.Quaternion {
  const a = THREE.MathUtils.degToRad(alpha || 0);
  const b = THREE.MathUtils.degToRad(beta || 0);
  const c = THREE.MathUtils.degToRad(gamma || 0);
  const euler = new THREE.Euler(b, a, -c, 'YXZ');
  return new THREE.Quaternion().setFromEuler(euler);
}

/**
 * Pure Quaternion Raycaster projecting phone orientation onto the Z=0 wall plane.
 */
export function raycastPhoneToWall(
  alpha: number,
  beta: number,
  gamma: number,
  baseQuatInv: THREE.Quaternion,
  wallDistance: number,
  wallW: number,
  wallH: number
): { x: number; y: number; quaternion: THREE.Quaternion } | null {
  const current = deviceEulerToQuaternion(alpha, beta, gamma);
  const deltaQuat = current.clone().multiply(baseQuatInv);

  const origin = new THREE.Vector3(0, 0, wallDistance);
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(deltaQuat).normalize();
  const ray = new THREE.Ray(origin, dir);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();

  if (!ray.intersectPlane(plane, hit)) {
    return null;
  }

  return {
    x: THREE.MathUtils.clamp(hit.x, -wallW / 2 + 0.2, wallW / 2 - 0.2),
    y: THREE.MathUtils.clamp(hit.y, -wallH / 2 + 0.2, wallH / 2 - 0.2),
    quaternion: deltaQuat,
  };
}
