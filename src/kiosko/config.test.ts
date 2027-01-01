import { describe, expect, it } from 'vitest';
import { DEFAULT_SPRAY_SETTINGS } from '../types/graffiti';
import { alEnlace, AVISO, BASE, delEnlace, enReloj, GRACIA, limpiaConfig, loQueToca, mira, SESIONES } from './config';

describe('Kiosko: los ajustes', () => {
  it('lo que no es nuestro se queda fuera, y siempre se puede jugar', () => {
    expect(limpiaConfig(null)).toEqual(BASE);
    const c = limpiaConfig({ turno: 999999, quieto: -4, final: 'x', que: ['cosa'], lugares: [], dedo: false, telefono: false, manos: false, fija: '../../x', clave: '12', evento: 'a'.repeat(99), hola: 1 });
    expect(c).toMatchObject({ turno: 1200, quieto: 10, final: BASE.final, que: BASE.que, lugares: BASE.lugares, dedo: true, fija: '', clave: '' });
    expect(c.evento).toHaveLength(40);
    expect('hola' in c).toBe(false);
    expect(limpiaConfig({ turno: 0 }).turno).toBe(0);
  });

  it('el enlace lleva los ajustes, con acentos, y nunca la clave', () => {
    const c = limpiaConfig({ ...BASE, evento: 'Feria de Añasco ¡wepa!', turno: 90, lugares: ['la_plaza'], clave: '4321' });
    const t = alEnlace(c);
    expect(t).toMatch(/^[\w-]+$/);
    expect(delEnlace(t)).toEqual({ ...c, clave: '' });
    expect(atob(t.replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('4321');
    for (const malo of ['', '%%%', 'bm8ganNvbg']) expect(delEnlace(malo)).toBeNull();
  });

  it('cada sesión de muestra está dentro de los límites', () => {
    for (const s of SESIONES) expect(limpiaConfig({ ...BASE, ...s.pone })).toMatchObject(s.pone);
  });

  it('toca algo de lo escogido, y cambia de lugar', () => {
    const s = { ...DEFAULT_SPRAY_SETTINGS };
    for (let i = 0; i < 60; i++) {
      const a = loQueToca(limpiaConfig({ ...BASE, que: ['cemi'], lugares: ['la_plaza', 'viejo-san-juan'] }), s);
      expect(a.assetId).toMatch(/^a:cemi-azar-\d+$/);
      expect(a.stagePreset).toBe('la_plaza');
    }
    expect(loQueToca(limpiaConfig({ ...BASE, fija: 'garita' }), s).assetId).toBe('a:garita');
    expect(loQueToca(BASE, s, true).canvasMode).toBe('wall');
  });
});

describe('Kiosko: el reloj', () => {
  const c = { turno: 120, quieto: 30 };
  const r = { entro: 0, pinto: null as number | null, toco: 0 };
  const a = (s: number) => s * 1000;
  it('no corre hasta el primer trazo, o hasta que pasa la gracia', () => {
    expect(mira(r, c, a(10))).toMatchObject({ queda: 120, corre: false, acaba: false });
    expect(mira({ ...r, pinto: a(5), toco: a(5) }, c, a(10))).toMatchObject({ queda: 115, corre: true });
    expect(mira({ ...r, toco: a(20) }, c, a(GRACIA + 10))).toMatchObject({ queda: 110, corre: true });
  });
  it('acaba cuando se acaba', () => {
    expect(mira({ entro: 0, pinto: 0, toco: a(119) }, c, a(119)).acaba).toBe(false);
    expect(mira({ entro: 0, pinto: 0, toco: a(119) }, c, a(120))).toMatchObject({ queda: 0, acaba: true });
  });
  it('si nadie toca pregunta, y después acaba; un toque lo salva', () => {
    expect(mira(r, c, a(29)).aviso).toBeNull();
    expect(mira(r, c, a(30))).toMatchObject({ aviso: AVISO, acaba: false });
    expect(mira(r, c, a(40)).acaba).toBe(true);
    expect(mira({ ...r, toco: a(38) }, c, a(39))).toMatchObject({ aviso: null, acaba: false });
  });
  it('sin reloj, solo acaba por quietud', () => {
    const l = { turno: 0, quieto: 30 };
    expect(mira({ entro: 0, pinto: 0, toco: a(9000) }, l, a(9001))).toMatchObject({ queda: null, acaba: false });
    expect(mira({ entro: 0, pinto: 0, toco: 0 }, l, a(41)).acaba).toBe(true);
  });
  it('se lee como un reloj', () => expect([enReloj(120), enReloj(65), enReloj(9)]).toEqual(['2:00', '1:05', '0:09']));
});
