// EL SGX PASS EN OTRA APP. Una cuenta de Google, un pase y un solo XP para el Summit, spatialgineers.com, La Plaza, el BATEY y Brawlrikua.
// El libro de XP vive en la base de la app del Summit y sus reglas mandan: aquí no hay llaves ni nada que confiar. No dibuja nada: dice cómo va y tú lo enseñas.
// `fs` es el módulo de Firestore que ya usa tu app: 'firebase/firestore' o 'firebase/firestore/lite'. Se prueba con los dos en scripts/rules-test/otraApp.mjs (repo summitxr).

/** La base del Summit, en el mismo proyecto de Firebase: getFirestore(app, BASE_SUMMIT). */
export const BASE_SUMMIT = 'ai-studio-sgxliveengine-630b78e7-0845-4046-9176-53bab53744ac';
/** 500 XP por nivel, igual en todas las apps. */
export const nivelDe = (xp) => Math.max(1, Math.floor((+xp || 0) / 500) + 1);
/** El mismo id que usa el Summit (src/lib/xpLedger.ts): uno por acción y persona, así una misión nunca paga dos veces. */
export function idEvento(uid, clave) {
  let a = 5381, b = 52711;
  for (let i = 0; i < clave.length; i++) { const c = clave.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; }
  return `${uid}_${((a >>> 0).toString(36) + (b >>> 0).toString(36)).slice(0, 16)}`;
}

const PAUSA = 1300; // el libro pide un segundo entre pagos
const duerme = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (x) => (Number.isFinite(+x) && +x > 0 ? Math.floor(+x) : 0);
const negado = (e) => /permission-denied/.test(e?.code || '');

/**
 * app: 'batey' → cobra en la categoría 'batey_quest' con la clave 'batey:<misión>'. La categoría tiene que estar en las reglas del Summit.
 * misiones: [{ id, xp }], hasta 80 XP cada una. Un id no se cambia ni se reusa: es lo que impide pagar dos veces.
 * alCambiar(estado, { pagado, sube }): cada vez que algo cambia. pagado: el XP que acaba de entrar; sube: si subió de nivel.
 */
export function creaPase({ fs, db, app, misiones, alCambiar = () => {}, caja = globalThis.localStorage }) {
  const CAT = `${app}_quest`, LLAVE = `sgx.pase.${app}`, conocidas = new Map(misiones.map((m) => [m.id, m]));
  const lee = () => { try { const x = JSON.parse(caja.getItem(LLAVE)); return { de: x?.de || null, hechas: (x?.hechas || []).filter((i) => conocidas.has(i)), pagadas: (x?.pagadas || []).filter((i) => conocidas.has(i)) }; } catch { return { de: null, hechas: [], pagadas: [] }; } };
  let g = lee(), yo = null, vez = 0, cobrando = false, espera = false;
  let e = { cual: 'fuera', nombre: '', codigo: '', tienePase: false, xp: 0, nivel: 1, cuentas: {} };
  const guarda = () => { try { caja.setItem(LLAVE, JSON.stringify(g)); } catch { /* ventana privada: dura lo que dure la página */ } };
  /** fuera, buscando, dentro o sinred; hechas y pagadas: ids de misiones; espera: hay XP ganado que el libro todavía no acepta. */
  const estado = () => ({ ...e, hechas: [...g.hechas], pagadas: yo ? [...g.pagadas] : [], espera });
  const di = (extra = {}) => alCambiar(estado(), { pagado: 0, sube: false, ...extra });
  const ref = (col, id) => fs.doc(db, col, id);

  async function registro(campo, valor) {
    const s = await fs.getDocs(fs.query(fs.collection(db, 'ticket_inquiries'), fs.where(campo, '==', valor), fs.limit(1))).catch(() => null);
    return s?.docs[0]?.data() || null;
  }

  /** Llámala en onAuthStateChanged de tu app, con la persona o con null. Una sesión anónima no viaja entre apps: cuenta como fuera. */
  async function de(user) {
    const esta = ++vez, u = user && !user.isAnonymous ? user : null;
    yo = null; espera = false;
    if (!u) { e = { cual: 'fuera', nombre: '', codigo: '', tienePase: false, xp: 0, nivel: 1, cuentas: {} }; di(); return; }
    // lo hecho sin cuenta es de quien entra primero; lo de otra cuenta no se le paga a esta
    if (g.de !== u.uid) { g = { de: u.uid, hechas: g.de ? [] : g.hechas, pagadas: [] }; guarda(); }
    e = { ...e, cual: 'buscando' }; di();
    try {
      const [porUid, perfil, libro, ya] = await Promise.all([
        registro('userId', u.uid),
        fs.getDoc(ref('pilot_profiles', u.uid)).catch(() => null),
        fs.getDoc(ref('xp_balance', u.uid)),
        // solo las que este equipo no sabe si están pagadas
        Promise.all(misiones.filter((m) => !g.pagadas.includes(m.id)).map(async (m) => ((await fs.getDoc(ref('xp_events', idEvento(u.uid, `${app}:${m.id}`)))).exists() ? m.id : null))),
      ]);
      const r = porUid || (u.email && u.emailVerified ? await registro('email', u.email) : null), p = perfil?.exists() ? perfil.data() : null;
      if (esta !== vez) return; // cambió la cuenta mientras se leía
      const xp = Math.max(num(libro.exists() && libro.data().total), num(p?.totalXp));
      g.pagadas = [...new Set([...g.pagadas, ...ya.filter(Boolean)])]; g.hechas = [...new Set([...g.hechas, ...g.pagadas])]; guarda();
      yo = u; e = { cual: 'dentro', nombre: String(r?.fullName || p?.nickname || u.displayName || ''), codigo: String(r?.referenceCode || ''), tienePase: !!r, xp, nivel: nivelDe(xp), cuentas: { ...(libro.exists() ? libro.data().counts : {}) } };
      di(); await cobra();
    } catch { if (esta === vez) { e = { ...e, cual: 'sinred' }; di(); } }
  }

  /** La persona logró una misión. Con cuenta, paga; sin cuenta, queda guardada y paga al entrar. Se puede llamar mil veces: cuenta una. */
  function logra(id) {
    if (!conocidas.has(id) || g.hechas.includes(id)) return false;
    g.hechas.push(id); guarda(); di(); void cobra(); return true;
  }

  async function paga(m, u) {
    const ev = ref('xp_events', idEvento(u.uid, `${app}:${m.id}`)), bal = ref('xp_balance', u.uid);
    return fs.runTransaction(db, async (t) => {
      const b = await t.get(bal), antes = num(b.exists() && b.data().total);
      if ((await t.get(ev)).exists()) return { xp: antes, pagado: 0 }; // ya se pagó en otro equipo
      t.set(ev, { uid: u.uid, key: `${app}:${m.id}`, category: CAT, xp: m.xp, at: fs.serverTimestamp() });
      if (b.exists()) t.update(bal, { total: fs.increment(m.xp), [`counts.${CAT}`]: fs.increment(1), lastEventId: ev.id, lastAt: fs.serverTimestamp() });
      else t.set(bal, { uid: u.uid, total: m.xp, spent: 0, counts: { [CAT]: 1 }, lastEventId: ev.id, lastSpendId: '', lastAt: fs.serverTimestamp() });
      return { xp: antes + m.xp, pagado: m.xp };
    });
  }

  /** Paga lo que falte, de una en una. Lo que no se pueda pagar ahora no se pierde: se intenta en la próxima visita. */
  async function cobra() {
    if (cobrando || !yo || espera) return;
    cobrando = true;
    try {
      for (let id; yo && (id = g.hechas.find((i) => !g.pagadas.includes(i)));) {
        const u = yo; let r;
        try { r = await paga(conocidas.get(id), u); }
        catch (x) {
          if (!negado(x)) throw x;
          await duerme(PAUSA + 300); // puede ser que otra app acabe de pagar: el segundo entre pagos es para todas
          try { r = await paga(conocidas.get(id), u); } catch (y) { if (!negado(y)) throw y; espera = true; di(); return; }
        }
        if (yo !== u) return;
        g.pagadas.push(id); guarda();
        const xp = Math.max(e.xp, r.xp), nivel = nivelDe(xp), sube = nivel > e.nivel; e = { ...e, xp, nivel }; di({ pagado: r.pagado, sube });
        if (r.pagado) await duerme(PAUSA);
      }
    } catch { /* sin conexión: queda guardado */ } finally { cobrando = false; }
  }
  globalThis.addEventListener?.('online', () => { void cobra(); });
  return { de, logra, cobra, estado };
}
