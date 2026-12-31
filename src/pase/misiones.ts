import type { Pieza } from '../almacen/indice';
import type { CapType } from '../types/graffiti';

/** De cada id sale el id del pago en el libro de XP: no se cambia ni se reusa. Tope por misión: 80 XP. */
export const MISIONES = [
  { id: 'primer-trazo', xp: 20, es: 'Tira tu primer trazo', en: 'Spray your first line' },
  { id: 'tres-valvulas', xp: 40, es: 'Pinta con tres válvulas distintas', en: 'Paint with three different caps' },
  { id: 'plantilla', xp: 40, es: 'Pinta con una plantilla', en: 'Paint through a stencil' },
  { id: 'foto', xp: 40, es: 'Guarda la foto de tu obra', en: 'Save a photo of your piece' },
  { id: 'mano', xp: 60, es: 'Pinta con la mano, sin tocar nada', en: 'Paint with your hand, touching nothing' },
  { id: 'telefono', xp: 60, es: 'Usa el teléfono como lata', en: 'Use your phone as the can' },
  { id: 'vejigante', xp: 60, es: 'Ponle tres colores a una careta', en: 'Give a mask three colors' },
  { id: 'de-epoca', xp: 60, es: 'Pinta algo de antes de 1950', en: 'Paint something from before 1950' },
  { id: 'cinco-piezas', xp: 80, es: 'Pinta cinco piezas distintas del Almacén', en: 'Paint five different Almacén pieces' },
] as const;
export type MisionId = (typeof MISIONES)[number]['id'];

/** Lo que la persona lleva hecho en este equipo. */
export interface Bitacora {
  valvulas: CapType[];
  piezas: string[];
}

export interface TrazoHecho {
  cap: CapType;
  pieza: Pieza | null;
  con: 'mouse' | 'hand_ar' | 'phone_can';
  conPlantilla: boolean;
  colores: number;
}

/** Qué misiones cumple un trazo recién terminado. */
export function logros(t: TrazoHecho, b: Bitacora): { logradas: MisionId[]; bitacora: Bitacora } {
  const valvulas = [...new Set([...b.valvulas, t.cap])];
  const piezas = t.pieza ? [...new Set([...b.piezas, t.pieza.id])] : b.piezas;
  const logradas: MisionId[] = ['primer-trazo'];
  if (valvulas.length >= 3) logradas.push('tres-valvulas');
  if (t.conPlantilla) logradas.push('plantilla');
  if (t.con === 'hand_ar') logradas.push('mano');
  if (t.con === 'phone_can') logradas.push('telefono');
  if (t.pieza && /^careta-/.test(t.pieza.id) && t.colores >= 3) logradas.push('vejigante');
  if (t.pieza?.epoca && t.pieza.epoca[0] < 1950) logradas.push('de-epoca');
  if (piezas.length >= 5) logradas.push('cinco-piezas');
  return { logradas, bitacora: { valvulas, piezas } };
}
