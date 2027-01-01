import { Clapperboard, Cloud, Crosshair, Dices, FlipHorizontal2, LogOut, Pin, PinOff, Play, RotateCcw, RotateCw, Search, Sparkles, Square, Trash2, Upload, Vibrate, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { piezaDe, useAlmacen } from '../almacen/almacen';
import { alAzar, esDeHighcoon, type Que } from '../almacen/azar';
import { busca, fotoDe, GRUPOS, type GrupoId, type Pieza } from '../almacen/indice';
import { alEscoger } from '../estudio/ajustes';
import { subeModelo, useEstudio } from '../estudio/estudio';
import { aplicaPreset, borraPreset, guardaPreset, PRESET_NAME_MAX, useNube } from '../estudio/nube';
import { nombreDe, useLang, useT } from '../i18n';
import { abreNube, usePase } from '../pase/pase';
import { PALETAS } from '../pintura/paletas';
import {
  CAP_LIST, esDelAlmacen, LIGHTING_LIST, PAINTABLE_ASSET_LIST, SGX_PALETTE, STAGE_LIST, STENCIL_LIST, STREET_PALETTE, SYMMETRY_LIST, WALL_LIST,
  type AssetSurfaceFinish, type CapType, type WallPreset,
} from '../types/graffiti';
import { useMesa } from './mesa';
import { Cab, Interruptor, Opciones, Regla } from './piezas';
import { avisa } from './toast';

const DE_A_CUANTAS = 48;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const grados = (v: number) => `${Math.round(v)}°`;
const mini = (que: string, id: string) => `${import.meta.env.BASE_URL}mini/${que}/${id}.webp`;

function Foto({ src, nombre, puesta, onClick, nota, clase }: { src: string; nombre: string; puesta: boolean; onClick: () => void; nota?: string; clase?: string }) {
  const [sin, setSin] = useState(false);
  return (
    <button type="button" className={`cut ${clase ?? ''}`} aria-pressed={puesta} title={nota} onClick={onClick}>
      {sin ? <div className="sinfoto" /> : <img src={src} alt="" loading="lazy" width={256} height={192} onError={() => setSin(true)} />}
      <span>{nombre}</span>
    </button>
  );
}

/* ================ Pieza ================ */
export function PanelPieza() {
  const t = useT();
  const { s, pon } = useMesa();
  return (
    <>
      <div className="grupo">
        <Cab>{t.donde}</Cab>
        <Opciones
          label={t.donde}
          value={s.canvasMode}
          onChange={(canvasMode) => pon({ canvasMode })}
          options={[
            { value: 'asset3d', label: t.mPieza },
            { value: 'wall', label: t.mMuro },
            { value: 'spatial3d', label: t.mAire },
          ]}
        />
      </div>
      {s.canvasMode === 'asset3d' && <DelAlmacen />}
      {s.canvasMode === 'wall' && <Muros />}
      {s.canvasMode === 'spatial3d' && <p>{t.aireNota}</p>}
    </>
  );
}

function Muros() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon } = useMesa();
  const grupos: [string, (w: { sourceTag: string }) => boolean][] = [
    [t.gPR, (w) => w.sourceTag === 'PUERTO RICO'],
    [t.gCalle, (w) => w.sourceTag === 'PROCEDURAL' || w.sourceTag === 'POLY HAVEN'],
    [t.gSGX, (w) => w.sourceTag === 'SGX MCP'],
  ];
  return grupos.map(([nombre, es]) => (
    <div className="grupo" key={nombre}>
      <Cab>{nombre}</Cab>
      <div className="fotos anchas">
        {WALL_LIST.filter(es).map((w) => (
          <Foto key={w.id} src={mini('muro', w.id)} nombre={nombreDe(w.id, lang)} puesta={s.wallPreset === w.id} onClick={() => pon({ wallPreset: w.id as WallPreset })} />
        ))}
      </div>
    </div>
  ));
}

function DelAlmacen() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon, remoto } = useMesa();
  const { piezas, vivo } = useAlmacen();
  const [texto, setTexto] = useState('');
  const [grupo, setGrupo] = useState<GrupoId | 'todo'>('todo');
  const [tope, setTope] = useState(DE_A_CUANTAS);
  const L = useMemo(() => busca(piezas, texto, grupo), [piezas, texto, grupo]);
  const puestaId = esDelAlmacen(s.assetId) ? s.assetId.slice(2) : '';
  const puesta = puestaId ? piezaDe(puestaId) : null;
  const abre = (p: Pieza) => pon(alEscoger(`a:${p.id}`));
  const capas: AssetSurfaceFinish[] = ['original', 'encalado', 'clay_primer', 'sgx_metal', 'chrome'];

  return (
    <>
      <div className="grupo">
        <label className="buscador">
          <Search className="ico" aria-hidden="true" />
          <input className="cut campo" type="search" value={texto} placeholder={t.busca} aria-label={t.busca} onChange={(e) => (setTexto(e.target.value), setTope(DE_A_CUANTAS))} />
        </label>
        <div className="tira" role="group" aria-label="SGX Almacén">
          {[{ id: 'todo' as const, es: t.todo, en: t.todo }, ...GRUPOS].map((g) => (
            <button key={g.id} type="button" className="cut op" aria-pressed={grupo === g.id} onClick={() => (setGrupo(g.id), setTope(DE_A_CUANTAS))}>
              {g[lang]}
            </button>
          ))}
        </div>
        <button type="button" className="cut op ancho" disabled={!L.length} onClick={() => abre(L[Math.floor(Math.random() * L.length)])}>
          <Dices className="ico" aria-hidden="true" />
          {t.suerte}
        </button>
      </div>
      <AlAzar />
      {puesta && (
        <div className="ahora">
          <b>{puesta.nombre}</b>
          {puesta.epoca && <span className="dato">{t.anos(...puesta.epoca)}</span>}
          <p lang="es">{puesta.nota}</p>
          {esDeHighcoon(puesta.id) && (
            <p>
              {t.highcoon}{' '}
              <a href="https://www.instagram.com/highcoonvibes/" target="_blank" rel="noreferrer">
                @Highcoonvibes
              </a>
            </p>
          )}
        </div>
      )}
      <div className="grupo">
        <div className="cuenta">
          <span className="dato">{t.piezas(L.length)}</span>
          <span className={vivo ? 'led' : 'led alerta'}>{vivo ? t.vivo : t.copia}</span>
        </div>
        <div className="fotos">
          {L.slice(0, tope).map((p) => (
            <Foto key={p.id} src={fotoDe(p)} nombre={p.nombre} nota={p.nota || undefined} puesta={p.id === puestaId} onClick={() => abre(p)} />
          ))}
        </div>
        {!L.length && piezas.length > 0 && <p>{t.nada}</p>}
        {L.length > tope && (
          <button type="button" className="cut sec" onClick={() => setTope(tope + DE_A_CUANTAS)}>
            {t.mas}
          </button>
        )}
      </div>
      <div className="grupo">
        <Cab>{t.marca}</Cab>
        <div className="fotos">
          {PAINTABLE_ASSET_LIST.map((a) => (
            <Foto key={a.id} src={mini('casa', a.id)} nombre={nombreDe(a.id, lang)} puesta={s.assetId === a.id} onClick={() => pon(alEscoger(a.id))} />
          ))}
        </div>
      </div>
      {!remoto && <Tuyo />}
      <div className="grupo">
        <Cab>{t.capa}</Cab>
        <Opciones label={t.capa} n={2} value={s.assetFinish} onChange={(assetFinish) => pon({ assetFinish })} options={capas.map((c) => ({ value: c, label: nombreDe(c === 'chrome' ? 'capa:chrome' : c, lang) }))} />
        <Regla label={t.giro} value={s.assetRotationY} min={-180} max={180} step={1} format={grados} onChange={(assetRotationY) => pon({ assetRotationY, assetAutoRotate: false })} />
        <Interruptor label={t.giraSolo} checked={s.assetAutoRotate} onChange={(assetAutoRotate) => pon({ assetAutoRotate })} />
        <Interruptor label={t.lineas} checked={s.assetWireframe} onChange={(assetWireframe) => pon({ assetWireframe })} />
      </div>
    </>
  );
}

/** El generador de Brawlrikua: cada toque, una careta o un cemí que no existía. */
function AlAzar() {
  const t = useT();
  const { s, pon, remoto } = useMesa();
  const azares = useEstudio((e) => e.azares);
  const haciendo = useEstudio((e) => e.pieza === 'cargando') && !remoto;
  const nueva = (que: Que) => pon(alEscoger(`a:${alAzar(que)}`));
  return (
    <div className="grupo">
      <Cab>{t.azar}</Cab>
      <div className="dos">
        {(['careta', 'cemi'] as const).map((que) => (
          <button key={que} type="button" className="cut op" disabled={haciendo} onClick={() => nueva(que)}>
            <Sparkles className="ico" aria-hidden="true" />
            {que === 'careta' ? t.azarCareta : t.azarCemi}
          </button>
        ))}
      </div>
      {!remoto && azares.length > 0 && (
        <div className="tira" role="group" aria-label={t.azares}>
          {azares.map((id) => (
            <button key={id} type="button" className="cut op" aria-pressed={s.assetId === `a:${id}`} disabled={haciendo} onClick={() => pon(alEscoger(`a:${id}`))}>
              {piezaDe(id)?.nombre}
            </button>
          ))}
        </div>
      )}
      <p className="nota">{t.azarNota}</p>
    </div>
  );
}

function Tuyo() {
  const t = useT();
  const { s, pon } = useMesa();
  const archivo = useEstudio((e) => e.archivo);
  return (
    <div className="grupo">
      <Cab>{t.tuyo}</Cab>
      <label className="cut sec sube">
        <Upload className="ico" aria-hidden="true" />
        {t.sube}
        <input
          className="sr"
          type="file"
          accept=".glb,.gltf,.obj"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void subeModelo(f);
          }}
        />
      </label>
      {archivo && (
        <button type="button" className="cut op ancho" aria-pressed={s.assetId === 'custom_model'} onClick={() => pon(alEscoger('custom_model'))}>
          {archivo}
        </button>
      )}
      <p className="nota">{t.subeNota}</p>
    </div>
  );
}

/* ================ Lata ================ */
/** Lo que pinta cada válvula, dibujado con el mismo gesto. */
function Muestra({ cap }: { cap: CapType }) {
  const ancho = { skinny: 2.5, fat: 7, flare: 12, calligraphy: 7, chrome: 7, neon_uv: 5 }[cap];
  const d = 'M9 21C24 3 44 30 71 9';
  return (
    <svg viewBox="0 0 80 30" aria-hidden="true" className="muestra">
      {cap === 'calligraphy' ? (
        <path d="M6 24C20 2 42 30 68 4l6 6C48 36 26 10 12 30z" fill="currentColor" />
      ) : (
        <g filter={cap === 'flare' ? 'url(#nube)' : undefined} stroke="currentColor" fill="none" strokeLinecap="round">
          {cap === 'neon_uv' && <path d={d} strokeWidth="13" opacity=".3" filter="url(#nube)" />}
          <path d={d} strokeWidth={ancho} />
          {cap === 'fat' && <path d="M33 17v9M52 19v6" strokeWidth="2" />}
          {cap === 'chrome' && <path d={d} stroke="#05080f" strokeWidth="1.6" transform="translate(0 1)" />}
        </g>
      )}
    </svg>
  );
}

export function PanelLata() {
  const t = useT();
  const { s, sinPlantillas } = useMesa();
  const [ve, setVe] = useState<'chorro' | 'plantilla'>(s.stencil === 'none' ? 'chorro' : 'plantilla');
  if (sinPlantillas) return <Chorro />;
  return (
    <>
      <Opciones
        label={t.kLata}
        value={ve}
        onChange={setVe}
        options={[
          { value: 'chorro', label: t.chorro },
          { value: 'plantilla', label: t.plantilla },
        ]}
      />
      {ve === 'chorro' ? <Chorro /> : <Plantillas />}
    </>
  );
}

function Chorro() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon, hace } = useMesa();
  return (
    <>
      <div className="grupo">
        <Cab>{t.valvulas}</Cab>
        <div className="pareja" role="group" aria-label={t.valvulas} style={{ ['--n' as string]: 3 }}>
          {CAP_LIST.map(({ id }) => (
            <button key={id} type="button" className="cut op valvula" aria-pressed={s.capType === id} onClick={() => pon({ capType: id })}>
              <Muestra cap={id} />
              {nombreDe(id, lang)}
            </button>
          ))}
        </div>
      </div>
      <div className="grupo">
        <Cab>{t.ajuste}</Cab>
        <Regla label={t.grosor} value={s.size} min={0.25} max={2.2} step={0.05} format={pct} onChange={(size) => pon({ size })} />
        <Regla label={t.presion} value={s.pressure} min={0.15} max={1} step={0.05} format={pct} onChange={(pressure) => pon({ pressure })} />
        <Regla label={t.goteo} value={s.dripIntensity} min={0} max={2} step={0.1} format={pct} onChange={(dripIntensity) => pon({ dripIntensity })} />
        <Regla label={t.dispersion} value={s.scatter} min={0.2} max={2.5} step={0.1} format={pct} onChange={(scatter) => pon({ scatter })} />
        <Regla label={t.distancia} value={s.wallDistance} min={8} max={42} step={1} format={(v) => `${v} cm`} onChange={(wallDistance) => pon({ wallDistance })} />
        <button type="button" className="cut sec" onClick={() => hace('shake')}>
          <Vibrate className="ico" aria-hidden="true" />
          {t.agita}
        </button>
      </div>
      <Simetria />
    </>
  );
}

function Simetria() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon } = useMesa();
  return (
    <div className="grupo">
      <Cab>{t.simetria}</Cab>
      <Opciones label={t.simetria} value={s.symmetry} onChange={(symmetry) => pon({ symmetry })} options={SYMMETRY_LIST.map(({ id }) => ({ value: id, label: nombreDe(id, lang), icon: id === 'mirror_x' ? <FlipHorizontal2 className="ico" aria-hidden="true" /> : undefined }))} />
    </div>
  );
}

function Plantillas() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon, hace } = useMesa();
  const hay = s.stencil !== 'none';
  const gira = (d: number) => pon({ stencilAngle: ((((s.stencilAngle + d + 180) % 360) + 360) % 360) - 180 });
  return (
    <>
      <div className="grupo">
        <div className="fotos moldes">
          {STENCIL_LIST.filter((x) => x.id !== 'none').map(({ id }) => (
            <button key={id} type="button" className="cut" aria-pressed={s.stencil === id} onClick={() => pon({ stencil: s.stencil === id ? 'none' : id })}>
              {id === 'custom_tag' ? <em>{s.customTagText || 'SGX'}</em> : <i style={{ ['--m' as string]: `url("${new URL(mini('molde', id), document.baseURI).href}")` }} />}
              <span>{nombreDe(id, lang)}</span>
            </button>
          ))}
        </div>
        {s.stencil === 'custom_tag' && (
          <label className="grupo">
            <span className="rotulo">{t.tagTxt}</span>
            <input className="cut campo" value={s.customTagText} maxLength={10} autoCapitalize="characters" autoComplete="off" onChange={(e) => pon({ customTagText: e.target.value })} />
          </label>
        )}
        <p>{t.plantillaNota}</p>
      </div>
      {hay && (
        <div className="grupo">
          <Cab>{t.ajuste}</Cab>
          <div className="pareja">
            <button type="button" className="cut op" aria-pressed={s.stencilLocked} onClick={() => hace('toggle_stencil_lock')}>
              {s.stencilLocked ? <PinOff className="ico" aria-hidden="true" /> : <Pin className="ico" aria-hidden="true" />}
              {s.stencilLocked ? t.suelta : t.fija}
            </button>
            <button type="button" className="cut op" onClick={() => hace('center_stencil')}>
              <Crosshair className="ico" aria-hidden="true" />
              {t.alCentro}
            </button>
          </div>
          <Regla label={t.angulo} value={s.stencilAngle} min={-180} max={180} step={5} format={grados} onChange={(stencilAngle) => pon({ stencilAngle })} />
          <div className="pareja">
            <button type="button" className="cut op" onClick={() => gira(-15)}>
              <RotateCcw className="ico" aria-hidden="true" />
              15°
            </button>
            <button type="button" className="cut op" onClick={() => gira(15)}>
              <RotateCw className="ico" aria-hidden="true" />
              15°
            </button>
          </div>
          <Regla label={t.escala} value={s.stencilScale} min={0.4} max={2.4} step={0.1} format={pct} onChange={(stencilScale) => pon({ stencilScale })} />
          <button type="button" className="cut op ancho" onClick={() => pon({ stencil: 'none' })}>
            <X className="ico" aria-hidden="true" />
            {t.quita}
          </button>
        </div>
      )}
      <Simetria />
    </>
  );
}

/* ================ Color ================ */
function Mezcla({ valor, etiqueta, onChange }: { valor: string; etiqueta: string; onChange: (hex: string) => void }) {
  return (
    <label className="cut mezcla">
      <input type="color" value={valor} aria-label={etiqueta} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      <span className="dato">{valor.toUpperCase()}</span>
    </label>
  );
}

export function PanelColor() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon } = useMesa();
  const [cual, setCual] = useState<'color' | 'secondaryColor'>('color');
  const activo = s.dualHandDifferentColor ? cual : 'color';
  const puesto = s[activo].toLowerCase();
  const tintas = (id: string, nombre: string, colores: [string, string][]): ReactNode => (
    <div className="grupo" key={id}>
      <Cab>{nombre}</Cab>
      <div className="tintas">
        {colores.map(([hex, n]) => (
          <button key={hex} type="button" className="tinta" aria-pressed={hex.toLowerCase() === puesto} onClick={() => pon({ [activo]: hex.toUpperCase() })}>
            <i style={{ background: hex }} />
            <span>{n}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <>
      <div className="grupo">
        <Cab>{t.propio}</Cab>
        {s.dualHandDifferentColor && (
          <Opciones
            label={t.kColor}
            value={cual}
            onChange={setCual}
            options={[
              { value: 'color', label: t.propio, icon: <i className="chapa" style={{ background: s.color }} /> },
              { value: 'secondaryColor', label: t.segunda, icon: <i className="chapa" style={{ background: s.secondaryColor }} /> },
            ]}
          />
        )}
        <Mezcla valor={s[activo]} etiqueta={t.propio} onChange={(hex) => pon({ [activo]: hex })} />
      </div>
      {PALETAS.map((p) => tintas(p.id, p[lang], p.colores.map(([hex, es, en]) => [hex, lang === 'es' ? es : en])))}
      {tintas('casa', t.casa, SGX_PALETTE.map((c) => [c.hex, c.name]))}
      {tintas('calle', t.calle, STREET_PALETTE.map((c) => [c.hex, c.name]))}
      <Interruptor label={t.segunda} note={t.segundaNota} checked={s.dualHandDifferentColor} onChange={(dualHandDifferentColor) => pon({ dualHandDifferentColor })} />
    </>
  );
}

/* ================ Escena ================ */
export function PanelEscena() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon, hace, enCine, remoto } = useMesa();
  return (
    <>
      <div className="grupo">
        <Cab>{t.lugar}</Cab>
        <div className="fotos anchas">
          {STAGE_LIST.map((x) => (
            <Foto key={x.id} src={mini('lugar', x.id)} nombre={nombreDe(x.id, lang)} puesta={s.stagePreset === x.id} onClick={() => pon({ stagePreset: x.id })} />
          ))}
        </div>
      </div>
      <div className="grupo">
        <Cab>{t.luz}</Cab>
        <Opciones label={t.luz} value={s.lightingMood} onChange={(lightingMood) => pon({ lightingMood })} options={LIGHTING_LIST.map(({ id }) => ({ value: id, label: nombreDe(`luz:${id}`, lang) }))} />
      </div>
      <div className="grupo">
        <Cab>{t.cine}</Cab>
        <button type="button" className="cut sec" onClick={() => hace('replay')}>
          {enCine ? <Square className="ico" aria-hidden="true" /> : <Play className="ico" aria-hidden="true" />}
          {enCine ? t.paraCine : t.verCine}
        </button>
        <button type="button" className="cut op ancho" onClick={() => hace('load_demo')}>
          <Clapperboard className="ico" aria-hidden="true" />
          {t.demo}
        </button>
      </div>
      <Interruptor label={t.sello} checked={s.exportSeal} onChange={(exportSeal) => pon({ exportSeal })} />
      {!remoto && <NubePresets />}
    </>
  );
}

function NubePresets() {
  const t = useT();
  const { user, presets, cargando, guardando, error } = useNube();
  const falla = usePase((p) => p.falla);
  const [nombre, setNombre] = useState('');
  const verificado = !!user && !user.isAnonymous && user.emailVerified;
  // Firebase se baja al abrir el panel: si se espera al toque, Safari no deja abrir la ventana de Google.
  useEffect(() => void abreNube().catch(() => undefined), []);
  const entra = () => void abreNube().then((n) => n.entra(), () => undefined);
  const sale = () => void abreNube().then((n) => n.sale(), () => undefined);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await guardaPreset(nombre).catch(() => false);
    if (ok) {
      setNombre('');
      avisa(t.nubeGuardado);
    }
  };

  return (
    <div className="grupo">
      <Cab>{t.nube}</Cab>
      {!user ? (
        <>
          <p className="nota">{t.nubeNota}</p>
          <button type="button" className="cut sec" onClick={entra}>
            <Cloud className="ico" aria-hidden="true" />
            {t.nubeEntra}
          </button>
        </>
      ) : !verificado ? (
        <>
          <p className="nota">{t.nubeVerifica}</p>
          <button type="button" className="cut op ancho" onClick={sale}>
            <LogOut className="ico" aria-hidden="true" />
            {t.nubeSale}
          </button>
        </>
      ) : (
        <>
          <div className="cuenta">
            <span className="dato">{user.displayName || t.nubeTu}</span>
            <button type="button" className="cut op" onClick={sale}>
              <LogOut className="ico" aria-hidden="true" />
              {t.nubeSale}
            </button>
          </div>
          <form className="grupo" onSubmit={(e) => void guardar(e)}>
            <input
              className="cut campo"
              type="text"
              value={nombre}
              maxLength={PRESET_NAME_MAX}
              placeholder={t.nubeNombre}
              aria-label={t.nubeNombre}
              onChange={(e) => setNombre(e.target.value)}
            />
            <button type="submit" className="cut sec" disabled={guardando || !nombre.trim()}>
              <Cloud className="ico" aria-hidden="true" />
              {t.nubeGuarda}
            </button>
          </form>
          {presets.length === 0 && !cargando ? (
            <p className="nota">{t.nubeVacio}</p>
          ) : (
            <div className="grupo">
              {presets.map((p) => (
                <div className="pareja preset" key={p.id}>
                  <button type="button" className="cut op" onClick={() => aplicaPreset(p)}>
                    <i className="chapa" style={{ background: p.color }} />
                    <span>{p.name}</span>
                  </button>
                  <button
                    type="button"
                    className="cut op"
                    aria-label={t.nubeBorra}
                    title={t.nubeBorra}
                    disabled={guardando}
                    onClick={() => void borraPreset(p.id).catch(() => undefined)}
                  >
                    <Trash2 className="ico" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {(error || falla) && (
        <p className="nota" role="alert">
          {error || falla}
        </p>
      )}
    </div>
  );
}
