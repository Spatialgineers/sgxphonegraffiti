import { create } from 'zustand';

export interface Aviso {
  id: number;
  texto: string;
  xp?: number;
  boton?: { texto: string; haz: () => void };
}
let proximo = 1;

export const useAvisos = create<{ avisos: Aviso[] }>(() => ({ avisos: [] }));
export const quitaAviso = (id: number) => useAvisos.setState((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) }));
/** Lo mismo dicho dos veces seguidas sale una vez. */
export function avisa(texto: string, mas: Omit<Aviso, 'id' | 'texto'> = {}): void {
  const id = proximo++;
  useAvisos.setState((s) => ({ avisos: [...s.avisos.filter((a) => a.texto !== texto).slice(-2), { id, texto, ...mas }] }));
  setTimeout(() => quitaAviso(id), mas.boton ? 5000 : 3000);
}
