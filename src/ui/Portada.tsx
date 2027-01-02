import { Hand, Pointer, Presentation, Smartphone, SprayCan, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { cambia } from '../estudio/estudio';
import { abreEnlace } from '../estudio/telefono';
import { ponLang, useLang, useT } from '../i18n';

export function Portada() {
  const t = useT();
  const { lang } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const pasos = [[Pointer, t.p1, t.p1b], [Smartphone, t.p2, t.p2b], [Hand, t.p3, t.p3b]] as const;
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>('.acc')?.focus();
  }, []);
  const cierra = () => cambia({ visto: true });
  return (
    <dialog ref={ref} className="portada" aria-labelledby="portada-t" onClose={cierra}>
      <div className="cut portada__caja">
        <button type="button" className="icono portada__x" aria-label={t.cierra} onClick={cierra}>
          <X className="ico" />
        </button>
        <button type="button" className="portada__idioma" lang={lang === 'es' ? 'en' : 'es'} onClick={() => ponLang(lang === 'es' ? 'en' : 'es')}>
          {t.idioma}
        </button>
        <span className="dato">{t.pKick}</span>
        <h2 id="portada-t">
          <sgx-titulo>{t.pTitulo}</sgx-titulo>
        </h2>
        <p className="portada__lead">{t.pLead}</p>
        <ol>
          {pasos.map(([Icono, a, b]) => (
            <li key={a}>
              <Icono aria-hidden="true" />
              <div>
                <b>{a}</b>
                <p>{b}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="portada__acciones">
          <button type="button" className="cut acc" onClick={cierra}>
            <SprayCan className="ico" aria-hidden="true" />
            {t.pDale}
          </button>
          <button type="button" className="cut sec" onClick={() => (cambia({ panel: 'modos', modo: 'telefono' }), abreEnlace(), cierra())}>
            <Smartphone className="ico" aria-hidden="true" />
            {t.pTel}
          </button>
          <a className="cut sec portada__kiosko" href="?kiosko">
            <Presentation className="ico" aria-hidden="true" />
            {t.pKiosko}
          </a>
        </div>
      </div>
    </dialog>
  );
}
