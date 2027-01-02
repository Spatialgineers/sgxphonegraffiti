import { Share2, SprayCan } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import { llama } from '../estudio/linea';
import { entrega } from '../estudio/foto';
import type { PeerMessage } from '../types/graffiti';
import './kiosko.css';
import { deja, ocupado, recoge, useObra } from './obra';
import { useTk } from './textos';

export type Carta = Extract<PeerMessage, { type: 'foto' }>;

/** La obra, ya en el teléfono de quien la pintó. */
export function TuFoto({ carta }: { carta: Carta }) {
  const t = useTk();
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([carta.datos], { type: 'image/jpeg' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [carta]);
  const { estado, obra } = useObra();
  const [pisa, setPisa] = useState(false);
  const [falla, setFalla] = useState(false);
  // La obra se queda en este teléfono solo si la persona la quiere seguir.
  const sigue = async (e: MouseEvent) => {
    if (estado !== 'lista' || !obra || falla) return;
    e.preventDefault();
    if (!pisa && (await ocupado(obra))) return setPisa(true);
    if (await deja(obra)) {
      const u = new URL(carta.enlace);
      u.searchParams.set('sigue', '1');
      location.href = u.href;
    }
    else setFalla(true);
  };
  const guarda = () => void entrega(new Blob([carta.datos], { type: 'image/jpeg' }), `sgx-rffiti-${new Date().toISOString().slice(0, 10)}.jpg`);
  return (
    <div className="recuerdo" data-testid="recuerdo">
      <h2>
        <sgx-titulo>{t.fTuya}</sgx-titulo>
      </h2>
      {carta.evento && <span className="dato">{carta.evento}</span>}
      {url && <img src={url} alt={carta.pieza} />}
      <button type="button" className="cut acc" onClick={guarda}>
        <Share2 className="ico" aria-hidden="true" />
        {t.fGuarda}
      </button>
      {/^https?:\/\//.test(carta.enlace) && new URL(carta.enlace).origin === location.origin && (
        <>
          {estado === 'viene' ? (
            <p className="led" role="status">
              {t.fViene}
            </p>
          ) : (
            <a className="cut sec" href={carta.enlace} onClick={(e) => void sigue(e)}>
              <SprayCan className="ico" aria-hidden="true" />
              {estado === 'lista' ? (pisa ? t.fPisaSi : t.fSigue) : t.fNueva}
            </a>
          )}
          <p role={pisa || falla ? 'alert' : undefined}>{falla ? t.fNoGuarda : pisa ? t.fPisa : estado === 'falla' ? t.fNoLlego : t.fPase}</p>
        </>
      )}
      <p className="nota">{t.fPrivada}</p>
    </div>
  );
}

/** ?foto=<pantalla>&t=<cola>: lo que abre el QR del final. */
export default function Foto({ host }: { host: string }) {
  const t = useTk();
  const [carta, setCarta] = useState<Carta | null>(null);
  const [falla, setFalla] = useState<'' | 'no' | 'red'>('');
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    const c = llama(host, { t: new URLSearchParams(location.search).get('t') ?? '', foto: 1 });
    const acaba = (f: () => void) => {
      if (!vivo) return;
      vivo = false;
      clearTimeout(tope);
      f();
    };
    const tope = window.setTimeout(() => acaba(() => setFalla('red')), 30000);
    c.on('data', (raw) => {
      const m = raw as PeerMessage;
      if (m?.type === 'foto') acaba(() => (setCarta(m), recoge(c, m)));
      else if (m?.type === 'adios') acaba(() => (setFalla('no'), c.close()));
    });
    c.on('close', () => acaba(() => setFalla('red')));
    return () => {
      vivo = false;
      clearTimeout(tope);
      c.close();
    };
  }, [host, vez]);
  return (
    <main className="recoge">
      {carta ? (
        <TuFoto carta={carta} />
      ) : (
        <div className="recuerdo">
          <h2>
            <sgx-titulo>SGX-Rffiti</sgx-titulo>
          </h2>
          {falla ? (
            <>
              <p className="falla" role="alert">
                {falla === 'no' ? t.fNo : t.fNoRed}
              </p>
              {falla === 'red' && (
                <button type="button" className="cut acc" onClick={() => (setFalla(''), setVez(vez + 1))}>
                  {t.fOtra}
                </button>
              )}
            </>
          ) : (
            <p className="led" role="status">
              {t.fBusca}
            </p>
          )}
        </div>
      )}
    </main>
  );
}
