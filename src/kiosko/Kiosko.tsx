import { Check, Hand, Pointer, RefreshCw, RotateCcw, RotateCw, Smartphone, SprayCan, Undo2, Vibrate } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { abreAlmacen, useAlmacen } from '../almacen/almacen';
import { cambia, gira, hace, nombreDeObra, pon, useEstudio } from '../estudio/estudio';
import { paraElTelefono } from '../estudio/linea';
import { enlaceDelMando } from '../estudio/telefono';
import { nombreDe, ponLang, useLang } from '../i18n';
import { nombreColor } from '../pintura/paletas';
import { STENCIL_LIST, type CapType } from '../types/graffiti';
import { Avisos, Filtros } from '../ui/Avisos';
import { useManos } from '../ui/Manos';
import { useMotor } from '../ui/motor';
import { Ajustes } from './Ajustes';
import { enReloj, type Config } from './config';
import './kiosko.css';
import { aAjustes, aEspera, arranca, corria, empieza, otra, pantallaCompleta, termina, toca, useKiosko } from './kiosko';
import { useTk } from './textos';

/** Los colores del turno: doce de las paletas de la casa que se distinguen de lejos. */
const COLORES = ['#FDCC0D', '#FF7A00', '#E1121F', '#FF5C8A', '#6A1FA8', '#2C6FB7', '#00DDFF', '#00A650', '#E3FF00', '#8A4B1F', '#FFFFFF', '#0B0B0D'];

export default function Kiosko() {
  const { fase, cfg } = useKiosko();
  const { s, archivo, manos, manosEstado, pieza, sitio } = useEstudio();
  const strokes = useEstudio((x) => x.tele.strokeCount);
  const { lang } = useLang();
  useAlmacen((a) => a.piezas);
  const hueco = useRef<HTMLDivElement>(null);
  const lienzo = useMotor(hueco);
  const { video, visor } = useManos();
  const nombre = nombreDeObra(s, archivo);

  useEffect(() => void abreAlmacen(), []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // Se recargó a mitad del evento (se fue la luz, o falló algo): vuelve solo a la espera.
  useEffect(() => {
    if (corria) void arranca();
  }, []);
  useEffect(() => {
    if (fase === 'ajustes') return;
    const alTocar = () => {
      toca();
      pantallaCompleta();
    };
    const no = (e: Event) => e.preventDefault();
    // Con el dedo, la pantalla completa solo se deja pedir al soltar.
    window.addEventListener('pointerdown', toca, true);
    window.addEventListener('pointerup', alTocar, true);
    window.addEventListener('keydown', toca);
    window.addEventListener('contextmenu', no);
    return () => {
      window.removeEventListener('pointerdown', toca, true);
      window.removeEventListener('pointerup', alTocar, true);
      window.removeEventListener('keydown', toca);
      window.removeEventListener('contextmenu', no);
    };
  }, [fase]);

  return (
    <main className="kio" data-testid="kiosko" data-fase={fase} data-pieza={pieza} data-sitio={sitio} data-strokes={strokes} data-abajo={cfg.plantillas ? 2 : 1}>
      <section className="escena" aria-label={nombre || 'SGX-Rffiti'} data-mueve="false">
        <video ref={video} className="cuarto" muted playsInline aria-hidden="true" />
        <div ref={lienzo} />
      </section>
      <div className="kio__hueco" ref={hueco}>
        <canvas ref={visor} className="visor" data-ve={manos && manosEstado === 'listo'} width={320} height={240} aria-hidden="true" />
      </div>
      {fase === 'ajustes' && <Ajustes />}
      {fase === 'espera' && <Espera cfg={cfg} />}
      {fase === 'turno' && <Turno cfg={cfg} nombre={nombre} />}
      {fase === 'final' && <Final cfg={cfg} nombre={nombre} />}
      {fase !== 'ajustes' && <Salida clave={cfg.clave} />}
      <Avisos />
      <Filtros />
    </main>
  );
}

function Idioma() {
  const { lang } = useLang();
  return (
    <button type="button" className="cut op kio__idioma" onClick={() => ponLang(lang === 'es' ? 'en' : 'es')}>
      {lang === 'es' ? 'English' : 'Español'}
    </button>
  );
}

function Espera({ cfg }: { cfg: Config }) {
  const t = useTk();
  const { estado, id } = useEstudio((x) => x.enlace);
  const cola = useKiosko((x) => x.cola);
  const maneras = [cfg.dedo, cfg.telefono, cfg.manos].filter(Boolean).length;
  return (
    <div className="espera">
      {/* Toda la pantalla empieza el turno, si se pinta con el dedo. */}
      {cfg.dedo && <button type="button" className="espera__toda" aria-label={cfg.llamada || t.llamada} onClick={() => empieza('dedo')} />}
      <header className="espera__cab">
        {cfg.evento && <span className="dato">{cfg.evento}</span>}
        {cfg.idioma === 'persona' && <Idioma />}
      </header>
      <div className="espera__pie">
        <div className="espera__llama">
          <h1>
            <sgx-titulo key={cfg.llamada || t.llamada}>{cfg.llamada || t.llamada}</sgx-titulo>
          </h1>
          <p>{t.lema}</p>
          {(cfg.dedo || cfg.manos) && (
            <div className="espera__teclas">
              {cfg.dedo && (
                <button type="button" className="cut acc" onClick={() => empieza('dedo')}>
                  <Pointer className="ico" aria-hidden="true" />
                  {t.conDedo}
                </button>
              )}
              {cfg.manos && (
                <button type="button" className={cfg.dedo ? 'cut sec' : 'cut acc'} onClick={() => empieza('manos')}>
                  <Hand className="ico" aria-hidden="true" />
                  {t.conManos}
                </button>
              )}
            </div>
          )}
        </div>
        {cfg.telefono && (estado === 'listo' || maneras === 1) && (
          <div className="cut espera__qr" data-estado={estado}>
            {estado === 'listo' ? (
              <QRCodeSVG key={cola} value={enlaceDelMando(id)} size={240} level="M" bgColor="#ffffff" fgColor="#05080f" marginSize={2} title={t.conTelNota} />
            ) : (
              <p className="led alerta">{t.telNo}</p>
            )}
            <b>
              <Smartphone className="ico" aria-hidden="true" />
              {t.conTel}
            </b>
            <span>{t.conTelNota}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Turno({ cfg, nombre }: { cfg: Config; nombre: string }) {
  const t = useTk();
  const { lang } = useLang();
  const { queda, corre, aviso, con } = useKiosko();
  const { s, pieza, manos, manosEstado, manosN } = useEstudio();
  const { strokeCount, canUndo, canPressure } = useEstudio((x) => x.tele);
  const conectado = useEstudio((x) => x.enlace.conectado);
  const enPieza = s.canvasMode === 'asset3d';
  const valvulas: [CapType, string][] = [['skinny', t.fina], ['fat', t.gorda], ['flare', t.nube], ['neon_uv', t.neon]];
  const parte = cfg.turno && queda !== null ? queda / cfg.turno : 1;
  const sinCamara = con === 'manos' && manosEstado === 'falla';
  // La cámara no abrió: se sigue con el dedo, sin perder el turno.
  useEffect(() => {
    if (sinCamara && cfg.dedo) useKiosko.setState({ con: 'dedo' });
  }, [sinCamara, cfg.dedo]);
  return (
    <div className="turno">
      <header className="turno__cab">
        <div className="turno__reloj" data-poco={queda !== null && queda <= 10} role="timer" aria-label={t.deTurno}>
          <b data-libre={queda === null || undefined}>{queda === null ? '∞' : enReloj(queda)}</b>
          <span>{queda === null ? t.sinReloj : corre ? t.deTurno : t.aPintar}</span>
          <i className="barra" style={{ ['--v' as string]: parte }} />
        </div>
        <span className="dato turno__pieza">{nombre}</span>
        {cfg.otra && (
          <button type="button" className="cut op" disabled={enPieza && pieza === 'cargando'} onClick={otra}>
            <RefreshCw className="ico" aria-hidden="true" />
            <span>{t.otra}</span>
          </button>
        )}
        <button type="button" className="cut acc" onClick={() => void termina()}>
          <Check className="ico" aria-hidden="true" />
          {t.listo}
        </button>
      </header>
      <p className="turno__ayuda" data-ve={!strokeCount}>
        {manos ? (manosEstado === 'listo' ? (manosN ? t.conManos : t.camara) : t.haciendo) : conectado ? t.conTelNota : t.dedoNota}
      </p>
      {enPieza && pieza === 'cargando' && (
        <div className="cut cargando" role="status">
          <span>{t.haciendo}</span>
          <b>{nombre}</b>
          <i className="barra" />
        </div>
      )}
      <footer className="turno__pie">
        {cfg.plantillas && (
          <div className="turno__fila" role="group" aria-label={t.plantilla}>
            {STENCIL_LIST.filter((x) => x.id !== 'custom_tag').map((x) => (
              <button key={x.id} type="button" className="cut op" aria-pressed={s.stencil === x.id} onClick={() => pon({ stencil: x.id })}>
                {nombreDe(x.id, lang)}
              </button>
            ))}
          </div>
        )}
        <div className="turno__mesa">
          <div className="turno__tintas" role="group" aria-label={t.colores}>
            {COLORES.map((c) => (
              <button key={c} type="button" aria-label={nombreColor(c, lang)} aria-pressed={s.color.toUpperCase() === c} style={{ ['--tinta-c' as string]: c }} onClick={() => pon({ color: c })} />
            ))}
          </div>
          <div className="turno__valvulas" role="group" aria-label={t.valvulas}>
            {valvulas.map(([id, n]) => (
              <button key={id} type="button" className="cut op" aria-pressed={s.capType === id} onClick={() => pon({ capType: id })}>
                {n}
              </button>
            ))}
          </div>
          <div className="turno__mandos">
            {enPieza && (
              <>
                <Tecla nombre={t.izq} haz={() => gira(-30)}><RotateCcw className="ico" /></Tecla>
                <Tecla nombre={t.der} haz={() => gira(30)}><RotateCw className="ico" /></Tecla>
              </>
            )}
            <Tecla nombre={t.agita} urge={canPressure < 0.55} haz={() => hace('shake')}><Vibrate className="ico" /></Tecla>
            <Tecla nombre={t.deshace} apagada={!canUndo} haz={() => hace('undo')}><Undo2 className="ico" /></Tecla>
          </div>
        </div>
      </footer>
      {aviso !== null && (
        <div className="sigues" role="alertdialog" aria-label={t.sigues} onPointerDown={() => cambia({})}>
          <b>{aviso}</b>
          <h2>{t.sigues}</h2>
          <p>{t.siguesNota}</p>
          <button type="button" className="cut acc" onClick={toca}>
            <SprayCan className="ico" aria-hidden="true" />
            {t.siSigo}
          </button>
        </div>
      )}
    </div>
  );
}

function Tecla({ nombre, haz, children, apagada, urge }: { nombre: string; haz: () => void; children: ReactNode; apagada?: boolean; urge?: boolean }) {
  return (
    <button type="button" className={urge ? 'cut op urge' : 'cut op'} aria-label={nombre} title={nombre} disabled={apagada} onClick={haz}>
      {children}
    </button>
  );
}

function Final({ cfg, nombre }: { cfg: Config; nombre: string }) {
  const t = useTk();
  const { foto, queda, con } = useKiosko();
  const { estado, id } = useEstudio((x) => x.enlace);
  if (!foto) return null;
  const url = `${paraElTelefono}?foto=${encodeURIComponent(id)}&t=${foto.cola}`;
  return (
    <div className="final">
      <figure>
        <img src={foto.url} alt={nombre} />
      </figure>
      <div className="final__lado">
        <h2>
          <sgx-titulo>{t.tuObra}</sgx-titulo>
        </h2>
        {estado === 'listo' ? (
          <div className="cut espera__qr">
            <QRCodeSVG value={url} size={260} level="M" bgColor="#ffffff" fgColor="#05080f" marginSize={2} title={t.llevatela} />
            <b>{con === 'telefono' ? t.yaLlego : t.llevatela}</b>
            <span>{t.escanea}</span>
          </div>
        ) : (
          <p className="falla">{t.sinEnlace}</p>
        )}
        <button type="button" className="cut acc" onClick={aEspera}>
          {t.proximo}
          <span className="final__queda">{queda ?? cfg.final}</span>
        </button>
      </div>
    </div>
  );
}

/** La salida escondida: tres segundos sobre el rayo, y la clave si la hay. */
function Salida({ clave }: { clave: string }) {
  const t = useTk();
  const [pide, setPide] = useState(false);
  const [va, setVa] = useState('');
  const [mala, setMala] = useState(false);
  const reloj = useRef(0);
  const suelta = () => clearTimeout(reloj.current);
  useEffect(() => suelta, []);
  // Si alguien la abrió sin querer, se cierra sola.
  useEffect(() => {
    if (!pide) return;
    const c = setTimeout(() => setPide(false), 15000);
    return () => clearTimeout(c);
  }, [pide, va]);
  const numero = (n: string) => {
    const x = (va + n).slice(0, 4);
    setMala(false);
    setVa(x);
    if (x.length < 4) return;
    if (x === clave) return aAjustes();
    setVa('');
    setMala(true);
  };
  return (
    <>
      <button
        type="button"
        className="salida"
        aria-label="SGX"
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId);
          suelta();
          reloj.current = window.setTimeout(() => (clave ? (setVa(''), setMala(false), setPide(true)) : aAjustes()), 3000);
        }}
        onPointerUp={suelta}
        onPointerCancel={suelta}
      >
        <img src="./brand/sgx-bolt.svg" alt="" draggable={false} width={34} height={34} />
      </button>
      {pide && (
        <div className="clave" role="dialog" aria-label={t.pideClave}>
          <div className="cut portada__caja">
            <h2>{t.pideClave}</h2>
            <p className="clave__va" data-mala={mala} role="status">{mala ? t.mala : '●'.repeat(va.length).padEnd(4, '○')}</p>
            <div className="clave__teclas">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
                <button key={n} type="button" className="cut op" onClick={() => numero(n)}>{n}</button>
              ))}
              <button type="button" className="cut op" onClick={() => setPide(false)}>{t.cierra}</button>
              <button type="button" className="cut op" onClick={() => numero('0')}>0</button>
              <button type="button" className="cut op" onClick={() => setVa(va.slice(0, -1))}>{t.borra}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
