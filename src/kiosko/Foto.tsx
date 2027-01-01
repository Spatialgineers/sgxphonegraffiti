import { Share2, SprayCan } from 'lucide-react';
import type { DataConnection, Peer } from 'peerjs';
import { useEffect, useState } from 'react';
import { abrePeer } from '../estudio/peer';
import { entrega } from '../estudio/foto';
import type { PeerMessage } from '../types/graffiti';
import './kiosko.css';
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
          <a className="cut sec" href={carta.enlace}>
            <SprayCan className="ico" aria-hidden="true" />
            {t.fSigue}
          </a>
          <p>{t.fPase}</p>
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
    let peer: Peer | null = null;
    let c: DataConnection | null = null;
    const cola = new URLSearchParams(location.search).get('t') ?? '';
    const tope = window.setTimeout(() => vivo && setFalla('red'), 25000);
    const acaba = (f: () => void) => {
      if (!vivo) return;
      clearTimeout(tope);
      f();
    };
    void abrePeer().then(
      (p) => {
        if (!vivo) return p.destroy();
        peer = p;
        p.on('error', () => acaba(() => setFalla('red')));
        p.on('open', () => {
          c = p.connect(host, { reliable: true, metadata: { t: cola, foto: 1 } });
          c.on('data', (raw) => {
            const m = raw as PeerMessage;
            if (m?.type === 'foto') acaba(() => (setFalla(''), setCarta(m)));
            else if (m?.type === 'adios') acaba(() => setFalla('no'));
            c?.close();
          });
        });
      },
      () => acaba(() => setFalla('red')),
    );
    return () => {
      vivo = false;
      clearTimeout(tope);
      peer?.destroy();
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
