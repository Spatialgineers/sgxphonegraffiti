export const CASA = 'https://almacen.spatialgineers.com';

/** Los sistemas del Almacén y cómo los agrupa esta app. */
export const GRUPOS = [
  { id: 'fiesta', es: 'Fiesta', en: 'Festival' },
  { id: 'patio', es: 'Del patio', en: 'Backyard' },
  { id: 'casas', es: 'Casas', en: 'Buildings' },
  { id: 'taino', es: 'Taíno', en: 'Taíno' },
  { id: 'monte', es: 'Monte', en: 'Nature' },
  { id: 'gente', es: 'Gente', en: 'People' },
  { id: 'historia', es: 'Historia', en: 'History' },
  { id: 'vuelo', es: 'Naves', en: 'Aircraft' },
  { id: 'sgx', es: 'SGX', en: 'SGX' },
] as const;
export type GrupoId = (typeof GRUPOS)[number]['id'];

const SISTEMAS: Record<string, GrupoId> = {
  caretas: 'fiesta',
  navidad: 'fiesta',
  calle: 'patio',
  utileria: 'patio',
  camino: 'patio',
  casas: 'casas',
  cemies: 'taino',
  poderes: 'taino',
  flora: 'monte',
  fauna: 'monte',
  elenco: 'gente',
  historias: 'historia',
  obras: 'historia',
  claudecopter: 'vuelo',
  taller: 'sgx',
};
/** En «poderes» hay cosas de tres raíces: las que no son taínas van a su sitio. */
const DE_OTRO: Record<string, GrupoId> = { pava: 'patio', machete: 'patio', 'barril-bomba': 'fiesta', eslabon: 'historia', 'titulo-brawlrikua': 'sgx' };

export interface Pieza {
  id: string;
  nombre: string;
  sistema: string;
  grupo: GrupoId;
  /** Primer y último año, si la ficha los trae. */
  epoca: [number, number] | null;
  nota: string;
  texto: string;
  /** Triángulos del modelo detallado, para avisar de las pesadas. */
  tri: number;
}

/** Lo que se guarda en la copia y lo que hace falta de cada ficha. */
export interface Ficha {
  id: string;
  nombre: string;
  grupo?: string;
  epoca?: [number, number] | null;
  nota?: string;
  buscar?: string;
  triangulos?: number[] | number;
}

/** Las que salen primero, para que la primera pantalla sepa a Puerto Rico. */
export const PRIMERAS = [
  'careta-gallo', 'careta-iguaca', 'coqui', 'garita', 'cemi-orejon', 'pava', 'careta-reinita', 'criolla-balcon', 'piragua-sirope', 'careta-coqui',
  'cemi-sentado', 'cuatro', 'careta-juey', 'letrero-wepa', 'machete', 'careta-banda', 'cemi-cuclillas', 'guiro', 'careta-lagartijo', 'mesa-domino',
  'cemi-tres-puntas', 'locomotora-vapor', 'careta-highbot', 'chancleta-goma', 'cemi-dormido', 'careta-titan', 'barril-bomba', 'ficha-domino',
  'cemi-highbot', 'letrero-dale', 'caldero', 'flamboyan-1', 'highbot-casco', 'tiple', 'maracas', 'faro', 'patineta',
];

/** Highcoon solo sale con su introducción y sus enlaces (regla de marca), y aquí no caben. */
const FUERA = /highcoon/i;

/** Las caretas salen solo del generador de Brawlrikua (sistema «caretas»). Las sencillas de antes no se enseñan. */
const VIEJAS = /^(careta-vejigante|careta-loiza|vara-vejigante)$/;
/** Un enlace o un trabajo guardado con una de ésas abre la fina que le toca. */
export const deAhora = (id: string) => (id === 'careta-loiza' ? 'careta-juey' : VIEJAS.test(id) ? 'careta-gallo' : id);

export const llano = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** La gente del Almacén no trae época en la ficha: la dice su id (vecina-1918). */
function deSuNombre(id: string): [number, number] | null {
  const a = Number(/-(1\d{3})$/.exec(id)?.[1]);
  return a ? [a, a] : null;
}

export function arma(sistemas: Record<string, Ficha[]>): Pieza[] {
  const vistas = new Set<string>();
  const L: Pieza[] = [];
  for (const [sistema, fichas] of Object.entries(sistemas)) {
    const grupo = SISTEMAS[sistema];
    if (!grupo || !Array.isArray(fichas)) continue;
    for (const f of fichas) {
      if (!/^[a-z0-9-]{1,40}$/.test(f?.id ?? '') || typeof f.nombre !== 'string' || vistas.has(f.id) || FUERA.test(f.id) || VIEJAS.test(f.id)) continue;
      vistas.add(f.id);
      const nota = String(f.nota ?? '');
      L.push({
        id: f.id,
        nombre: f.nombre.slice(0, 60),
        sistema,
        grupo: (sistema === 'poderes' && DE_OTRO[f.id]) || grupo,
        epoca: Array.isArray(f.epoca) && f.epoca.length === 2 ? f.epoca : deSuNombre(f.id),
        nota: nota.length > 200 ? nota.slice(0, 199).replace(/\s+\S*$/, '') + '…' : nota,
        texto: llano([f.nombre, f.id, sistema, f.grupo, f.buscar, nota].join(' ')),
        tri: Number([f.triangulos ?? 0].flat()[0]) || 0,
      });
    }
  }
  const lugar = new Map(PRIMERAS.map((id, i) => [id, i]));
  return L.map((p, i) => ({ p, k: lugar.get(p.id) ?? 1000 + i })).sort((a, b) => a.k - b.k).map((x) => x.p);
}

/** Cómo más le dice la gente. */
const DICHO: Record<string, string> = {
  mask: 'careta', mascara: 'careta', carnaval: 'careta', hat: 'pava', sombrero: 'pava', frog: 'coqui', sapo: 'coqui', house: 'casa', home: 'casa',
  lighthouse: 'faro', train: 'locomotora', tren: 'locomotora', guitar: 'cuatro', guitarra: 'cuatro', drum: 'barril', tambor: 'barril', tree: 'arbol',
  palm: 'palma', flag: 'bandera', boat: 'yola', barco: 'yola', plane: 'nave', avion: 'nave', helicoptero: 'nave', robot: 'highbot', zapato: 'chancleta',
  shoe: 'chancleta', skate: 'patineta', church: 'ermita', iglesia: 'ermita', dog: 'perro', cow: 'vaca', bird: 'cotorra', pajaro: 'cotorra',
  sign: 'letrero', dominoes: 'domino', snowcone: 'piragua', machete: 'machete', stone: 'piedra', rock: 'piedra', sentry: 'garita', people: 'vecino',
};
const raiz = (p: string) => (p.length > 4 ? p.replace(/(es|s)$/, '') : p);

export function busca(L: Pieza[], texto: string, grupo: GrupoId | 'todo'): Pieza[] {
  const F = grupo === 'todo' ? L : L.filter((p) => p.grupo === grupo);
  const W = llano(texto).split(' ').filter((p) => p && !/^(de|del|la|el|los|las|un|una|y|the|a|of)$/.test(p));
  if (!W.length) return F;
  const vale = (p: Pieza) => {
    const nombre = llano(p.nombre + ' ' + p.id).split(' ');
    const todo = p.texto.split(' ');
    let s = 0;
    for (const w of W) {
      const r = raiz(w);
      const otra = DICHO[w];
      if (nombre.some((t) => t.startsWith(r))) s += 10;
      else if (otra && nombre.some((t) => t.startsWith(otra))) s += 8;
      else if (todo.some((t) => t.startsWith(r))) s += 2;
      else return 0;
    }
    return s;
  };
  return F.map((p) => ({ p, s: vale(p) })).filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.p);
}

export const fotoDe = (p: Pieza) => `${CASA}/mini/${p.sistema === 'elenco' ? 'personajes' : p.sistema}/${p.id}.webp`;
export const modeloDe = (id: string) => `${CASA}/pieza/${id}.glb`;

const NOMBRES = Object.keys(SISTEMAS);

/** La lista de hoy. La que no conteste se queda con lo que traía la copia. */
export async function traeVivo(copia: Record<string, Ficha[]>): Promise<Record<string, Ficha[]>> {
  const partes = await Promise.all(
    NOMBRES.map(async (s): Promise<[string, Ficha[]]> => {
      try {
        const r = await fetch(`${CASA}/piezas/${s}.json`, { signal: AbortSignal.timeout(12000) });
        const j = r.ok ? await r.json() : null;
        return [s, Array.isArray(j) && j.length ? j : copia[s] ?? []];
      } catch {
        return [s, copia[s] ?? []];
      }
    }),
  );
  return Object.fromEntries(partes);
}
