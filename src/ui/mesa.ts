import { createContext, useContext } from 'react';
import type { Accion, SpraySettings } from '../types/graffiti';

/** Lo que un panel necesita para mandar. En la pantalla grande llega directo; en el teléfono, por el enlace. */
export interface Mesa {
  s: SpraySettings;
  pon(p: Partial<SpraySettings>): void;
  hace(a: Accion): void;
  enCine: boolean;
  remoto: boolean;
  /** En un evento que no las deja usar. */
  sinPlantillas?: boolean;
}
export const MesaCtx = createContext<Mesa>(null as never);
export const useMesa = () => useContext(MesaCtx);
