import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arma, busca, PRIMERAS } from './indice';

const L = arma(JSON.parse(readFileSync('public/almacen/copia.json', 'utf8')));
const primera = (q: string) => busca(L, q, 'todo')[0]?.id;

describe('Almacén', () => {
  it('trae todas las piezas, sin repetir', () => {
    expect(L.length).toBeGreaterThan(400);
    expect(new Set(L.map((p) => p.id)).size).toBe(L.length);
  });

  it('las que salen primero existen', () => {
    expect(L.slice(0, PRIMERAS.length).map((p) => p.id)).toEqual(PRIMERAS);
  });

  it('no enseña a Highcoon fuera de su sitio', () => {
    expect(L.filter((p) => /highcoon/i.test(p.id + p.nombre))).toEqual([]);
  });

  it('las caretas son solo las del generador, y los cemíes salen primero en su grupo', () => {
    const caretas = L.filter((p) => /careta/i.test(p.id));
    expect(caretas).toHaveLength(9);
    expect(caretas.every((p) => p.sistema === 'caretas')).toBe(true);
    expect(busca(L, '', 'fiesta').slice(0, 9).every((p) => p.sistema === 'caretas')).toBe(true);
    expect(busca(L, '', 'taino').slice(0, 12).every((p) => p.sistema === 'cemies')).toBe(true);
    expect(L.find((p) => p.id === 'pava')?.grupo).toBe('patio');
    expect(L.filter((p) => p.sistema === 'cemies')).toHaveLength(12);
  });

  it('busca como habla la gente: sin acentos, en plural y en inglés', () => {
    expect(primera('coquí')).toBe('coqui');
    expect(primera('lighthouse')).toMatch(/faro/);
    expect(busca(L, 'machetes', 'todo').map((p) => p.id)).toContain('machete');
    expect(busca(L, 'mask', 'todo')[0].id).toMatch(/careta/);
    expect(busca(L, 'zzzz', 'todo')).toEqual([]);
  });

  it('sabe de qué año es la gente', () => {
    expect(L.find((p) => p.id === 'vecina-1918')?.epoca).toEqual([1918, 1918]);
  });

  it('filtra por grupo', () => {
    expect(busca(L, '', 'taino').every((p) => p.grupo === 'taino')).toBe(true);
  });
});
