import { describe, expect, it } from 'vitest';
import type { Pieza } from '../almacen/indice';
import { logros, MISIONES, type Bitacora, type TrazoHecho } from './misiones';

const pieza = (id: string, epoca: Pieza['epoca'] = null): Pieza => ({ id, nombre: id, sistema: 'utileria', grupo: 'patio', epoca, nota: '', texto: '', tri: 0 });
const nada: Bitacora = { valvulas: [], piezas: [] };
const trazo: TrazoHecho = { cap: 'fat', pieza: null, con: 'mouse', conPlantilla: false, colores: 1 };

describe('misiones del SGX Pass', () => {
  it('ninguna pasa del tope de las reglas del Summit', () => {
    expect(MISIONES.length).toBeLessThanOrEqual(12);
    for (const m of MISIONES) expect(m.xp).toBeLessThanOrEqual(80);
    expect(new Set(MISIONES.map((m) => m.id)).size).toBe(MISIONES.length);
  });
  it('un trazo cualquiera solo cuenta como el primero', () => {
    expect(logros(trazo, nada).logradas).toEqual(['primer-trazo']);
  });
  it('suma válvulas y piezas entre visitas', () => {
    expect(logros(trazo, { valvulas: ['skinny', 'flare'], piezas: [] }).logradas).toContain('tres-valvulas');
    const b: Bitacora = { valvulas: [], piezas: ['a', 'b', 'c', 'd'] };
    expect(logros({ ...trazo, pieza: pieza('e') }, b).logradas).toContain('cinco-piezas');
    expect(logros({ ...trazo, pieza: pieza('d') }, b).logradas).not.toContain('cinco-piezas');
  });
  it('sabe con qué se pintó', () => {
    expect(logros({ ...trazo, con: 'hand_ar' }, nada).logradas).toContain('mano');
    expect(logros({ ...trazo, con: 'phone_can' }, nada).logradas).toContain('telefono');
    expect(logros({ ...trazo, conPlantilla: true }, nada).logradas).toContain('plantilla');
  });
  it('reconoce la careta de tres colores y la época', () => {
    expect(logros({ ...trazo, pieza: pieza('careta-gallo'), colores: 3 }, nada).logradas).toContain('vejigante');
    expect(logros({ ...trazo, pieza: pieza('pava'), colores: 3 }, nada).logradas).not.toContain('vejigante');
    expect(logros({ ...trazo, pieza: pieza('garita', [1783, 2026]) }, nada).logradas).toContain('de-epoca');
  });
});
