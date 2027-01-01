import type { RecordedDab } from '../types/graffiti';
import type { Trazo } from '../pintura/pintura3d';
import { enKiosko } from '../kiosko/modo';

/**
 * Las obras viven en el equipo de la persona (IndexedDB): un registro por trazo
 * para lo 3D, y dos imágenes para el muro. Si el navegador no lo permite, se
 * pinta igual y solo se pierde al cerrar.
 */
type Tabla = 'trazos' | 'muro';
type Fila = Trazo & { pieza: string };

let abierta: Promise<IDBDatabase | null> | null = null;
function abre(): Promise<IDBDatabase | null> {
  // En un evento no se guarda la obra de nadie, ni sale la de quien montó el equipo.
  if (enKiosko) return Promise.resolve(null);
  abierta ??= new Promise((si) => {
    try {
      const r = indexedDB.open('sgx-rffiti', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('trazos', { keyPath: 'id' }).createIndex('pieza', 'pieza');
        r.result.createObjectStore('muro');
      };
      r.onsuccess = () => si(r.result);
      r.onerror = r.onblocked = () => si(null);
    } catch {
      si(null);
    }
  });
  return abierta;
}

async function con<T>(tabla: Tabla, modo: IDBTransactionMode, haz: (t: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  const db = await abre();
  if (!db) return null;
  return new Promise((si) => {
    try {
      const tx = db.transaction(tabla, modo);
      const r = haz(tx.objectStore(tabla));
      tx.oncomplete = () => si(r ? r.result : null);
      tx.onerror = tx.onabort = () => si(null);
    } catch {
      si(null);
    }
  });
}

export const guarda = (pieza: string, trazos: Trazo[]) =>
  con('trazos', 'readwrite', (t) => trazos.forEach((s) => void t.put({ ...s, pieza } satisfies Fila)));
export const quita = (ids: string[]) => con('trazos', 'readwrite', (t) => ids.forEach((id) => void t.delete(id)));
export const obraDe = async (pieza: string): Promise<Trazo[]> => {
  const filas = (await con<Fila[]>('trazos', 'readonly', (t) => t.index('pieza').getAll(pieza))) ?? [];
  return filas.sort((a, b) => (a.id < b.id ? -1 : 1));
};

export interface Muro {
  pintura: Blob;
  brillo: Blob;
  trazos: number;
  /** Cada toque de la lata, para el time-lapse. */
  dabs: RecordedDab[];
}
export const guardaMuro = (m: Muro | null) => con('muro', 'readwrite', (t) => void (m ? t.put(m, 'uno') : t.delete('uno')));
export const traeMuro = () => con<Muro>('muro', 'readonly', (t) => t.get('uno'));
