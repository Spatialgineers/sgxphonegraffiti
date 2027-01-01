/** Los tipos del cargador de escenarios del Almacén. El código va compilado al lado. */
import type * as T from 'three';

type Trio = [number, number, number];
export interface FichaEscenario {
  id: string;
  nombre: string;
  hora: string;
  nota: string;
  triangulos: number;
  pisos: { x0: number; x1: number; y: number; macizo?: boolean }[];
  mirada: { niebla: number; desde: number; brillo: number; umbral: number; radio: number; neon: number; borde: Trio; frente: Trio };
}
export interface Escenario {
  ficha: FichaEscenario;
  grupo: T.Group;
  sol: T.DirectionalLight;
  u: Record<'uSol' | 'uSolC' | 'uNiebla', T.IUniform<T.Vector3>> & Record<'uAmb', T.IUniform<T.Vector3[]>> & Record<'uNeon' | 'uLuzT' | 'uMata' | 'uCieloT' | 'uViento', T.IUniform<number>>;
  mueve(dt: number, cam: T.Camera, segundos?: number): void;
  monta(m: unknown): Promise<void>;
  suelta(): void;
}
export function creaEscenarios(o?: { base?: string; mat?: string; px?: 512 | 1024; chico?: boolean }): { trae(id: string): Promise<Escenario> };
