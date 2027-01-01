import { Brush, Box, Camera, CircleHelp, Eye, FlipHorizontal2, Hand, Mountain, Move3d, Palette, Pin, PinOff, Redo2, RotateCcw, RotateCw, Scan, SprayCan, Trash2, Undo2, Vibrate, Volume2, VolumeX, X, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { abreAlmacen, useAlmacen } from '../almacen/almacen';
import { leeAzar } from '../almacen/azar';
import { deAhora } from '../almacen/indice';
import { AerosolAudioEngine } from '../engine/audioEngine';
import { GraffitiSceneEngine } from '../engine/graffitiScene';
import { alEscoger } from '../estudio/ajustes';
import { alTrazo, cambia, elMotor, gira, hace, monta, nombreDeObra, pon, suena, useEstudio, type PanelId } from '../estudio/estudio';
import { abreNubeEstudio } from '../estudio/nube';
import { vigilaVersion } from '../estudio/version';
import { getT, ponLang, useLang, useT } from '../i18n';
import { abrePase } from '../pase/pase';
import { Avisos, Filtros } from './Avisos';
import { useManos } from './Manos';
import { MesaCtx } from './mesa';
import { PanelConecta } from './PanelConecta';
import { PanelColor, PanelEscena, PanelLata, PanelPieza } from './Paneles';
import { Portada } from './Portada';
import { Sello } from './Sello';
import { avisa } from './toast';

const PANELES: Record<PanelId, ComponentType> = { pieza: PanelPieza, lata: PanelLata, color: PanelColor, escena: PanelEscena, conecta: PanelConecta };

/** Una pieza por enlace: ?pieza=careta-gallo */
const pedida = new URLSearchParams(location.search).get('pieza');
if (pedida && /^[a-z0-9-]{1,40}$/.test(pedida)) pon(alEscoger(`a:${deAhora(pedida)}`));

abrePase((m) => {
  avisa(`${getT().mision}: ${m[useLang.getState().lang]}`, { xp: m.xp });
  suena.coqui();
});

function useTeclado() {
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const en = e.target as HTMLElement;
      if (en.closest('input:not([type=range]),select,textarea,dialog')) return;
      const k = e.key.toLowerCase();
      const { s, panel, sola, mueve } = useEstudio.getState();
      if (e.metaKey || e.ctrlKey) {
        if (k !== 'z' && k !== 'y') return;
        e.preventDefault();
        return hace(k === 'y' || e.shiftKey ? 'redo' : 'undo');
      }
      if (e.altKey || (en.matches('input') && k.startsWith('arrow'))) return;
      if (k === 'escape') {
        if (sola) cambia({ sola: false });
        else if (panel) {
          cambia({ panel: null });
          document.querySelector<HTMLElement>(`[data-t="${panel}"]`)?.focus();
        }
      } else if (k === 'h') cambia({ sola: !sola });
      else if (k === 'o' || k === 'v') cambia({ mueve: !mueve });
      else if (k === 'b') cambia({ mueve: false });
      else if (k === 'r') hace('reset_view');
      else if (k === 'l') hace('toggle_stencil_lock');
      else if (k === 'z') hace(e.shiftKey ? 'redo' : 'undo');
      else if (k === '[' || k === ']') pon({ stencilAngle: Math.max(-180, Math.min(180, s.stencilAngle + (k === '[' ? -10 : 10))) });
      else if (k === 'arrowleft') gira(-30);
      else if (k === 'arrowright') gira(30);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);
}

function useEstado(): { texto: string; alerta: boolean } {
  const t = useT();
  const { manos, manosEstado, manosN, enlace, mueve } = useEstudio();
  const { isSpraying, isReplaying, canPressure } = useEstudio((e) => e.tele);
  if (isReplaying) return { texto: t.eCine, alerta: false };
  if (canPressure < 0.55) return { texto: t.eBaja, alerta: true };
  if (isSpraying) return { texto: t.eTira, alerta: false };
  if (manos) return manosEstado === 'listo' ? { texto: manosN ? t.eManos(manosN) : t.eNoMano, alerta: !manosN } : { texto: manosEstado === 'falla' ? t.camFalla.split('.')[0] : t.camCarga, alerta: true };
  if (enlace.conectado) return { texto: enlace.rol === 'palette_only' ? t.ePaleta : t.eTel, alerta: false };
  return { texto: mueve ? t.eMueve : t.eListo, alerta: false };
}

/** Monta el motor y le dice cuánto tapan los paneles. */
function useMotor(hueco: React.RefObject<HTMLDivElement | null>) {
  const lienzo = useRef<HTMLDivElement>(null);
  const [perdido, setPerdido] = useState(false);
  if (perdido) throw new Error(getT().sinDibujo);
  useEffect(() => {
    const caja = lienzo.current!;
    const audio = new AerosolAudioEngine();
    const motor = new GraffitiSceneEngine(caja, useEstudio.getState().s, {
      onTelemetry: (tele) => cambia({ tele }),
      onSprayAudio: (va, s, fuerza) => audio.updateSpray(va, s.capType, s.pressure * fuerza),
      onReplayComplete: () => {
        audio.playReward();
        avisa(getT().cineFin);
      },
      onPieza: (pieza) => cambia({ pieza }),
      onSitio: (sitio) => cambia({ sitio }),
      onTrazo: alTrazo,
    });
    monta(motor, audio);
    // Si el equipo suelta el dibujo y no vuelve en cinco segundos, se dice.
    let suelto = 0;
    const alPerder = (e: Event) => (e.preventDefault(), (suelto = window.setTimeout(() => setPerdido(true), 5000)));
    const alVolver = () => clearTimeout(suelto);
    caja.addEventListener('webglcontextlost', alPerder, true);
    caja.addEventListener('webglcontextrestored', alVolver, true);
    const mide = () => {
      const a = caja.getBoundingClientRect();
      const b = hueco.current?.getBoundingClientRect();
      if (a.width && b?.width) motor.ponMargen({ arriba: b.top - a.top, izquierda: b.left - a.left, derecha: a.right - b.right, abajo: a.bottom - b.bottom });
    };
    const ojo = new ResizeObserver(mide);
    ojo.observe(caja);
    if (hueco.current) ojo.observe(hueco.current);
    mide();
    return () => {
      ojo.disconnect();
      clearTimeout(suelto);
      caja.removeEventListener('webglcontextlost', alPerder, true);
      caja.removeEventListener('webglcontextrestored', alVolver, true);
      monta(null, null);
      motor.dispose();
      audio.dispose();
    };
  }, [hueco]);
  return lienzo;
}

export default function Estudio() {
  const t = useT();
  const { lang } = useLang();
  const { s, panel, sola, mueve, suena: conSonido, pieza, sitio, archivo, manos, manosEstado, visto } = useEstudio();
  const { canUndo, canRedo, strokeCount, isReplaying, canPressure } = useEstudio((e) => e.tele);
  useAlmacen((a) => a.piezas); // el nombre de la pieza llega con la lista
  const nombre = nombreDeObra(s, archivo);
  const estado = useEstado();
  const [portada, setPortada] = useState(!visto);
  const hueco = useRef<HTMLDivElement>(null);
  const lienzo = useMotor(hueco);
  const { video, visor } = useManos();
  const rollo = useRef<HTMLDivElement>(null);
  useTeclado();

  useEffect(() => void abreAlmacen(), []);
  useEffect(() => abreNubeEstudio(), []);
  useEffect(vigilaVersion, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    rollo.current?.scrollTo(0, 0);
  }, [panel]);

  const mesa = useMemo(() => ({ s, pon, hace, enCine: isReplaying, remoto: false }), [s, isReplaying]);
  const teclas: [PanelId, LucideIcon, string][] = [
    ['pieza', Box, t.kPieza],
    ['lata', SprayCan, t.kLata],
    ['color', Palette, t.kColor],
    ['escena', Mountain, t.kEscena],
    ['conecta', Hand, t.kConecta],
  ];
  const Panel = panel && PANELES[panel];
  const enPieza = s.canvasMode === 'asset3d';

  return (
    <MesaCtx.Provider value={mesa}>
      <main
        className={sola ? 'aparato muelle sola' : 'aparato muelle'}
        data-mazo={panel ? 'abierto' : 'cerrado'}
        data-testid="sgx-studio"
        data-strokes={strokeCount}
        data-pieza={pieza}
        data-sitio={sitio}
        data-cine={isReplaying}
        style={{ ['--tono' as string]: '#00ddff' }}
      >
        <section className="escena" data-mueve={mueve} aria-label={nombre || 'SGX-Rffiti'}>
          <video ref={video} className="cuarto" data-ve={manos && s.wallPreset === 'ar_live'} muted playsInline aria-hidden="true" />
          <div ref={lienzo} />
        </section>

        <header className="estado">
          <h1>
            <img src="./brand/sgx-bolt.svg" alt="" width={26} height={26} />
            SGX-Rffiti
          </h1>
          <span className={estado.alerta ? 'led alerta estado__led' : 'led estado__led'}>{estado.texto}</span>
          <span className="dato estado__pieza">{nombre}</span>
          <div className="fin">
            {!sola && (
              <>
                <button type="button" className="icono" aria-label={conSonido ? t.sonidoSi : t.sonidoNo} title={conSonido ? t.sonidoSi : t.sonidoNo} aria-pressed={conSonido} onClick={() => cambia({ suena: !conSonido })}>
                  {conSonido ? <Volume2 className="ico" /> : <VolumeX className="ico" />}
                </button>
                <button type="button" className="icono" aria-label={t.ayuda} title={t.ayuda} onClick={() => setPortada(true)}>
                  <CircleHelp className="ico" />
                </button>
                <button type="button" className="icono idioma" aria-label={t.idioma} title={t.idioma} onClick={() => ponLang(lang === 'es' ? 'en' : 'es')}>
                  {lang === 'es' ? 'EN' : 'ES'}
                </button>
              </>
            )}
            <button type="button" className="icono" aria-label={sola ? t.ensena : t.esconde} title={`${sola ? t.ensena : t.esconde} (H)`} aria-pressed={sola} onClick={() => cambia({ sola: !sola })}>
              <Eye className="ico" />
            </button>
          </div>
        </header>

        <div className="libre">
          <div className="hueco" ref={hueco}>
            <canvas ref={visor} className="visor" data-ve={manos && manosEstado === 'listo'} width={320} height={240} aria-hidden="true" />
            {enPieza && pieza === 'cargando' && (
              <div className="cut cargando" role="status">
                <span>{leeAzar(s.assetId.slice(2)) ? t.haciendo : t.cargando}</span>
                <b>{nombre}</b>
                <i className="barra" />
              </div>
            )}
            {enPieza && pieza === 'error' && (
              <div className="cut cargando" role="alert">
                <p>{t.falla}</p>
                <button type="button" className="cut sec" onClick={() => elMotor()?.reintentaPieza()}>
                  {t.otra}
                </button>
              </div>
            )}
          </div>
          <div className="mandos">
            {s.stencil !== 'none' && (
              <div className="cut mandos__caja" role="group" aria-label={t.plantilla}>
                <button type="button" aria-label={s.stencilLocked ? t.suelta : t.fija} aria-pressed={s.stencilLocked} title={`${s.stencilLocked ? t.suelta : t.fija} (L)`} onClick={() => hace('toggle_stencil_lock')}>
                  {s.stencilLocked ? <PinOff className="ico" aria-hidden="true" /> : <Pin className="ico" aria-hidden="true" />}
                  <span>{s.stencilLocked ? t.suelta : t.fija}</span>
                </button>
                <button type="button" className="holgado" aria-label={t.alCentro} title={t.alCentro} onClick={() => hace('center_stencil')}>
                  <Scan className="ico" />
                </button>
                <button type="button" aria-label={t.quita} title={t.quita} onClick={() => pon({ stencil: 'none' })}>
                  <X className="ico" />
                </button>
              </div>
            )}
            <div className="cut mandos__caja" role="group" aria-label={`${t.pinta} / ${t.mueve}`}>
              <button type="button" aria-label={t.pinta} aria-pressed={!mueve} title={`${t.pintaTip} (B)`} onClick={() => cambia({ mueve: false })}>
                <Brush className="ico" aria-hidden="true" />
                <span>{t.pinta}</span>
              </button>
              <button type="button" aria-label={t.mueve} aria-pressed={mueve} title={`${t.mueveTip} (V)`} onClick={() => cambia({ mueve: true })}>
                <Move3d className="ico" aria-hidden="true" />
                <span>{t.mueve}</span>
              </button>
              <button type="button" className="extra" aria-label={t.centra} title={`${t.centra} (R)`} onClick={() => hace('reset_view')}>
                <Scan className="ico" />
              </button>
            </div>
            {enPieza && (
              <div className="cut mandos__caja extra">
                <button type="button" aria-label={t.izq} title={`${t.izq} (←)`} onClick={() => gira(-30)}>
                  <RotateCcw className="ico" />
                </button>
                <button type="button" aria-label={t.der} title={`${t.der} (→)`} onClick={() => gira(30)}>
                  <RotateCw className="ico" />
                </button>
              </div>
            )}
            <div className="cut mandos__caja">
              <button type="button" className={canPressure < 0.55 ? 'urge' : undefined} aria-label={t.agita} title={t.agita} onClick={() => hace('shake')}>
                <Vibrate className="ico" />
              </button>
              <button type="button" className="extra" aria-label={t.simetria} title={t.simetria} aria-pressed={s.symmetry !== 'off'} onClick={() => pon({ symmetry: s.symmetry === 'off' ? 'mirror_x' : 'off' })}>
                <FlipHorizontal2 className="ico" />
              </button>
              <button type="button" aria-label={t.deshace} title={`${t.deshace} (Z)`} disabled={!canUndo} onClick={() => hace('undo')}>
                <Undo2 className="ico" />
              </button>
              <button type="button" aria-label={t.rehace} title={`${t.rehace} (⇧Z)`} disabled={!canRedo} onClick={() => hace('redo')}>
                <Redo2 className="ico" />
              </button>
              <button type="button" aria-label={t.limpia} title={t.limpia} disabled={!strokeCount} onClick={() => hace('clear')}>
                <Trash2 className="ico" />
              </button>
            </div>
          </div>
        </div>

        <aside className="mazo" aria-label={teclas.find(([id]) => id === panel)?.[2]}>
          <div className="paneles">
            <div className="panel" ref={rollo} key={panel ?? 'nada'}>
              {Panel && <Panel />}
            </div>
          </div>
        </aside>

        <nav className="botonera" aria-label={t.secciones} style={{ ['--cols' as string]: 6 }}>
          {teclas.map(([id, Icono, rotulo]) => (
            <button key={id} type="button" className="cut tecla" data-t={id} aria-expanded={panel === id} onClick={() => cambia({ panel: panel === id ? null : id })}>
              {id === 'color' ? <i className="chapa" style={{ background: s.color }} /> : <Icono className="ico" aria-hidden="true" />}
              <span>{rotulo}</span>
            </button>
          ))}
          <button type="button" className="cut tecla principal" onClick={() => hace('export')}>
            <Camera className="ico" aria-hidden="true" />
            <span>{t.kFoto}</span>
          </button>
        </nav>
        <Avisos />
        <Sello guardado={sola || portada} />
      </main>
      <div className="marco" aria-hidden="true" />
      <Filtros />
      {portada && <Portada alCerrar={() => setPortada(false)} />}
    </MesaCtx.Provider>
  );
}
