import { insiste } from '../insiste';
import type { Pieza } from './indice';
import type { Generador, PideCareta } from './generador/generador.mjs';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Caretas y cemíes al azar, del generador de Brawlrikua. La semilla va en el id
 * (careta-azar-8231) y con la misma sale siempre la misma: por eso se guarda su
 * pintura, viaja al teléfono, entra en un preset y abre por enlace como cualquier otra pieza.
 */
export type Que = 'careta' | 'cemi';
const MAX = 9999;
export const leeAzar = (id: string): { que: Que; n: number } | null => {
  const m = /^(careta|cemi)-azar-([1-9]\d{0,3})$/.exec(id);
  return m ? { que: m[1] as Que, n: Number(m[2]) } : null;
};
export const alAzar = (que: Que): string => `${que}-azar-${1 + Math.floor(Math.random() * MAX)}`;

const ANIMALES = [
  ['iguaca', 'de la iguaca'], ['gallo', 'del gallo'], ['reinita', 'de la reinita'], ['juey', 'del juey'], ['lagartijo', 'del lagartijo'], ['coqui', 'del coquí'], ['highcoon', 'de Highcoon'], ['highbot', 'del Highbot'], ['titan', 'de TITAN'],
] as const;
const REDONDAS = [
  ['banda', 'Higüera'], ['gotas', 'Higüera'], ['gajos', 'Higüera'], ['risa', 'Higüera'], ['talla', 'Coco'], ['coco', 'Coco'], ['te', 'Coco'], ['sol', 'Coco'],
] as const;

/** Un azar que con la misma semilla da lo mismo. */
function dado(n: number): (caras: number) => number {
  let s = Math.imul(n, 2654435761) >>> 0;
  return (caras) => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * caras);
  };
}

export function recetaCareta(n: number): PideCareta & { nombre: string } {
  const d = dado(n);
  const dragon = d(100) < 45;
  const [cara, tipo] = REDONDAS[d(REDONDAS.length)];
  const [de, suyo] = ANIMALES[d(ANIMALES.length)];
  return { de, trad: dragon ? 'dragon' : 'higuera', ...(dragon ? {} : { cara }), semilla: d(1000), colores: d(5), nombre: `${dragon ? 'Dragón' : tipo} ${suyo}` };
}

/** Las que llevan la cara de Highcoon salen con su presentación. */
export const esDeHighcoon = (id: string): boolean => {
  const a = leeAzar(id);
  return a?.que === 'careta' ? recetaCareta(a.n).de === 'highcoon' : /highcoon/.test(id);
};

/** Su ficha, como la de las piezas del Almacén. */
export function fichaDeAzar(id: string): Pieza | null {
  const a = leeAzar(id);
  if (!a) return null;
  const careta = a.que === 'careta';
  return {
    id,
    nombre: `${careta ? recetaCareta(a.n).nombre : 'Cemí'} ${a.n}`,
    sistema: 'azar',
    grupo: careta ? 'fiesta' : 'taino',
    epoca: null,
    nota: careta ? 'Diseño para un juego. No copia la careta de ningún artesano. La hizo el generador de Brawlrikua.' : 'Diseño para un juego, no una pieza arqueológica. Lo talló el creador de cemíes de Brawlrikua.',
    texto: '',
    tri: 0,
  };
}

/* ---- el taller: con su propio dibujo aparte, para no tocar el de la escena. Se cierra solo si no se usa ---- */
interface Taller {
  g: Generador;
  cierra(): void;
}
let abierto: Promise<Taller> | null = null;
let cierre = 0;
let cola: Promise<unknown> = Promise.resolve();
let ultima = '';

async function abre(moldes: string, lector: GLTFLoader): Promise<Taller> {
  const [{ creaGenerador }, { WebGLRenderer }] = await Promise.all([import('./generador/generador.mjs'), import('three')]);
  const ren = new WebGLRenderer({ canvas: document.createElement('canvas'), powerPreference: 'high-performance' });
  let obrero: Worker | null = null;
  const g = creaGenerador({ ren, D: moldes, lector, obrero: () => (obrero = new Worker(new URL('./generador/obrero.mjs', import.meta.url), { type: 'module' })) });
  return {
    g,
    cierra() {
      obrero?.terminate();
      ren.dispose();
      ren.forceContextLoss();
    },
  };
}
const cierraTaller = () => {
  void abierto?.then((t) => t.cierra(), () => undefined);
  abierto = null;
};

/** El .glb de una pieza al azar. Van de una en una, y la que ya nadie espera no se hace. */
export function hazAzar(id: string, moldes: string, lector: GLTFLoader): Promise<ArrayBuffer> {
  ultima = id;
  const haz = async () => {
    const a = leeAzar(id);
    if (!a || ultima !== id) throw new Error(`Se pidió otra: ${id}`);
    clearTimeout(cierre);
    try {
      return await insiste(async () => {
        try {
          const { g } = await (abierto ??= abre(moldes, lector));
          const b = await (a.que === 'careta' ? g.careta(recetaCareta(a.n)) : g.cemi(a.n));
          if (!b) throw new Error(`No salió: ${id}`);
          return b.buffer;
        } catch (e) {
          cierraTaller();
          throw e;
        }
      }, [600]);
    } finally {
      cierre = window.setTimeout(cierraTaller, 60000);
    }
  };
  const va = cola.then(haz, haz);
  cola = va.catch(() => undefined);
  return va;
}
