import { describe, expect, it } from 'vitest';
import { DEFAULT_SPRAY_SETTINGS } from '../types/graffiti';
import { alEscoger, limpia, RUEDA, siguiente } from './ajustes';

describe('ajustes que llegan de afuera', () => {
  it('deja pasar completos los de fábrica', () => {
    expect(limpia(DEFAULT_SPRAY_SETTINGS)).toEqual(DEFAULT_SPRAY_SETTINGS);
  });
  it('bota lo desconocido, lo del tipo equivocado y lo que no está en la lista', () => {
    expect(limpia({ hackea: 1, size: '9', capType: 'laser', color: 'red', assetId: 'a:../../x', exportSeal: 1 })).toEqual({});
    expect(limpia(null)).toEqual({});
    expect(limpia('hola')).toEqual({});
  });
  it('aguanta los números en su rango', () => {
    expect(limpia({ size: 99, pressure: -4, scatter: NaN })).toEqual({ size: 2.2, pressure: 0.15 });
  });
  it('acepta cualquier pieza del Almacén por su id', () => {
    expect(limpia({ assetId: 'a:careta-gallo' })).toEqual({ assetId: 'a:careta-gallo' });
    // lo guardado con una careta de las de antes abre la fina
    expect(limpia({ assetId: 'a:careta-vejigante' })).toEqual({ assetId: 'a:careta-gallo' });
    expect(alEscoger('a:pava').assetFinish).toBe('original');
    expect(alEscoger('stage').assetFinish).toBe('sgx_metal');
  });
  it('la rueda da la vuelta en las dos direcciones, y un color propio vuelve a entrar', () => {
    expect(siguiente(RUEDA, RUEDA[RUEDA.length - 1])).toBe(RUEDA[0]);
    expect(siguiente(RUEDA, RUEDA[0], -1)).toBe(RUEDA[RUEDA.length - 1]);
    expect(siguiente(RUEDA, '#123456')).toBe(RUEDA[0]);
  });
});
