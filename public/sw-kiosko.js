// Solo para el modo kiosko: guarda lo que se va bajando, por si se cae el internet del evento.
// La página y el código se piden siempre primero a la red; lo guardado sale si la red no contesta. Al salir del kiosko, la app lo quita.
const CAJA = 'rffiti-kiosko-1';
const DE = /(^|\.)(spatialgineers\.com|googleapis\.com|gstatic\.com)$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const guarda = async (q, r) => {
  if (r.ok || r.type === 'opaque') await (await caches.open(CAJA)).put(q, r).catch(() => undefined);
};
self.addEventListener('fetch', (e) => {
  const q = e.request;
  const u = new URL(q.url);
  const mia = u.origin === location.origin;
  if (q.method !== 'GET' || q.headers.has('range') || !(mia || DE.test(u.hostname)) || /\/(health|puente(\/.*)?)$/.test(u.pathname)) return;
  // La base de datos y la cuenta no pasan por aquí.
  if (/firestore|identitytoolkit|securetoken/.test(u.hostname)) return;
  // Lo de assets/ y los modelos no cambian bajo el mismo nombre mientras dura un evento.
  const fijo = (mia && u.pathname.includes('/assets/')) || /^(cdn|almacen)\./.test(u.hostname);
  e.respondWith(
    (async () => {
      const guardado = await caches.match(q, { ignoreSearch: q.mode === 'navigate' });
      if (fijo && guardado) return guardado;
      try {
        const r = await fetch(q, guardado ? { signal: AbortSignal.timeout(6000) } : undefined);
        e.waitUntil(guarda(q, r.clone()));
        return r;
      } catch (falla) {
        if (guardado) return guardado;
        throw falla;
      }
    })(),
  );
});
