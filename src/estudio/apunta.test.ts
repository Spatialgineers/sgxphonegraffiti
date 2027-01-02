import { describe, expect, it } from 'vitest';
import { Apunta } from './apunta';

type V = [number, number, number];
/** El mismo giro de la norma, aquí con matrices, para armar posturas y volver a ángulos. */
const mul = (a: number[][], b: number[][]) => a.map((f) => [0, 1, 2].map((j) => f[0] * b[0][j] + f[1] * b[1][j] + f[2] * b[2][j]));
const G = Math.PI / 180;
const Rx = (d: number) => [[1, 0, 0], [0, Math.cos(d * G), -Math.sin(d * G)], [0, Math.sin(d * G), Math.cos(d * G)]];
const Rz = (d: number) => [[Math.cos(d * G), -Math.sin(d * G), 0], [Math.sin(d * G), Math.cos(d * G), 0], [0, 0, 1]];
const angulos = (m: number[][]): V => {
  const b = Math.asin(Math.max(-1, Math.min(1, m[2][1])));
  return [Math.atan2(-m[0][1], m[1][1]) / G, b / G, Math.atan2(-m[2][0], m[2][2]) / G];
};
/** rumbo: hacia dónde mira la persona. alza: 90 de pie, 0 plano. vira: la pantalla, 0 o ±90. */
const postura = (rumbo: number, alza: number, vira: number) => mul(mul(Rz(rumbo), Rx(alza)), Rz(vira));
const aparato = (m: number[][], w: V): V => [0, 1, 2].map((i) => m[0][i] * w[0] + m[1][i] * w[1] + m[2][i] * w[2]) as V;

describe('El teléfono como lata', () => {
  for (const rumbo of [0, 90, 200])
    for (const vira of [0, 90, -90])
      for (const alza of [8, 45, 80])
        it(`mirando a ${rumbo}°, pantalla virada ${vira}°, alzado ${alza}°: derecha es derecha y arriba es arriba`, () => {
          const a = new Apunta();
          const base = postura(rumbo, alza, vira);
          a.gira(...angulos(base), vira);
          expect([a.x, a.y].map((n) => Math.abs(Math.round(n * 100)))).toEqual([0, 0]);
          a.gira(...angulos(postura(rumbo - 12, alza, vira)), vira);
          expect(a.x).toBeCloseTo(0.5, 1);
          expect(a.y).toBeCloseTo(0, 1);
          a.gira(...angulos(postura(rumbo, alza + 8.5, vira)), vira);
          expect(a.x).toBeCloseTo(0, 1);
          expect(a.y).toBeCloseTo(0.5, 1);
        });

  /** Una mano que va de un sitio a otro y para, con el ruido de un sensor. */
  const mueve = (a: Apunta, m: number[][], hacia: V, metros: number, seg: number, signo: 1 | -1) => {
    const dt = 1 / 60;
    let n = 7;
    const ruido = () => (((n = (n * 16807) % 2147483647) / 2147483647) * 2 - 1) * 0.06;
    for (let t = 0; t < seg + 0.6; t += dt) {
      const u = t / seg;
      const f = u < 1 ? (metros / seg ** 2) * (60 * u - 180 * u ** 2 + 120 * u ** 3) : 0;
      const w = hacia.map((h) => h * f + ruido()) as V;
      const s = (v: V) => v.map((x) => x * signo) as V;
      a.empuja(s(aparato(m, w)), s(aparato(m, [w[0], w[1], w[2] + 9.8])), dt);
    }
  };
  for (const signo of [1, -1] as const)
    for (const vira of [0, 90])
      it(`subir la mano sube la lata, y se queda donde paró (signo ${signo}, virada ${vira})`, () => {
        const m = postura(140, 70, vira);
        const a = new Apunta();
        a.gira(...angulos(m), vira);
        mueve(a, m, [0, 0, 1], 0.15, 0.6, signo);
        expect(a.y).toBeGreaterThan(0.4);
        expect(a.y).toBeLessThan(0.9);
        expect(Math.abs(a.x)).toBeLessThan(0.12);
        mueve(a, m, [0, 0, -1], 0.15, 0.6, signo);
        expect(Math.abs(a.y)).toBeLessThan(0.2);
      });

  it('quieta no se va, y agitarla no la mueve', () => {
    const m = postura(0, 60, 0);
    const a = new Apunta();
    a.gira(...angulos(m));
    for (let i = 0; i < 1200; i++) a.empuja([0.05 * Math.sin(i), 0.05, -0.04], [0, 8.5, 4.9], 1 / 60);
    expect(Math.hypot(a.x, a.y)).toBeLessThan(0.05);
    for (let i = 0; i < 60; i++) a.empuja([0, i % 8 < 4 ? 25 : -25, 0], [0, 8.5, 4.9], 1 / 60);
    expect(Math.hypot(a.x, a.y)).toBeLessThan(0.1);
  });

  it('pasarse de la orilla no deja la lata pegada', () => {
    const a = new Apunta();
    a.gira(...angulos(postura(0, 60, 0)));
    a.gira(...angulos(postura(-60, 60, 0)));
    expect(a.x).toBe(1);
    a.gira(...angulos(postura(-48, 60, 0)));
    expect(a.x).toBeCloseTo(0.5, 1);
  });
});
