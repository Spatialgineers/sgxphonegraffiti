import { insiste } from './insiste';

/**
 * La cuenta de Google es una sola para el SGX Pass y para los presets. Firebase
 * baja cuando hace falta: al abrir el sello o los presets, o si la persona ya entró antes.
 */
async function trae() {
  const [{ initializeApp }, auth, fs, { default: config }] = await insiste(() =>
    Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite'), import('../firebase-applet-config.json')]),
  );
  const app = initializeApp(config);
  return { app, auth, fs, cuenta: auth.getAuth(app), db: fs.getFirestore(app, config.firestoreDatabaseId) };
}
export type Firebase = Awaited<ReturnType<typeof trae>>;

let abierto: Promise<Firebase> | null = null;
const esperan: ((f: Firebase) => void)[] = [];

export function abreFirebase(): Promise<Firebase> {
  abierto ??= trae().then(
    (f) => {
      esperan.splice(0).forEach((cb) => cb(f));
      return f;
    },
    (e) => {
      abierto = null; // se vuelve a intentar en el próximo toque
      throw e;
    },
  );
  return abierto;
}

/** Para quien necesita la cuenta, pero no tanto como para bajar Firebase por su lado. */
export const cuandoAbra = (cb: (f: Firebase) => void): void => void esperan.push(cb);
