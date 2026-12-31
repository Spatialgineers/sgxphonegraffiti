import { create } from 'zustand';
import { getT } from '../i18n';
import { insiste } from '../insiste';
import { logros, MISIONES, type Bitacora, type MisionId, type TrazoHecho } from './misiones';
import { BASE_SUMMIT, creaPase, type EstadoPase } from './pase-sgx.mjs';

/** El mismo proyecto de Firebase de todas las apps del estudio. Es configuración pública, no una llave secreta. */
const FIREBASE = {
  projectId: 'gen-lang-client-0564995587',
  appId: '1:820027070342:web:790508789793a2948a3e07',
  apiKey: 'AIzaSyCe4suHK7La5ZFI_ex29yFO2_80fF_Oz9A',
  authDomain: 'gen-lang-client-0564995587.firebaseapp.com',
};
const LLAVE = 'sgx.pase.graffiti';
const BITACORA = 'sgx.graffiti.bitacora';
const ENTRO = 'sgx.graffiti.entro';

const fuera: EstadoPase = { cual: 'fuera', nombre: '', codigo: '', tienePase: false, xp: 0, nivel: 1, cuentas: {}, hechas: [], pagadas: [], espera: false };

interface PaseState {
  estado: EstadoPase;
  falla: string;
  /** Sube cada vez que entra XP, para encender el sello. */
  gano: { n: number; vez: number };
}
export const usePase = create<PaseState>(() => ({ estado: fuera, falla: '', gano: { n: 0, vez: 0 } }));

const lee = <T>(k: string, si: T): T => {
  try {
    return { ...si, ...JSON.parse(localStorage.getItem(k) ?? '{}') };
  } catch {
    return si;
  }
};
const pon = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ventana privada: dura lo que dure la página */
  }
};

/* ---- Firebase baja solo cuando hace falta: al abrir el sello, o si ya entró antes ---- */
type Nube = { pase: ReturnType<typeof creaPase>; entra: () => Promise<void>; sale: () => Promise<void> };
let nube: Promise<Nube> | null = null;

export function abreNube(): Promise<Nube> {
  nube ??= (async () => {
    const [{ initializeApp }, auth, fs] = await insiste(() => Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')]));
    const app = initializeApp(FIREBASE);
    const a = auth.getAuth(app);
    const pase = creaPase({
      fs,
      db: fs.getFirestore(app, BASE_SUMMIT),
      app: 'graffiti',
      misiones: MISIONES.map(({ id, xp }) => ({ id, xp })),
      alCambiar: (estado, { pagado }) =>
        usePase.setState((s) => ({ estado, falla: '', gano: pagado ? { n: pagado, vez: s.gano.vez + 1 } : s.gano })),
    });
    auth.onAuthStateChanged(a, (u) => {
      pon(ENTRO, { si: !!u });
      void pase.de(u);
    });
    return {
      pase,
      entra: async () => {
        try {
          await auth.signInWithPopup(a, new auth.GoogleAuthProvider());
        } catch (e) {
          const code = (e as { code?: string }).code ?? '';
          if (/popup-closed|cancelled-popup/.test(code)) return;
          usePase.setState({ falla: /unauthorized-domain/.test(code) ? getT().paseDominio : getT().paseFalla });
        }
      },
      sale: () => auth.signOut(a),
    };
  })().catch((e) => {
    nube = null; // se vuelve a intentar en el próximo toque
    throw e;
  });
  return nube;
}

/* ---- Misiones ---- */
type AlLograr = (m: (typeof MISIONES)[number]) => void;
let alLograr: AlLograr = () => {};

export function logra(id: MisionId): void {
  if (usePase.getState().estado.hechas.includes(id)) return;
  if (nube) void nube.then((n) => n.pase.logra(id)).catch(() => apunta(id));
  else apunta(id);
  alLograr(MISIONES.find((x) => x.id === id)!);
}

/** Sin Firebase cargado, se guarda como lo guarda el módulo del pase: al entrar, cobra. */
function apunta(id: string): void {
  const g = lee(LLAVE, { de: null as string | null, hechas: [] as string[], pagadas: [] as string[] });
  if (!g.hechas.includes(id)) pon(LLAVE, { ...g, hechas: [...g.hechas, id] });
  usePase.setState((s) => ({ estado: { ...s.estado, hechas: [...new Set([...s.estado.hechas, id])] } }));
}

export function alPintar(t: TrazoHecho & { pintura: number }): void {
  // Un toque suelto no es pintar.
  if (t.pintura < 250) return;
  const { logradas, bitacora } = logros(t, lee<Bitacora>(BITACORA, { valvulas: [], piezas: [] }));
  pon(BITACORA, bitacora);
  logradas.forEach(logra);
}

export function abrePase(alLogrado: AlLograr): void {
  alLograr = alLogrado;
  usePase.setState((s) => ({ estado: { ...s.estado, hechas: lee(LLAVE, { hechas: [] as string[] }).hechas } }));
  if (lee(ENTRO, { si: false }).si) void abreNube().catch(() => undefined);
}
