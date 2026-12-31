import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeNeonColorPalette,
  computeNozzlePhysics,
  computePinchState,
  computeSymmetryPoints,
  createInitialFingerPinchState,
  detectFingerPinchGesture,
  deviceEulerToQuaternion,
  hexToRgba,
  raycastPhoneToWall,
  resolveStencilCenter,
} from './sprayMath';

test('hexToRgba parses 6-digit, 3-digit, and falls back on invalid hex', () => {
  assert.equal(hexToRgba('#FDCC0D', 0.5), 'rgba(253, 204, 13, 0.500)');
  assert.equal(hexToRgba('#0df', 1), 'rgba(0, 221, 255, 1.000)');
  assert.equal(hexToRgba('invalid', 0.8), 'rgba(253, 204, 13, 0.800)');
});

test('computeNeonColorPalette produces incandescent core, electric neon body, and saturated halo even for dark swatches', () => {
  const cyanNeon = computeNeonColorPalette('#00DDFF');
  assert.match(cyanNeon.coreHex, /^#[0-9a-f]{6}$/);
  assert.match(cyanNeon.neonHex, /^#[0-9a-f]{6}$/);
  assert.match(cyanNeon.haloHex, /^#[0-9a-f]{6}$/);
  assert.notEqual(cyanNeon.coreHex, cyanNeon.haloHex);

  const blackUv = computeNeonColorPalette('#141418');
  assert.notEqual(blackUv.neonHex, '#141418');
});

test('computeSymmetryPoints mirrors coordinates cleanly across off, mirror_x, and quad (wall and asset3d)', () => {
  const single = computeSymmetryPoints(0.25, 0.7, 'off');
  assert.equal(single.length, 1);
  assert.deepEqual(single[0], { u: 0.25, v: 0.7 });

  const mirror = computeSymmetryPoints(0.2, 0.6, 'mirror_x');
  assert.equal(mirror.length, 2);
  assert.ok(Math.abs(mirror[1].u - 0.8) < 1e-6);
  assert.ok(Math.abs(mirror[1].v - 0.6) < 1e-6);

  const quad = computeSymmetryPoints(0.25, 0.25, 'quad');
  assert.equal(quad.length, 4);
  assert.deepEqual(quad[3], { u: 0.75, v: 0.75 });

  // 3D Asset hemispherical UV symmetry mirrors within front [0, 0.5] or back [0.5, 1.0]
  const assetFrontMirror = computeSymmetryPoints(0.15, 0.6, 'mirror_x', true);
  assert.equal(assetFrontMirror.length, 2);
  assert.ok(Math.abs(assetFrontMirror[1].u - 0.35) < 1e-6);

  const assetBackMirror = computeSymmetryPoints(0.65, 0.4, 'mirror_x', true);
  assert.equal(assetBackMirror.length, 2);
  assert.ok(Math.abs(assetBackMirror[1].u - 0.85) < 1e-6);
});

test('resolveStencilCenter anchors stencil when locked and tracks pointer when unlocked', () => {
  const unlocked = resolveStencilCenter(0.2, 0.8, {
    stencilLocked: false,
    stencilAnchorU: 0.5,
    stencilAnchorV: 0.5,
  });
  assert.deepEqual(unlocked, { u: 0.2, v: 0.8 });

  const locked = resolveStencilCenter(0.2, 0.8, {
    stencilLocked: true,
    stencilAnchorU: 0.62,
    stencilAnchorV: 0.38,
  });
  assert.deepEqual(locked, { u: 0.62, v: 0.38 });
});

test('computePinchState applies hysteresis and pressure modulation', () => {
  const open = computePinchState(0.7, false);
  assert.equal(open.isPinching, false);
  assert.equal(open.pressure, 0);

  const entered = computePinchState(0.3, false);
  assert.equal(entered.isPinching, true);
  assert.ok(entered.pressure > 0.45 && entered.pressure <= 1.0);

  assert.equal(computePinchState(0.48, true).isPinching, true);
  assert.equal(computePinchState(0.48, false).isPinching, false);
  assert.equal(computePinchState(0.6, true).isPinching, false);
});

test('detectFingerPinchGesture fires rising edge for middle/ring/pinky without retriggering while held', () => {
  const init = createInitialFingerPinchState();

  // Middle finger pinch fires once
  const f1 = detectFingerPinchGesture({ index: 0.8, middle: 0.28, ring: 0.7, pinky: 0.9 }, init);
  assert.equal(f1.triggered, 'middle');
  assert.equal(f1.state.middle, true);
  assert.equal(f1.state.index, false);

  // Holding middle pinch does NOT re-trigger
  const f2 = detectFingerPinchGesture({ index: 0.8, middle: 0.31, ring: 0.7, pinky: 0.9 }, f1.state);
  assert.equal(f2.triggered, null);
  assert.equal(f2.state.middle, true);

  // Release past hysteresis exit -> resets
  const f3 = detectFingerPinchGesture({ index: 0.8, middle: 0.62, ring: 0.7, pinky: 0.9 }, f2.state);
  assert.equal(f3.state.middle, false);

  // While spraying with index pinch, aux fingers do NOT misfire
  const spraying = detectFingerPinchGesture({ index: 0.25, middle: 0.3, ring: 0.7, pinky: 0.9 }, f3.state);
  assert.equal(spraying.state.index, true);
  assert.equal(spraying.triggered, null);

  // Pinky pinch after releasing index fires cleanly
  const pinkyTap = detectFingerPinchGesture({ index: 0.75, middle: 0.72, ring: 0.65, pinky: 0.24 }, f3.state);
  assert.equal(pinkyTap.triggered, 'pinky');
});

test('computeNozzlePhysics differentiates skinny, flare, and neon_uv caps', () => {
  const skinny = computeNozzlePhysics({
    capType: 'skinny',
    size: 1.0,
    pressure: 0.8,
    scatter: 1.0,
    wallDistance: 18,
  });
  const flare = computeNozzlePhysics({
    capType: 'flare',
    size: 1.0,
    pressure: 0.8,
    scatter: 1.0,
    wallDistance: 18,
  });
  const neon = computeNozzlePhysics({
    capType: 'neon_uv',
    size: 1.0,
    pressure: 0.8,
    scatter: 1.0,
    wallDistance: 18,
  });

  assert.ok(flare.baseRadiusPx > skinny.baseRadiusPx * 4);
  assert.equal(skinny.isEmissive, false);
  assert.equal(neon.isEmissive, true);
});

test('raycastPhoneToWall hits wall center at calibrated orientation and shifts on yaw/pitch', () => {
  const baseInv = deviceEulerToQuaternion(30, 15, 0).invert();

  const centerHit = raycastPhoneToWall(30, 15, 0, baseInv, 18, 28, 14);
  assert.ok(centerHit !== null);
  assert.ok(Math.abs(centerHit!.x) < 1e-4);
  assert.ok(Math.abs(centerHit!.y) < 1e-4);

  const yawHit = raycastPhoneToWall(45, 15, 0, baseInv, 18, 28, 14);
  assert.ok(yawHit !== null);
  assert.ok(Math.abs(yawHit!.x) > 3.0);
});
