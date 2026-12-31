import { Copy, ExternalLink, Hand, Play, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { cambia, gesto, ponManos, useEstudio } from '../estudio/estudio';
import { abreEnlace, enlaceDelMando } from '../estudio/telefono';
import { nombreDe, useLang, useT } from '../i18n';
import { GESTURE_ACTION_LIST, GESTURE_PRESETS, type FingerGestureSlot, type GestureAction } from '../types/graffiti';
import { useMesa } from './mesa';
import { Cab, Interruptor, Opciones } from './piezas';
import { avisa } from './toast';

export function PanelConecta() {
  const t = useT();
  const conecta = useEstudio((e) => e.conecta);
  return (
    <>
      <Opciones
        label={t.kConecta}
        value={conecta}
        onChange={(v) => cambia({ conecta: v })}
        options={[
          { value: 'telefono', label: t.telefono },
          { value: 'manos', label: t.manos },
        ]}
      />
      {conecta === 'telefono' ? <Telefono /> : <Manos />}
    </>
  );
}

function Telefono() {
  const t = useT();
  const { estado, id, conectado, rol } = useEstudio((e) => e.enlace);
  const url = id && enlaceDelMando(id);
  return (
    <div className="grupo">
      <Cab>{t.telefono}</Cab>
      <p>{t.telNota}</p>
      {conectado && (
        <div className="ahora">
          <b>{t.telSi}</b>
          <span className="dato">{rol === 'palette_only' ? t.rolPaleta : t.rolLata}</span>
        </div>
      )}
      {estado === 'falla' && (
        <p className="falla" role="alert">
          {t.telFalla}
        </p>
      )}
      {(estado === 'apagado' || estado === 'falla') && (
        <button type="button" className="cut acc" onClick={() => void abreEnlace()}>
          <Smartphone className="ico" aria-hidden="true" />
          {t.telAbre}
        </button>
      )}
      {estado === 'abriendo' && <p className="led">{t.telEspera}</p>}
      {estado === 'listo' && (
        <>
          <div className="cut qr">
            <QRCodeSVG value={url} size={220} level="M" bgColor="#ffffff" fgColor="#05080f" marginSize={3} title={t.telEscanea} />
            <span>{t.telEscanea}</span>
          </div>
          <div className="pareja">
            <button type="button" className="cut op" onClick={() => void navigator.clipboard?.writeText(url).then(() => avisa(t.copiado))}>
              <Copy className="ico" aria-hidden="true" />
              {t.telCopia}
            </button>
            <a className="cut op enlace" href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="ico" aria-hidden="true" />
              {t.telVer}
            </a>
          </div>
        </>
      )}
    </div>
  );
}

const DEDOS: FingerGestureSlot[] = ['middle', 'ring', 'pinky'];

function Manos() {
  const t = useT();
  const { lang } = useLang();
  const { s, pon } = useMesa();
  const { manos, manosEstado, cuarto, gestos, dedo } = useEstudio();
  const carga = manos && manosEstado === 'cargando';
  const igual = (b: typeof gestos) => DEDOS.every((d) => b[d] === gestos[d]);
  return (
    <>
      <div className="grupo">
        <Cab>{t.manos}</Cab>
        <p>{t.manosNota}</p>
        <button type="button" className={manos ? 'cut sec' : 'cut acc'} onClick={() => ponManos(!manos)}>
          <Hand className="ico" aria-hidden="true" />
          {carga ? t.camCarga : manos ? t.camNo : t.camSi}
        </button>
        {manosEstado === 'falla' && (
          <p className="falla" role="alert">
            {t.camFalla}
          </p>
        )}
        <p className="nota">{t.privado}</p>
        <Interruptor label={t.cuarto} checked={cuarto} onChange={(v) => ponManos(manos, v)} />
      </div>
      <div className="grupo">
        <Cab>{t.dosManos}</Cab>
        <Opciones
          label={t.dosManos}
          value={s.twoHandMode}
          onChange={(twoHandMode) => pon({ twoHandMode })}
          options={[
            { value: 'dual_spray', label: t.dosPintan },
            { value: 'offhand_controls', label: t.dosControla },
          ]}
        />
      </div>
      <div className="grupo">
        <Cab>{t.gestos}</Cab>
        <p>{t.gestosNota}</p>
        <div className="pareja" role="group" aria-label={t.gestos} style={{ ['--n' as string]: 3 }}>
          {GESTURE_PRESETS.map((p) => (
            <button key={p.id} type="button" className="cut op" aria-pressed={igual(p.bindings)} onClick={() => cambia({ gestos: p.bindings })}>
              {nombreDe(p.id, lang)}
            </button>
          ))}
        </div>
        {DEDOS.map((d) => (
          <div key={d} className="dedo" data-va={dedo === d || undefined}>
            <label>
              <span className="rotulo">{t.dedos[d]}</span>
              <select className="cut campo" value={gestos[d]} onChange={(e) => cambia({ gestos: { ...gestos, [d]: e.target.value as GestureAction } })}>
                {GESTURE_ACTION_LIST.map((a) => (
                  <option key={a.id} value={a.id}>
                    {nombreDe(a.id === 'none' ? 'gesto:none' : a.id, lang)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="cut op" aria-label={`${t.prueba}: ${t.dedos[d]}`} title={t.prueba} disabled={gestos[d] === 'none'} onClick={() => gesto(gestos[d])}>
              <Play className="ico" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
