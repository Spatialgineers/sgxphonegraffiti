import { create } from 'zustand';
import { fichaDeAzar } from './azar';
import { arma, traeVivo, type Ficha, type Pieza } from './indice';

interface AlmacenState {
  piezas: Pieza[];
  /** true cuando la lista es la de hoy y no la copia. */
  vivo: boolean;
}

export const useAlmacen = create<AlmacenState>(() => ({ piezas: [], vivo: false }));

let empezo = false;
/** Primero la copia, para que la lista salga al momento; después la de hoy. */
export async function abreAlmacen(): Promise<void> {
  if (empezo) return;
  empezo = true;
  let copia: Record<string, Ficha[]> = {};
  try {
    copia = await (await fetch('./almacen/copia.json')).json();
    useAlmacen.setState({ piezas: arma(copia) });
  } catch {
    /* sin copia: queda la lista en vivo */
  }
  const hoy = arma(await traeVivo(copia));
  if (hoy.length) useAlmacen.setState({ piezas: hoy, vivo: true });
}

export const piezaDe = (id: string) => useAlmacen.getState().piezas.find((p) => p.id === id) ?? fichaDeAzar(id);
