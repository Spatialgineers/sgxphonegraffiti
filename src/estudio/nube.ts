import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { create } from 'zustand';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { getT } from '../i18n';
import { DEFAULT_SPRAY_SETTINGS, type SpraySettings } from '../types/graffiti';
import { cambia, pon, useEstudio } from './estudio';
import {
  ID_REGEX,
  MAX_PRESETS_FETCH,
  PRESET_NAME_MAX,
  sanitizaNombrePreset,
  sanitizaStudioFields,
  sinMetaPreset,
  type SavedPreset,
} from './nubeSchema';

export { PRESET_NAME_MAX, type SavedPreset };

interface NubeState {
  authReady: boolean;
  user: User | null;
  cargando: boolean;
  guardando: boolean;
  error: string;
  presets: SavedPreset[];
}

export const useNube = create<NubeState>(() => ({
  authReady: false,
  user: null,
  cargando: false,
  guardando: false,
  error: '',
  presets: [],
}));

let iniciado = false;
let aplicandoRemoto = false;
let ultimoGuardado = '';
let timerSync = 0;

const esUsuarioVerificado = (u: User | null): u is User => !!u && !u.isAnonymous && u.emailVerified === true;

async function cargaDesdeNube(user: User): Promise<void> {
  if (!esUsuarioVerificado(user)) {
    useNube.setState({ presets: [], cargando: false, error: '' });
    return;
  }
  const uid = user.uid;
  const prefsPath = `users/${uid}/prefs/current`;
  const presetsPath = `users/${uid}/presets`;
  useNube.setState({ cargando: true, error: '' });

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'prefs', 'current'));
    if (snap.exists()) {
      const d = snap.data() as Record<string, unknown>;
      const fields = sanitizaStudioFields(
        {
          ...useEstudio.getState().s,
          ...(d as Partial<SpraySettings>),
        },
        uid,
      );
      aplicandoRemoto = true;
      pon(sinMetaPreset(fields));
      if (typeof d.soundEnabled === 'boolean') cambia({ suena: d.soundEnabled });
      ultimoGuardado = JSON.stringify({
        ...fields,
        soundEnabled: typeof d.soundEnabled === 'boolean' ? d.soundEnabled : useEstudio.getState().suena,
      });
      aplicandoRemoto = false;
    }
  } catch (error) {
    aplicandoRemoto = false;
    useNube.setState({ cargando: false, error: getT().nubeError });
    handleFirestoreError(error, OperationType.GET, prefsPath);
  }

  try {
    const q = query(collection(db, 'users', uid, 'presets'), where('ownerId', '==', uid), limit(MAX_PRESETS_FETCH));
    const listSnap = await getDocs(q);
    const presets: SavedPreset[] = listSnap.docs
      .map((item) => {
        const d = item.data() as Record<string, unknown>;
        const clean = sanitizaStudioFields({ ...DEFAULT_SPRAY_SETTINGS, ...(d as Partial<SpraySettings>) }, uid);
        const name = typeof d.name === 'string' ? sanitizaNombrePreset(d.name) : '';
        if (!name) return null;
        return { id: item.id, name, ...clean };
      })
      .filter((x): x is SavedPreset => x !== null);
    useNube.setState({ presets, cargando: false });
  } catch (error) {
    useNube.setState({ cargando: false, error: getT().nubeError });
    handleFirestoreError(error, OperationType.LIST, presetsPath);
  }
}

async function sincronizaPrefs(user: User): Promise<void> {
  if (!esUsuarioVerificado(user) || aplicandoRemoto) return;
  const uid = user.uid;
  const { s, suena } = useEstudio.getState();
  const payload = { ...sanitizaStudioFields(s, uid), soundEnabled: !!suena };
  const huella = JSON.stringify(payload);
  if (huella === ultimoGuardado) return;

  const path = `users/${uid}/prefs/current`;
  useNube.setState({ guardando: true, error: '' });
  try {
    await setDoc(doc(db, 'users', uid, 'prefs', 'current'), { ...payload, updatedAt: serverTimestamp() });
    ultimoGuardado = huella;
    useNube.setState({ guardando: false });
  } catch (error) {
    useNube.setState({ guardando: false, error: getT().nubeError });
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function abreNubeEstudio(): void {
  if (iniciado) return;
  iniciado = true;

  onAuthStateChanged(auth, (user) => {
    ultimoGuardado = '';
    useNube.setState({ authReady: true, user, error: '' });
    if (user && esUsuarioVerificado(user)) {
      void cargaDesdeNube(user).catch(() => undefined);
    } else {
      useNube.setState({ presets: [], cargando: false });
    }
  });

  useEstudio.subscribe((a, b) => {
    if (aplicandoRemoto || (a.s === b.s && a.suena === b.suena)) return;
    const { authReady, user } = useNube.getState();
    if (!authReady || !esUsuarioVerificado(user)) return;
    clearTimeout(timerSync);
    timerSync = window.setTimeout(() => {
      const current = useNube.getState().user;
      if (current && esUsuarioVerificado(current)) {
        void sincronizaPrefs(current).catch(() => undefined);
      }
    }, 1500);
  });
}

export async function entraConGoogle(): Promise<void> {
  useNube.setState({ error: '' });
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (/popup-closed|cancelled-popup/.test(code)) return;
    useNube.setState({ error: /unauthorized-domain/.test(code) ? getT().paseDominio : getT().paseFalla });
  }
}

export async function saleDeCuenta(): Promise<void> {
  clearTimeout(timerSync);
  ultimoGuardado = '';
  await signOut(auth);
  useNube.setState({ presets: [], error: '' });
}

export async function guardaPreset(rawName: string): Promise<boolean> {
  const user = useNube.getState().user;
  if (!esUsuarioVerificado(user)) return false;
  const name = sanitizaNombrePreset(rawName);
  if (!name) return false;

  const uid = user.uid;
  const presetId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  if (!ID_REGEX.test(presetId)) return false;

  const fields = sanitizaStudioFields(useEstudio.getState().s, uid);
  const path = `users/${uid}/presets/${presetId}`;
  useNube.setState({ guardando: true, error: '' });
  try {
    await setDoc(doc(db, 'users', uid, 'presets', presetId), {
      ...fields,
      name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nuevo: SavedPreset = { id: presetId, name, ...fields };
    useNube.setState((st) => ({ guardando: false, presets: [nuevo, ...st.presets].slice(0, MAX_PRESETS_FETCH) }));
    return true;
  } catch (error) {
    useNube.setState({ guardando: false, error: getT().nubeError });
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function borraPreset(presetId: string): Promise<void> {
  const user = useNube.getState().user;
  if (!esUsuarioVerificado(user) || !ID_REGEX.test(presetId)) return;
  const uid = user.uid;
  const path = `users/${uid}/presets/${presetId}`;
  useNube.setState({ guardando: true, error: '' });
  try {
    await deleteDoc(doc(db, 'users', uid, 'presets', presetId));
    useNube.setState((st) => ({ guardando: false, presets: st.presets.filter((p) => p.id !== presetId) }));
  } catch (error) {
    useNube.setState({ guardando: false, error: getT().nubeError });
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function aplicaPreset(preset: SavedPreset): void {
  pon(sinMetaPreset(preset));
}
