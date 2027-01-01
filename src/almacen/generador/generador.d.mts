/** Los tipos del generador de caretas y cemíes. El código va compilado al lado. */
import type { WebGLRenderer } from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface PideCareta {
  /** De quién son las manchas y los colores. */
  de: string;
  trad: 'dragon' | 'higuera';
  /** Cuál de las ocho redondas. */
  cara?: string;
  /** Los cuernos: con la misma, salen iguales. */
  semilla: number;
  colores: number;
}
/** Los bytes de un .glb. null si mientras se hacía se pidió otro. */
type Archivo = Promise<Uint8Array<ArrayBuffer> | null>;
export interface Generador {
  careta(p: PideCareta): Archivo;
  cemi(semilla: number): Archivo;
}
export function creaGenerador(o: { ren: WebGLRenderer; /** dónde están los moldes */ D: string; lector: GLTFLoader; obrero: (() => Worker) | null }): Generador;
export function recetaCemi(semilla: number): { forma: string; cara: string; materia: string };
