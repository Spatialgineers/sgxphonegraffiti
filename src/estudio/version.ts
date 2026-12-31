import { getT } from '../i18n';
import { avisa } from '../ui/toast';

/** Una pestaña abierta desde antes se entera de que se publicó otra versión cuando la persona vuelve a ella. */
export function vigilaVersion(): () => void {
  const pide = async (): Promise<string | null> => {
    try {
      const r = await fetch('./health', { cache: 'no-store' });
      return r.ok ? ((await r.json()).version ?? null) : null;
    } catch {
      return null;
    }
  };
  let mia: string | null = null;
  void pide().then((v) => (mia = v));
  const alVolver = async () => {
    if (document.hidden) return;
    const v = await pide();
    if (v && mia && v !== mia) avisa(getT().hayNueva, { boton: { texto: getT().actualiza, haz: () => location.reload() } });
    mia ??= v;
  };
  document.addEventListener('visibilitychange', alVolver);
  return () => document.removeEventListener('visibilitychange', alVolver);
}
