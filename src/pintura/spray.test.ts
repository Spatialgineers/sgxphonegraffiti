import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { superficieDe } from '../almacen/carga';
import { Spray, type Hecho, type Pincel, type Plantilla, type Superficie, type V3 } from './spray';

const pincel: Pincel = { cap: 'fat', color: '#E3FF00', radio: 0.3, presion: 0.8, dispersion: 1, goteo: 1 };
const OJO: V3 = [0, 0, 20];
type M = [number, number, number, number];
type Extra = Parameters<Spray['muestra']>[5];

function pinta(ms: M[], p: Partial<Pincel> = {}, s: Superficie | null = null, extra: Extra = {}, seca = true): Hecho {
  const b = new Spray({ ...pincel, ...p }, 42, s);
  for (const [x, y, z, t] of ms) b.muestra(x, y, z, t, OJO, extra);
  for (let i = 0; seca && b.chorreando && i < 400; i++) b.avanza(0.02);
  return b.termina();
}
const linea = (n: number, paso = 0.05): M[] => Array.from({ length: n }, (_, i) => [i * paso, 0, 0, i * 16]);
const quieto = (n: number, x = 0, y = 0, z = 0): M[] => Array.from({ length: n }, (_, i) => [x, y, z, i * 16]);
const puntos = (h: Hecho) => Array.from({ length: h.count }, (_, i) => new THREE.Vector3().fromArray(h.positions, i * 3));
const minY = (h: Hecho) => Math.min(...puntos(h).map((p) => p.y));

describe('Spray en el aire', () => {
  it('con la misma semilla sale igual, también cuando crece', () => {
    const chico = new Spray(pincel, 42, null, 16);
    for (const [x, y, z, t] of linea(80)) chico.muestra(x, y, z, t, OJO);
    expect(chico.version).toBeGreaterThan(0);
    expect(chico.termina()).toEqual(pinta(linea(80)));
  });
  it('un salto enorme no congela nada', () => {
    expect(pinta([[0, 0, 0, 0], [500, 0, 0, 16]]).count).toBeLessThan(2000);
  });
  it('despacio deja más pintura que rápido', () => {
    expect(pinta(linea(300, 0.01)).count).toBeGreaterThan(pinta(linea(30, 0.1)).count * 3);
  });
  it('quieto chorrea; sin goteo, nunca', () => {
    expect(minY(pinta(quieto(120)))).toBeLessThan(minY(pinta(quieto(120), { goteo: 0 })) - 0.3);
  });
  it('la gota sigue bajando después de soltar la válvula', () => {
    expect(minY(pinta(quieto(60), {}, null, {}, true))).toBeLessThan(minY(pinta(quieto(60), {}, null, {}, false)) - 0.2);
  });
  it('no hace rosario cuando la entrada va más lenta que la pantalla', () => {
    const doble: M[] = Array.from({ length: 40 }, (_, i) => [Math.floor(i / 2) * 0.1, 0, 0, i * 16]);
    let en = 0;
    let entre = 0;
    for (const p of puntos(pinta(doble, { cap: 'skinny', radio: 0.009 }))) {
      const f = (((p.x / 0.1) % 1) + 1) % 1;
      if (f < 0.1 || f > 0.9) en++;
      else if (f > 0.4 && f < 0.6) entre++;
    }
    expect(en).toBeLessThan(entre * 2);
  });
});

describe('Spray sobre una pieza', () => {
  const bola = superficieDe(new THREE.SphereGeometry(2, 64, 48));

  it('cada partícula se pega al modelo, con su normal hacia afuera', () => {
    const h = pinta(quieto(40, 0, 0, 2), { goteo: 0 }, bola);
    expect(h.count).toBeGreaterThan(300);
    puntos(h).forEach((p, i) => {
      expect(Math.abs(p.length() - 2)).toBeLessThan(0.02);
      const n = new THREE.Vector3(h.normals[i * 4], h.normals[i * 4 + 1], h.normals[i * 4 + 2]).normalize();
      expect(n.dot(p.normalize())).toBeGreaterThan(0.98);
    });
  });
  it('si no le da, no deja nada', () => {
    expect(pinta(quieto(60, 9, 9, 0), {}, bola).count).toBe(0);
  });
  it('la gota baja pegada a la curva', () => {
    const bajas = puntos(pinta(quieto(140, 0, 0.6, 1.9), {}, bola)).filter((p) => p.y < -0.3);
    expect(bajas.length).toBeGreaterThan(20);
    for (const p of bajas) expect(Math.abs(p.length() - 2)).toBeLessThan(0.03);
  });
  it('más cerca, el chorro cierra', () => {
    const ancho = (abre: number) => {
      const P = puntos(pinta(quieto(40, 0, 0, 2), { goteo: 0 }, bola, { abre }));
      return P.reduce((s, p) => s + Math.hypot(p.x, p.y), 0) / P.length;
    };
    expect(ancho(0.55)).toBeLessThan(ancho(1) * 0.7);
  });
  it('la plantilla solo deja pasar por su hueco', () => {
    const media: Plantilla = { centro: [0, 0, 2], u: [1, 0, 0], v: [0, 1, 0], radio: 1, deja: (x, y) => x > 0 && x < 1 && Math.abs(y) < 1 };
    const P = puntos(pinta(quieto(60, 0, 0, 2), {}, bola, { plantilla: media }));
    expect(P.length).toBeGreaterThan(200);
    for (const p of P) expect(p.x).toBeGreaterThan(-0.02);
  });
  it('la boquilla biselada deja una cinta a 45 grados', () => {
    const P = puntos(pinta(quieto(60), { cap: 'calligraphy', goteo: 0 }));
    const a = P.reduce((s, p) => s + Math.abs(p.x + p.y), 0);
    const b = P.reduce((s, p) => s + Math.abs(p.x - p.y), 0);
    expect(a).toBeGreaterThan(b * 3);
  });
});
