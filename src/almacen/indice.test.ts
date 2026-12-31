import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alAzar, fichaDeAzar, leeAzar, recetaCareta } from './azar';
import { recetaCemi } from './generador/generador.mjs';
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

describe('Al azar', () => {
  it('con la misma semilla sale la misma, y el id dice qué es', () => {
    expect(recetaCareta(8231)).toEqual(recetaCareta(8231));
    expect(leeAzar('careta-azar-8231')).toEqual({ que: 'careta', n: 8231 });
    for (const malo of ['careta-gallo', 'careta-azar-', 'careta-azar-0', 'cemi-azar-10000', 'x-azar-3']) expect(leeAzar(malo)).toBeNull();
    for (let i = 0; i < 200; i++) expect(leeAzar(alAzar(i % 2 ? 'careta' : 'cemi'))).not.toBeNull();
  });

  it('sale de todo, y nunca Highcoon ni sus antifaces', () => {
    const caretas = Array.from({ length: 9999 }, (_, i) => recetaCareta(i + 1));
    expect(caretas.some((c) => c.de === 'highcoon')).toBe(false);
    expect(new Set(caretas.map((c) => c.cara ?? c.trad)).size).toBe(9);
    expect(new Set(caretas.map((c) => c.de)).size).toBe(8);
    for (let n = 1; n < 10000; n++) expect(['antifaz', 'mapache']).not.toContain(recetaCemi(n).cara);
  });

  it('trae su ficha, y dice que es diseño para un juego', () => {
    expect(fichaDeAzar('cemi-azar-12')).toMatchObject({ nombre: 'Cemí 12', grupo: 'taino' });
    expect(fichaDeAzar('cemi-azar-12')?.nota).toMatch(/no una pieza arqueológica/);
    expect(fichaDeAzar('coqui')).toBeNull();
  });
});
