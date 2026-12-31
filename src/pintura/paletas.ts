export interface Paleta {
  id: string;
  es: string;
  en: string;
  /** hex, nombre en español, nombre en inglés */
  colores: [hex: string, es: string, en: string][];
}

/** Los colores del patio: cada paleta sale de algo que en Puerto Rico se reconoce de lejos. */
export const PALETAS: Paleta[] = [
  {
    id: 'jibaro',
    es: 'Jíbaro futurista',
    en: 'Future jíbaro',
    colores: [
      ['#FDCC0D', 'Amarillo SGX', 'SGX yellow'],
      ['#00DDFF', 'Cian de señal', 'Signal cyan'],
      ['#E3FF00', 'Limón neón', 'Neon lime'],
      ['#FF4A1C', 'Flamboyán', 'Flamboyán'],
      ['#D9B26A', 'Paja de pava', 'Pava straw'],
      ['#32527B', 'Azul de monte', 'Mountain blue'],
    ],
  },
  {
    id: 'vejigante',
    es: 'Vejigante',
    en: 'Vejigante',
    colores: [
      ['#E1121F', 'Rojo de Ponce', 'Ponce red'],
      ['#FFD000', 'Amarillo de comparsa', 'Parade yellow'],
      ['#0B0B0D', 'Negro', 'Black'],
      ['#00A650', 'Verde de Loíza', 'Loíza green'],
      ['#FF7A00', 'Anaranjado', 'Orange'],
      ['#FFFFFF', 'Blanco', 'White'],
    ],
  },
  {
    id: 'piragua',
    es: 'Piragua',
    en: 'Piragua',
    colores: [
      ['#E8003D', 'Frambuesa', 'Raspberry'],
      ['#FFB400', 'Parcha', 'Passion fruit'],
      ['#8A4B1F', 'Tamarindo', 'Tamarind'],
      ['#FF5C8A', 'Fresa', 'Strawberry'],
      ['#6A1FA8', 'Uva', 'Grape'],
      ['#FFF6E0', 'Coco', 'Coconut'],
    ],
  },
  {
    id: 'sanjuan',
    es: 'Viejo San Juan',
    en: 'Old San Juan',
    colores: [
      ['#2C6FB7', 'Azul adoquín', 'Cobblestone blue'],
      ['#F2A7A0', 'Rosa de balcón', 'Balcony pink'],
      ['#F0B63A', 'Ocre', 'Ochre'],
      ['#4FB79B', 'Verde agua', 'Sea green'],
      ['#C8502D', 'Teja', 'Roof tile'],
      ['#F7F2E7', 'Encalado', 'Whitewash'],
    ],
  },
  {
    id: 'monte',
    es: 'Monte adentro',
    en: 'Deep country',
    colores: [
      ['#1E7A3A', 'Hoja de plátano', 'Plantain leaf'],
      ['#7BC043', 'Quenepa', 'Quenepa'],
      ['#5A3A22', 'Café colao', 'Brewed coffee'],
      ['#B4552D', 'Barro', 'Clay'],
      ['#FFE28A', 'Guineo', 'Banana'],
      ['#9FD8E8', 'Neblina', 'Mist'],
    ],
  },
];

export const TODOS = PALETAS.flatMap((p) => p.colores);

export function nombreColor(hex: string, lang: 'es' | 'en'): string {
  const c = TODOS.find(([h]) => h.toLowerCase() === hex.toLowerCase());
  return c ? c[lang === 'es' ? 1 : 2] : hex.toUpperCase();
}
