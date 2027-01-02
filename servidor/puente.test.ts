import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creaPuente } from './puente';

const q = (o: Record<string, string>) => ({ sala: 'sala-123456', ...o });
const PANTALLA = q({ papel: 'pantalla', yo: 'pantalla1', llave: 'llave-secreta' });
const LATA = q({ papel: 'lata', yo: 'telefono1', meta: '{"t":"abc"}' });
function parte(p: ReturnType<typeof creaPuente>, quien: Record<string, string>) {
  const oyo: { t: string; [k: string]: unknown }[] = [];
  const e = p.entra(quien, (t) => oyo.push(JSON.parse(t)), () => undefined);
  return { oyo, e, cae: () => 'cae' in e && e.cae() };
}

describe('El puente entre el teléfono y la pantalla', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('pasa los mensajes, cada uno a quien le toca', () => {
    const p = creaPuente();
    const a = parte(p, PANTALLA);
    const b = parte(p, LATA);
    expect(a.oyo).toEqual([{ t: 'ok' }, { t: 'entra', de: 'telefono1', meta: { t: 'abc' } }]);
    p.oye(LATA, '{"t":"m","m":{"type":"pad"}}\n{"t":"m","m":2}');
    expect(a.oyo.slice(2)).toEqual([{ t: 'm', de: 'telefono1', m: { type: 'pad' } }, { t: 'm', de: 'telefono1', m: 2 }]);
    p.oye(PANTALLA, '{"t":"m","a":"telefono1","m":"hola"}');
    expect(b.oyo).toEqual([{ t: 'ok' }, { t: 'm', m: 'hola' }]);
  });

  it('sin sala no se entra, y nadie se hace pasar por la pantalla', () => {
    const p = creaPuente();
    expect(p.entra(LATA, () => undefined, () => undefined)).toEqual({ no: 'nosala' });
    const a = parte(p, PANTALLA);
    expect(p.entra({ ...PANTALLA, llave: 'otra-llave' }, () => undefined, () => undefined)).toEqual({ no: 'mal' });
    parte(p, LATA);
    expect(p.oye({ ...PANTALLA, llave: 'otra-llave' }, '{"t":"cierra","a":"telefono1"}')).toBe(false);
    expect(p.oye(q({ papel: 'lata', yo: 'nadie-aqui' }), '{"t":"m","m":1}')).toBe(false);
    expect(a.oyo).toHaveLength(2);
  });

  it('si se corta y vuelve, nadie se entera y no se pierde nada', () => {
    const p = creaPuente();
    const a = parte(p, PANTALLA);
    const b = parte(p, LATA);
    b.cae();
    p.oye(PANTALLA, '{"t":"m","a":"telefono1","m":"mientras"}');
    vi.advanceTimersByTime(3000);
    const otra = parte(p, LATA);
    expect(otra.oyo).toEqual([{ t: 'ok' }, { t: 'm', m: 'mientras' }]);
    vi.advanceTimersByTime(20000);
    expect(a.oyo.map((x) => x.t)).toEqual(['ok', 'entra']);
  });

  it('si no vuelve, se avisa; y al irse la pantalla no queda nada', () => {
    const p = creaPuente();
    const a = parte(p, PANTALLA);
    const b = parte(p, LATA);
    b.cae();
    vi.advanceTimersByTime(9100);
    expect(a.oyo.at(-1)).toEqual({ t: 'sale', de: 'telefono1' });
    const c = parte(p, LATA);
    a.cae();
    vi.advanceTimersByTime(9100);
    expect(c.oyo.at(-1)).toEqual({ t: 'fin' });
    expect(p.salas.size).toBe(0);
  });
});
