import { CircleHelp, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cambia, deFabrica, useEstudio, type Calidad } from '../estudio/estudio';
import { ponLang, useLang, useT, type Lang } from '../i18n';
import { Cab, Interruptor, Opciones } from './piezas';
import { avisa } from './toast';

/** Lo de la app, no lo de la obra: idioma, sonido, imagen y ayuda. */
export function PanelAjustes() {
  const t = useT();
  const { lang } = useLang();
  const { suena, calidad } = useEstudio();
  const [llena, setLlena] = useState(!!document.fullscreenElement);
  const [seguro, setSeguro] = useState(false);
  useEffect(() => {
    const mira = () => setLlena(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', mira);
    return () => document.removeEventListener('fullscreenchange', mira);
  }, []);
  useEffect(() => {
    if (!seguro) return;
    const r = window.setTimeout(() => setSeguro(false), 4000);
    return () => clearTimeout(r);
  }, [seguro]);
  return (
    <>
      <div className="grupo">
        <Cab>{t.ajIdioma}</Cab>
        <Opciones<Lang>
          label={t.ajIdioma}
          value={lang}
          onChange={ponLang}
          options={[
            { value: 'es', label: 'Español' },
            { value: 'en', label: 'English' },
          ]}
        />
      </div>
      <div className="grupo">
        <Cab>{t.ajImagen}</Cab>
        <Opciones<Calidad>
          label={t.ajImagen}
          value={calidad}
          onChange={(v) => cambia({ calidad: v })}
          options={[
            { value: 'auto', label: t.ajAuto },
            { value: 'alta', label: t.ajAlta },
            { value: 'ligera', label: t.ajLigera },
          ]}
        />
        <p className="nota">{t.ajImagenNota[calidad]}</p>
        {document.fullscreenEnabled && (
          <Interruptor label={t.ajLlena} checked={llena} onChange={(v) => void (v ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => undefined)} />
        )}
      </div>
      <div className="grupo">
        <Cab>{t.ajSonido}</Cab>
        <Interruptor label={t.ajSuena} checked={suena} onChange={(v) => cambia({ suena: v })} />
      </div>
      <div className="grupo">
        <Cab>{t.ajAyuda}</Cab>
        <button type="button" className="cut sec ajustes__b" onClick={() => cambia({ visto: false })}>
          <CircleHelp className="ico" aria-hidden="true" />
          {t.ayuda}
        </button>
        <dl className="atajos">
          {t.ajAtajos.map(([k, que]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{que}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="grupo">
        <Cab>{t.ajFabrica}</Cab>
        <p>{t.ajFabricaNota}</p>
        <button
          type="button"
          className="cut sec ajustes__b"
          onClick={() => {
            if (!seguro) return setSeguro(true);
            setSeguro(false);
            deFabrica();
            avisa(t.ajFabricaYa);
          }}
        >
          <RotateCcw className="ico" aria-hidden="true" />
          {seguro ? t.ajSeguro : t.ajFabricaB}
        </button>
      </div>
    </>
  );
}
