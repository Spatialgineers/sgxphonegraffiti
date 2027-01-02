import { describe, expect, it } from 'vitest';
import type { Trazo } from '../pintura/pintura3d';
import { desempaca, empaca } from './obra';

const trazo = (id: string, n: number): Trazo => ({
  id,
  color: '#00ddff',
  hecho: {
    count: n,
    // Con sitio de sobra, como vienen del motor: lo que pasa de `count` no viaja.
    positions: Float32Array.from({ length: n * 3 + 9 }, (_, i) => (i < n * 3 ? Math.sin(i) * 4 : 999)),
    normals: Int8Array.from({ length: n * 4 + 8 }, (_, i) => (i % 255) - 127),
    colors: Uint8Array.from({ length: n * 4 + 8 }, (_, i) => i % 256),
    sizes: Float32Array.from({ length: n + 2 }, (_, i) => 0.01 + (i % 7) * 0.004),
  },
});

describe('La obra que viaja del kiosko al teléfono', () => {
  it('una pieza llega igual, y pesa menos', async () => {
    const va = [trazo('a', 5000), trazo('b', 1), trazo('vacio', 0)];
    const b = (await empaca({ en: 'pieza', pieza: 'a:careta-azar-7', trazos: va }))!;
    expect(b.byteLength).toBeLessThan(5001 * 17);
    const o = await desempaca(b);
    if (o.en !== 'pieza') throw new Error('no es una pieza');
    expect(o.pieza).toBe('a:careta-azar-7');
    expect(o.trazos.map((t) => [t.id, t.color, t.hecho.count])).toEqual([['a', '#00ddff', 5000], ['b', '#00ddff', 1]]);
    const [x, y] = [va[0].hecho, o.trazos[0].hecho];
    for (let i = 0; i < 15000; i++) expect(Math.abs(x.positions[i] - y.positions[i])).toBeLessThan(0.0002);
    for (let i = 0; i < 5000; i++) expect(Math.abs(x.sizes[i] - y.sizes[i])).toBeLessThan(1e-5);
    expect([...y.normals]).toEqual([...x.normals.slice(0, 20000)]);
    expect([...y.colors]).toEqual([...x.colors.slice(0, 20000)]);
  });

  it('un muro llega con sus dos imágenes', async () => {
    const obra = { pintura: new Blob(['pintura'], { type: 'image/webp' }), brillo: new Blob(['luz'], { type: 'image/webp' }), trazos: 3, dabs: [] };
    const o = await desempaca((await empaca({ en: 'muro', muro: 'pr_encalado', obra }))!);
    if (o.en !== 'muro') throw new Error('no es un muro');
    expect([o.muro, o.obra.trazos, o.obra.pintura.type, await o.obra.pintura.text(), await o.obra.brillo.text()]).toEqual(['pr_encalado', 3, 'image/webp', 'pintura', 'luz']);
  });

  it('a medias no pasa por buena', async () => {
    const b = (await empaca({ en: 'pieza', pieza: 'x', trazos: [trazo('a', 50)] }))!;
    await expect(desempaca(b.slice(0, b.byteLength - 20))).rejects.toThrow();
  });
});
