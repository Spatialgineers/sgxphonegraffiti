import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ASSET_ID_REGEX,
  HEX_COLOR_REGEX,
  ID_REGEX,
  NON_AR_WALLS,
  PRESET_NAME_MAX,
  sanitizaNombrePreset,
  sanitizaStudioFields,
  STAGE_PRESETS,
  STENCILS,
} from './src/estudio/nubeSchema';
import { DEFAULT_SPRAY_SETTINGS } from './src/types/graffiti';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

describe('firestore.rules hardened invariants', () => {
  it('starts with global default-deny catch-all and uses rules_version 2', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('requires verified auth, valid IDs, and owner match with zero open reads/writes', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('isValidId(userId)');
    expect(rules).toContain('isValidId(presetId)');
    expect(rules).toContain('existing().ownerId == request.auth.uid');
    expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/);
  });

  it('uses valid Firestore Rules v2 numeric types (int || float) and server timestamp checks', () => {
    expect(rules).not.toMatch(/\bis\s+number\b/);
    expect(rules).toContain('(v is int || v is float)');
    expect(rules).toContain('data.updatedAt == request.time');
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().createdAt == existing().createdAt');
    expect(rules).toContain('incoming().ownerId == existing().ownerId');
  });

  it('enforces hasAll/hasOnly on create and affectedKeys().hasOnly on update for both collections', () => {
    expect(rules).toContain('data.keys().hasAll([');
    expect(rules).toContain('data.keys().hasOnly([');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly([');
    expect(Object.keys(blueprint.firestore)).toEqual([
      '/users/{userId}/prefs/current',
      '/users/{userId}/presets/{presetId}',
    ]);
  });

  it('covers Dirty Dozen client sanitization against blueprint bounds', () => {
    const poisoned = sanitizaStudioFields(
      {
        ...DEFAULT_SPRAY_SETTINGS,
        color: 'javascript:alert(1)',
        secondaryColor: '#fff',
        size: 9999,
        pressure: -5,
        scatter: Number.NaN,
        dripIntensity: 50,
        wallPreset: 'ar_live',
        assetId: 'custom_model',
      },
      'alice_123',
    );
    expect(HEX_COLOR_REGEX.test(poisoned.color)).toBe(true);
    expect(HEX_COLOR_REGEX.test(poisoned.secondaryColor)).toBe(true);
    expect(poisoned.size).toBe(2.2);
    expect(poisoned.pressure).toBe(0.15);
    expect(poisoned.scatter).toBe(0.2);
    expect(poisoned.dripIntensity).toBe(2.0);
    expect(poisoned.wallPreset).not.toBe('ar_live');
    expect(ASSET_ID_REGEX.test(poisoned.assetId)).toBe(true);
    expect(ID_REGEX.test('a/../../evil')).toBe(false);
    expect(ID_REGEX.test('x'.repeat(200))).toBe(false);
    expect(sanitizaNombrePreset('  Mi   Preset  '.repeat(10)).length).toBeLessThanOrEqual(PRESET_NAME_MAX);
  });

  it('las reglas y el blueprint llevan las mismas listas que la app', () => {
    const deLaRegla = (f: string) => [...rules.slice(rules.indexOf(`function ${f}(`)).split('}')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    for (const [f, campo, app] of [
      ['isValidStagePreset', 'stagePreset', STAGE_PRESETS],
      ['isValidWallPreset', 'wallPreset', NON_AR_WALLS],
      ['isValidStencil', 'stencil', STENCILS],
    ] as const) {
      expect(deLaRegla(f).sort(), f).toEqual([...app].sort());
      for (const e of ['StudioPrefs', 'SprayPreset']) expect([...blueprint.entities[e].properties[campo].enum].sort(), `${e}.${campo}`).toEqual([...app].sort());
    }
  });

  it('una careta de las viejas se guarda como la fina que le toca', () => {
    expect(sanitizaStudioFields({ ...DEFAULT_SPRAY_SETTINGS, assetId: 'a:careta-vejigante' }, 'x').assetId).toBe('a:careta-gallo');
    expect(sanitizaStudioFields({ ...DEFAULT_SPRAY_SETTINGS, assetId: 'a:careta-azar-8231' }, 'x').assetId).toBe('a:careta-azar-8231');
  });
});
