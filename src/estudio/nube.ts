import type { User } from 'firebase/auth';
import { create } from 'zustand';
import { abreFirebase, cuandoAbra, type Firebase } from '../firebase';
import { getT } from '../i18n';
import { DEFAULT_SPRAY_SETTINGS, type SpraySettings } from '../types/graffiti';
import { cambia, pon, useEstudio } from './estudio';
import { ID_REGEX, MAX_PRESETS_FETCH, PRESET_NAME_MAX, sanitizaNombrePreset, sanitizaStudioFields, sinMetaPreset, type SavedPreset } from './nubeSchema';

export { PRESET_NAME_MAX, type SavedPreset };

/** Los presets y el último ajuste de cada persona, en la base de esta app. Se entra con la cuenta del SGX Pass (pase.ts). */
interface NubeState {
  user: User | null;
  cargando: boolean;
  guardando: boolean;
  error: string;
  presets: SavedPreset[];
}
export const useNube = create<NubeState>(() => ({ user: null, cargando: false, guardando: false, error: '', presets: [] }));

const esVerificado = (u: User | null): u is User => !!u && !u.isAnonymous && u.emailVerified === true;
const deQuien = (): User | null => {
  const { user } = useNube.getState();
  return esVerificado(user) ? user : null;
};
/** Al registro va qué falló, nunca de quién es la cuenta. */
function falla(que: string, e: unknown): void {
  console.error('Nube:', que, (e as { code?: string }).code ?? e);
  useNube.setState({ cargando: false, guardando: false, error: getT().nubeError });
}

/* En un equipo nuevo se trae el último ajuste. Si aquí ya se pintó, o se llegó por un enlace, manda lo de aquí. */
let equipoNuevo = false;
let ultimo = '';
let reloj = 0;
/** La base no dejó guardar el ajuste (reglas sin publicar): no se insiste en cada cambio. */
let sinPermiso = false;

async function carga({ db, fs }: Firebase, uid: string): Promise<void> {
  useNube.setState({ cargando: true, error: '' });
  try {
    if (equipoNuevo) {
      equipoNuevo = false;
      const d = (await fs.getDoc(fs.doc(db, 'users', uid, 'prefs', 'current'))).data();
      if (d && useNube.getState().user?.uid === uid) {
        pon(sinMetaPreset(sanitizaStudioFields({ ...useEstudio.getState().s, ...(d as Partial<SpraySettings>) }, uid)));
        if (typeof d.soundEnabled === 'boolean') cambia({ suena: d.soundEnabled });
      }
    }
    const lista = await fs.getDocs(fs.query(fs.collection(db, 'users', uid, 'presets'), fs.where('ownerId', '==', uid), fs.limit(MAX_PRESETS_FETCH)));
    if (useNube.getState().user?.uid !== uid) return;
    const presets = lista.docs.flatMap((x): SavedPreset[] => {
      const d = x.data();
      const name = typeof d.name === 'string' ? sanitizaNombrePreset(d.name) : '';
      return name ? [{ id: x.id, name, ...sanitizaStudioFields({ ...DEFAULT_SPRAY_SETTINGS, ...(d as Partial<SpraySettings>) }, uid) }] : [];
    });
    useNube.setState({ presets, cargando: false });
  } catch (e) {
    falla('traer', e);
  }
}

async function guardaAjuste(): Promise<void> {
  const user = deQuien();
  if (!user || sinPermiso) return;
  const { s, suena } = useEstudio.getState();
  const datos = { ...sanitizaStudioFields(s, user.uid), soundEnabled: !!suena };
  const huella = JSON.stringify(datos);
  if (huella === ultimo) return;
  try {
    const { db, fs } = await abreFirebase();
    await fs.setDoc(fs.doc(db, 'users', user.uid, 'prefs', 'current'), { ...datos, updatedAt: fs.serverTimestamp() });
    ultimo = huella;
  } catch (e) {
    // Pasa solo y por detrás: no le tira un aviso a quien está pintando.
    sinPermiso = (e as { code?: string }).code === 'permission-denied';
    console.error('Nube: ajuste', (e as { code?: string }).code ?? e);
  }
}

let iniciado = false;
export function abreNubeEstudio(): void {
  if (iniciado) return;
  iniciado = true;
  equipoNuevo = !useEstudio.getState().visto && !new URLSearchParams(location.search).has('pieza');

  cuandoAbra((f) =>
    f.auth.onAuthStateChanged(f.cuenta, (user) => {
      clearTimeout(reloj);
      ultimo = '';
      sinPermiso = false;
      useNube.setState({ user, presets: [], cargando: false, error: '' });
      if (esVerificado(user)) void carga(f, user.uid);
    }),
  );
  useEstudio.subscribe((a, b) => {
    if ((a.s === b.s && a.suena === b.suena) || !deQuien()) return;
    clearTimeout(reloj);
    reloj = window.setTimeout(() => void guardaAjuste(), 4000);
  });
}

export async function guardaPreset(crudo: string): Promise<boolean> {
  const user = deQuien();
  const name = sanitizaNombrePreset(crudo);
  if (!user || !name) return false;
  const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const campos = sanitizaStudioFields(useEstudio.getState().s, user.uid);
  useNube.setState({ guardando: true, error: '' });
  try {
    const { db, fs } = await abreFirebase();
    await fs.setDoc(fs.doc(db, 'users', user.uid, 'presets', id), { ...campos, name, createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp() });
    useNube.setState((n) => ({ guardando: false, presets: [{ id, name, ...campos }, ...n.presets].slice(0, MAX_PRESETS_FETCH) }));
    return true;
  } catch (e) {
    falla('guardar', e);
    return false;
  }
}

export async function borraPreset(id: string): Promise<void> {
  const user = deQuien();
  if (!user || !ID_REGEX.test(id)) return;
  useNube.setState({ guardando: true, error: '' });
  try {
    const { db, fs } = await abreFirebase();
    await fs.deleteDoc(fs.doc(db, 'users', user.uid, 'presets', id));
    useNube.setState((n) => ({ guardando: false, presets: n.presets.filter((p) => p.id !== id) }));
  } catch (e) {
    falla('borrar', e);
  }
}

export const aplicaPreset = (p: SavedPreset): void => pon(sinMetaPreset(p));

// Para las pruebas: poner una cuenta de mentira sin entrar de verdad.
if (import.meta.env.MODE === 'development') Object.assign(window, { sgxNube: useNube });
