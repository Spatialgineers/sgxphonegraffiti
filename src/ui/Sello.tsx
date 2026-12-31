import { useEffect, useRef } from 'react';
import { abreNube, usePase } from '../pase/pase';
import { MISIONES } from '../pase/misiones';
import { useLang } from '../i18n';

type SelloEl = HTMLElement & { datos: unknown; gana(n: number): void };

/** El sello oficial del SGX Pass: la misma pieza en todas las apps, servida por el Summit. */
export function Sello({ guardado }: { guardado: boolean }) {
  const ref = useRef<SelloEl>(null);
  const lang = useLang((s) => s.lang);
  const { estado, falla, gano } = usePase();

  useEffect(() => {
    const el = ref.current!;
    const abre = () => void abreNube().catch(() => undefined);
    const entra = () => void abreNube().then((n) => n.entra(), () => undefined);
    const sale = () => void abreNube().then((n) => n.sale(), () => undefined);
    el.addEventListener('sgx-pass:abre', abre);
    el.addEventListener('sgx-pass:entra', entra);
    el.addEventListener('sgx-pass:sale', sale);
    return () => {
      el.removeEventListener('sgx-pass:abre', abre);
      el.removeEventListener('sgx-pass:entra', entra);
      el.removeEventListener('sgx-pass:sale', sale);
    };
  }, []);

  useEffect(() => {
    let vale = true;
    void customElements.whenDefined('sgx-pass').then(() => {
      if (vale && ref.current) ref.current.datos = { ...estado, falla, misiones: MISIONES };
    });
    return () => {
      vale = false;
    };
  }, [estado, falla]);

  useEffect(() => {
    if (gano.vez) void customElements.whenDefined('sgx-pass').then(() => ref.current?.gana(gano.n));
  }, [gano]);

  useEffect(() => {
    ref.current?.toggleAttribute('guardado', guardado);
  }, [guardado]);

  return <sgx-pass ref={ref as never} app="graffiti" lang={lang} />;
}
