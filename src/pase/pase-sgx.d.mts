export interface EstadoPase {
  cual: 'fuera' | 'buscando' | 'dentro' | 'sinred';
  nombre: string;
  codigo: string;
  tienePase: boolean;
  xp: number;
  nivel: number;
  cuentas: Record<string, number>;
  hechas: string[];
  pagadas: string[];
  espera: boolean;
}
export const BASE_SUMMIT: string;
export function nivelDe(xp: number): number;
export function idEvento(uid: string, clave: string): string;
export function creaPase(o: {
  fs: unknown;
  db: unknown;
  app: string;
  misiones: { id: string; xp: number }[];
  alCambiar?: (s: EstadoPase, e: { pagado: number; sube: boolean }) => void;
  caja?: Pick<Storage, 'getItem' | 'setItem'>;
}): { de(user: unknown): Promise<void>; logra(id: string): boolean; cobra(): Promise<void>; estado(): EstadoPase };
