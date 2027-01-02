import { Box, Camera, Clapperboard, Crosshair, Hand, Mountain, Palette, Play, Redo2, Smartphone, SprayCan, Trash2, Undo2, Vibrate, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type PointerEvent as PE } from 'react';
import { abreAlmacen } from '../almacen/almacen';
import { Apunta } from '../estudio/apunta';
import { llama, type Conexion } from '../estudio/linea';
import { ponLang, useLang, useT } from '../i18n';
import { enReloj } from '../kiosko/config';
import { TuFoto, type Carta } from '../kiosko/Foto';
import { recoge } from '../kiosko/obra';
import { useTk } from '../kiosko/textos';
import { nombreColor } from '../pintura/paletas';
import { DEFAULT_SPRAY_SETTINGS, type Accion, type PeerMessage, type PhoneRole, type SpraySettings } from '../types/graffiti';
import { Avisos, Filtros } from './Avisos';
import { MesaCtx } from './mesa';
import { PanelColor, PanelEscena, PanelLata, PanelPieza } from './Paneles';
import { Opciones } from './piezas';
import { avisa } from './toast';

type Seccion = 'pinta' | 'color' | 'lata' | 'pieza' | 'escena';
const PANELES: Record<Exclude<Seccion, 'pinta'>, ComponentType> = { color: PanelColor, lata: PanelLata, pieza: PanelPieza, escena: PanelEscena };
const vibra = (p: number | number[]) => void navigator.vibrate?.(p);

type Estado = 'busca' | 'listo' | 'vuelve' | 'falla' | 'previa';
interface Anfitrion {
  trazos: number;
  presion: number;
  cine: boolean;
  manos: boolean;
  kiosko?: Extract<PeerMessage, { type: 'host_sync' }>['kiosko'];
}

/** El enlace con la pantalla grande. Si se cae, vuelve a intentar solo. */
function useEnlace(host: string, rol: PhoneRole | null) {
  const [estado, setEstado] = useState<Estado>(host === 'demo' ? 'previa' : 'busca');
  const [s, setS] = useState<SpraySettings>(DEFAULT_SPRAY_SETTINGS);
  const [h, setH] = useState<Anfitrion>({ trazos: 0, presion: 1, cine: false, manos: false });
  const [fin, setFin] = useState<Carta | 'adios' | null>(null);
  const con = useRef<Conexion | null>(null);
  const tocado = useRef<Partial<Record<keyof SpraySettings, number>>>({});
  const rolRef = useRef(rol);
  rolRef.current = rol;

  const manda = useCallback((m: PeerMessage) => {
    if (con.current?.open) con.current.send(m);
  }, []);

  useEffect(() => {
    if (host === 'demo') return;
    let vivo = true;
    let reintento = 0;
    let fallas = 0;
    const conecta = () => {
      if (!vivo) return;
      let abrio = false;
      const c = llama(host, { t: new URLSearchParams(location.search).get('t') ?? '', yo: quienSoy() });
      con.current = c;
      c.on('open', () => {
        abrio = true;
        fallas = 0;
        setEstado('listo');
        vibra(30);
        if (rolRef.current) c.send({ type: 'role', role: rolRef.current });
      });
      c.on('data', (raw) => {
        const m = raw as PeerMessage;
        if (m?.type === 'foto' || m?.type === 'adios') {
          // El kiosko acabó el turno: se suelta el enlace y no se vuelve a pedir.
          vivo = false;
          setFin(m.type === 'foto' ? m : 'adios');
          vibra([40, 60, 40]);
          return m.type === 'foto' ? recoge(c, m) : c.close();
        }
        if (m?.type !== 'host_sync') return;
        // Lo que la persona está moviendo aquí no se lo pisa el eco de la pantalla.
        const ahora = Date.now();
        setS((antes) => Object.fromEntries(Object.entries(m.state).map(([k, v]) => [k, ahora - (tocado.current[k as keyof SpraySettings] ?? 0) < 600 ? antes[k as keyof SpraySettings] : v])) as unknown as SpraySettings);
        setH({ trazos: m.strokeCount, presion: m.canPressure, cine: m.replaying, manos: m.manos, kiosko: m.kiosko });
      });
      c.on('close', () => {
        if (!vivo || con.current !== c) return;
        con.current = null;
        fallas++;
        setEstado(abrio ? 'vuelve' : fallas > 1 ? 'falla' : 'busca');
        clearTimeout(reintento);
        reintento = window.setTimeout(conecta, Math.min(6000, 700 * fallas));
      });
    };
    conecta();
    // Al volver de otra app, se prueba ya.
    const alVolver = () => {
      if (document.hidden || con.current) return;
      clearTimeout(reintento);
      conecta();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      clearTimeout(reintento);
      document.removeEventListener('visibilitychange', alVolver);
      con.current?.close();
      con.current = null;
    };
  }, [host]);

  useEffect(() => {
    if (rol) manda({ type: 'role', role: rol });
  }, [rol, manda]);

  const pon = useCallback(
    (p: Partial<SpraySettings>) => {
      for (const k of Object.keys(p)) tocado.current[k as keyof SpraySettings] = Date.now();
      setS((x) => ({ ...x, ...p, ...(p.stencil === 'none' ? { stencilLocked: false } : {}) }));
      manda({ type: 'state', state: p });
      vibra(8);
    },
    [manda],
  );
  const t = useT();
  const hace = useCallback(
    (action: Accion) => {
      manda({ type: 'action', action });
      vibra(14);
      if (action === 'export') avisa(t.tFotoNota);
    },
    [manda, t],
  );
  return { estado, s, h, fin, manda, pon, hace };
}

/** Para que un evento reconozca al mismo teléfono si la página se recarga a mitad del turno. */
function quienSoy(): string {
  try {
    const k = 'sgx.rffiti.yo';
    const yo = sessionStorage.getItem(k) ?? Math.random().toString(36).slice(2, 14);
    sessionStorage.setItem(k, yo);
    return yo;
  } catch {
    return 'yo';
  }
}

type Permiso = { requestPermission?: () => Promise<'granted' | 'denied'> };
/** En iPhone hay que pedirlo desde un toque. */
async function pideMovimiento(): Promise<boolean> {
  try {
    for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent] as unknown as Permiso[]) {
      if (typeof E?.requestPermission === 'function' && (await E.requestPermission()) !== 'granted') return false;
    }
    return 'DeviceOrientationEvent' in window;
  } catch {
    return false;
  }
}

function Puerta({ alEntrar, evento }: { evento: boolean; alEntrar: (rol: PhoneRole, movimiento: boolean) => void }) {
  const t = useT();
  return (
    <div className="puerta">
      <div className="cut portada__caja">
        <h2>
          <sgx-titulo>{t.tTitulo}</sgx-titulo>
        </h2>
        <p className="portada__lead">{t.tLead}</p>
        <button
          type="button"
          className="cut acc"
          onClick={() =>
            void pideMovimiento().then((si) => {
              if (!si) avisa(t.tSinSensor);
              alEntrar('can_and_palette', si);
            })
          }
        >
          <Smartphone className="ico" aria-hidden="true" />
          {t.tLata}
        </button>
        {!evento && (
          <>
            <button type="button" className="cut sec" onClick={() => alEntrar('palette_only', false)}>
              <Palette className="ico" aria-hidden="true" />
              {t.tPaleta}
            </button>
            <p className="nota">{t.tPaletaNota}</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function Mando({ host }: { host: string }) {
  const t = useT();
  const { lang } = useLang();
  const [rol, setRol] = useState<PhoneRole | null>(null);
  const [modo, setModo] = useState<'mover' | 'pad'>('mover');
  const [seccion, setSeccion] = useState<Seccion>('pinta');
  const [tira, setTira] = useState(false);
  const { estado, s, h, fin, manda, pon, hace } = useEnlace(host, rol);
  const tk = useTk();
  const enEvento = h.kiosko;
  const tiraRef = useRef(false);
  const giro = useRef({ va: new Apunta(), hay: false });
  const punto = useRef<HTMLElement>(null);

  useEffect(() => void abreAlmacen(), []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const aprieta = (si: boolean) => {
    if (tiraRef.current === si) return;
    tiraRef.current = si;
    setTira(si);
    if (si) vibra(18);
    // Al soltar, se avisa ya: no se espera a que el sensor vuelva a hablar.
    const { va, hay } = giro.current;
    if (modo === 'mover' && hay) manda({ type: 'pad', x: va.x, y: va.y, isSpraying: si, lata: true });
  };

  // La lata: apunta con lo que se gira y lo que se mueve, y se agita de verdad.
  useEffect(() => {
    if (rol !== 'can_and_palette' || modo !== 'mover') return;
    let ultimo = 0;
    let agito = 0;
    let antes = 0;
    const { va } = giro.current;
    va.centra();
    const alGirar = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      giro.current.hay = true;
      // `window.orientation` es la que dice la verdad en iPhone y iPad.
      va.gira(e.alpha, e.beta, e.gamma, (window.orientation as number | undefined) ?? screen.orientation?.angle ?? 0);
      const ahora = performance.now();
      if (ahora - ultimo < 16) return;
      ultimo = ahora;
      manda({ type: 'pad', x: va.x, y: va.y, isSpraying: tiraRef.current, lata: true });
    };
    const alMover = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      const ahora = performance.now();
      const s = e.acceleration;
      if (s && s.x !== null) va.empuja([s.x, s.y ?? 0, s.z ?? 0], a && [a.x ?? 0, a.y ?? 0, a.z ?? 0], (ahora - antes) / 1000);
      antes = ahora;
      if (!a || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < 24 || ahora - agito < 850) return;
      agito = ahora;
      vibra([25, 45, 25]);
      hace('shake');
    };
    const alEsconder = () => document.hidden && aprieta(false);
    // Sin un solo dato del sensor en dos segundos, no hay sensor: se pinta con el dedo.
    const vigia = setTimeout(() => {
      if (giro.current.hay) return;
      setModo('pad');
      avisa(t.tSinSensor);
    }, 2000);
    window.addEventListener('deviceorientation', alGirar);
    window.addEventListener('devicemotion', alMover);
    document.addEventListener('visibilitychange', alEsconder);
    return () => {
      clearTimeout(vigia);
      window.removeEventListener('deviceorientation', alGirar);
      window.removeEventListener('devicemotion', alMover);
      document.removeEventListener('visibilitychange', alEsconder);
    };
  }, [rol, modo, manda]);

  // Que la pantalla no se apague mientras es la lata.
  useEffect(() => {
    if (!rol || !('wakeLock' in navigator)) return;
    let cerrojo: WakeLockSentinel | null = null;
    const pide = () => !document.hidden && navigator.wakeLock.request('screen').then((c) => (cerrojo = c), () => undefined);
    void pide();
    document.addEventListener('visibilitychange', pide);
    return () => {
      document.removeEventListener('visibilitychange', pide);
      void cerrojo?.release();
    };
  }, [rol]);

  const pad = (e: PE<HTMLDivElement>, si: boolean) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(-1, ((e.clientX - r.left) / r.width) * 2 - 1));
    const y = Math.min(1, Math.max(-1, 1 - ((e.clientY - r.top) / r.height) * 2));
    if (punto.current) Object.assign(punto.current.style, { left: `${(x + 1) * 50}%`, top: `${(1 - y) * 50}%` });
    tiraRef.current = si;
    setTira(si);
    manda({ type: 'pad', x, y, isSpraying: si });
  };

  const mesa = useMemo(() => ({ s, pon, hace, enCine: h.cine, remoto: true, sinPlantillas: h.kiosko ? !h.kiosko.plantillas : false }), [s, pon, hace, h.cine, h.kiosko]);
  const rotulo = { busca: t.tBusca, listo: t.tConectado, vuelve: t.tSe, falla: t.tFalla, previa: t.tPrevia }[estado];
  const teclas: [Seccion, LucideIcon, string][] = [
    ['pinta', Hand, t.kPinta],
    ['color', Palette, t.kColor],
    ['lata', SprayCan, t.kLata],
    ['pieza', Box, t.kPieza],
    ['escena', Mountain, t.kEscena],
  ].filter(([id]) => !enEvento || (id !== 'pieza' && id !== 'escena')) as [Seccion, LucideIcon, string][];
  const Panel = seccion === 'pinta' ? null : PANELES[seccion];
  if (fin)
    return (
      <main className="recoge" data-testid="mando-fin">
        {fin === 'adios' ? (
          <div className="recuerdo">
            <h2>
              <sgx-titulo>{tk.fin}</sgx-titulo>
            </h2>
            <p>{tk.finNota}</p>
          </div>
        ) : (
          <TuFoto carta={fin} />
        )}
        <Avisos />
      </main>
    );

  return (
    <MesaCtx.Provider value={mesa}>
      <main className="mando muelle" data-testid="mando" data-estado={estado} style={{ ['--color' as string]: s.color, ['--tono' as string]: '#00ddff' }}>
        <header className="estado">
          <h1>
            <img src="./brand/sgx-bolt.svg" alt="" width={24} height={24} />
            SGX-Rffiti
          </h1>
          <div className="fin">
            {enEvento && enEvento.queda !== null && <b className="mando__queda" data-poco={enEvento.queda <= 10}>{enReloj(enEvento.queda)}</b>}
            <span className={estado === 'listo' ? 'led' : 'led alerta'}>{estado === 'vuelve' || estado === 'falla' ? t.tBusca : rotulo}</span>
            <button type="button" className="icono idioma" aria-label={t.idioma} onClick={() => ponLang(lang === 'es' ? 'en' : 'es')}>
              {lang === 'es' ? 'EN' : 'ES'}
            </button>
          </div>
        </header>
        {!rol ? (
          <Puerta
            evento={new URLSearchParams(location.search).has('t')}
            alEntrar={(r, movimiento) => {
              setRol(r);
              setModo(movimiento ? 'mover' : 'pad');
            }}
          />
        ) : (
          <>
            <section className="mando__cuerpo">
              {(estado === 'vuelve' || estado === 'falla') && (
                <p className="falla" role="alert">
                  {rotulo}
                </p>
              )}
              {Panel ? (
                <div className="paneles">
                  <div className="panel" key={seccion}>
                    <Panel />
                  </div>
                </div>
              ) : (
                <div className="lata">
                  <Opciones
                    label={t.kPinta}
                    value={rol === 'palette_only' ? 'paleta' : modo}
                    onChange={(v) => {
                      aprieta(false);
                      if (v === 'paleta') return setRol('palette_only');
                      setRol('can_and_palette');
                      if (v === 'pad') return setModo('pad');
                      void pideMovimiento().then((si) => (si ? setModo('mover') : (setModo('pad'), avisa(t.tSinSensor))));
                    }}
                    options={[
                      { value: 'mover', label: t.tMover },
                      { value: 'pad', label: t.tPad },
                      ...(enEvento ? [] : [{ value: 'paleta', label: t.tPaleta }]),
                    ]}
                  />
                  <div className="lata__dice">
                    <i className="chapa" style={{ background: s.color }} />
                    <b>{nombreColor(s.color, lang)}</b>
                    <span className="dato">{t.trazos(h.trazos)}</span>
                  </div>
                  <div className="presion" role="meter" aria-label={t.presion} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(h.presion * 100)} data-baja={h.presion < 0.55}>
                    <i className="barra" style={{ ['--v' as string]: h.presion }} />
                    <button type="button" className="cut op" onClick={() => hace('shake')}>
                      <Vibrate className="ico" aria-hidden="true" />
                      {t.agita}
                    </button>
                  </div>
                  {rol === 'palette_only' && enEvento ? null : rol === 'palette_only' ? (
                    <div className="grupo lata__paleta">
                      <button type="button" className={h.manos ? 'cut sec' : 'cut acc'} onClick={() => hace('toggle_ar')}>
                        <Hand className="ico" aria-hidden="true" />
                        {h.manos ? t.camNo : t.camSi}
                      </button>
                      <button type="button" className="cut op ancho" onClick={() => hace('replay')}>
                        <Play className="ico" aria-hidden="true" />
                        {h.cine ? t.paraCine : t.verCine}
                      </button>
                      <button type="button" className="cut op ancho" onClick={() => hace('load_demo')}>
                        <Clapperboard className="ico" aria-hidden="true" />
                        {t.demo}
                      </button>
                    </div>
                  ) : modo === 'mover' ? (
                    <>
                      <button
                        type="button"
                        className="gatillo cut"
                        data-tira={tira}
                        aria-pressed={tira}
                        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), aprieta(true))}
                        onPointerUp={() => aprieta(false)}
                        onPointerCancel={() => aprieta(false)}
                        onContextMenu={(e) => e.preventDefault()}
                      >
                        <SprayCan aria-hidden="true" />
                        <span>{tira ? t.tSuelta : t.tAprieta}</span>
                      </button>
                      <button type="button" className="cut op ancho" onClick={() => (vibra(20), giro.current.va.centra(), avisa(t.calibrado))}>
                        <Crosshair className="ico" aria-hidden="true" />
                        {t.tCentro}
                      </button>
                      <p className="nota lata__nota">{t.tMoverNota}</p>
                    </>
                  ) : (
                    <div
                      className="gatillo pad cut"
                      data-testid="pad"
                      data-tira={tira}
                      onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), vibra(12), pad(e, true))}
                      onPointerMove={(e) => tiraRef.current && pad(e, true)}
                      onPointerUp={(e) => pad(e, false)}
                      onPointerCancel={(e) => pad(e, false)}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      <em ref={punto} />
                      <span>{t.tPadNota}</span>
                    </div>
                  )}
                </div>
              )}
            </section>
            <div className="mando__acciones">
              <button type="button" className="icono" aria-label={t.deshace} onClick={() => hace('undo')}>
                <Undo2 className="ico" />
              </button>
              <button type="button" className="icono" aria-label={t.rehace} onClick={() => hace('redo')}>
                <Redo2 className="ico" />
              </button>
              <button type="button" className="icono" aria-label={t.limpia} disabled={estado !== 'previa' && !h.trazos} onClick={() => hace('clear')}>
                <Trash2 className="ico" />
              </button>
              <button type="button" className="cut acc" onClick={() => hace(enEvento ? 'termina' : 'export')}>
                <Camera className="ico" aria-hidden="true" />
                {enEvento ? tk.termina : t.kFoto}
              </button>
            </div>
            <nav className="botonera" aria-label={t.secciones} style={{ ['--cols' as string]: teclas.length }}>
              {teclas.map(([id, Icono, r]) => (
                <button key={id} type="button" className="cut tecla" aria-expanded={seccion === id} onClick={() => (aprieta(false), setSeccion(id))}>
                  {id === 'color' ? <i className="chapa" style={{ background: s.color }} /> : <Icono className="ico" aria-hidden="true" />}
                  <span>{r}</span>
                </button>
              ))}
            </nav>
          </>
        )}
        <Avisos />
      </main>
      <Filtros />
    </MesaCtx.Provider>
  );
}
