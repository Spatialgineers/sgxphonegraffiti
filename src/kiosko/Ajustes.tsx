import { Copy, Download, LogOut, Play } from 'lucide-react';
import { useState } from 'react';
import { PRIMERAS } from '../almacen/indice';
import { piezaDe } from '../almacen/almacen';
import { nombreDe, useLang } from '../i18n';
import { STAGE_LIST } from '../types/graffiti';
import { Cab, Interruptor, Opciones, Regla } from '../ui/piezas';
import { avisa } from '../ui/toast';
import { alEnlace, enReloj, LIMITES, QUE, SESIONES, type Config } from './config';
import { ajusta, arranca, ceroHoy, pantallaCompleta, preparaTodo, sale, useKiosko } from './kiosko';
import { useTk } from './textos';

const TURNOS = [60, 120, 180, 300, 600];

export function Ajustes() {
  const t = useTk();
  const { lang } = useLang();
  const { cfg, hoy, prepara } = useKiosko();
  const [clave, setClave] = useState(cfg.clave);
  const puesta = SESIONES.find((x) => Object.entries(x.pone).every(([k, v]) => cfg[k as keyof Config] === v))?.id ?? '';
  const seg = (v: number) => `${v} ${t.seg}`;
  const ocupado = !!prepara && prepara.van < prepara.son;
  const manera = (k: 'dedo' | 'telefono' | 'manos') => (v: boolean) => {
    if (!v && ['dedo', 'telefono', 'manos'].filter((x) => cfg[x as typeof k]).length === 1) return avisa(t.dedoSiempre);
    ajusta({ [k]: v });
  };
  const alterna = <X extends string>(l: X[], x: X): X[] => (l.includes(x) ? (l.length > 1 ? l.filter((y) => y !== x) : l) : [...l, x]);
  const empieza = () => {
    pantallaCompleta();
    void arranca();
  };

  return (
    <div className="ajustes" data-testid="ajustes">
      <div className="ajustes__rollo">
        <header>
          <h1>
            <sgx-titulo>{t.aTitulo}</sgx-titulo>
          </h1>
          <p>{t.aLead}</p>
        </header>

        <section className="grupo">
          <Cab>{t.sesion}</Cab>
          <div className="pareja" role="group" aria-label={t.sesion} style={{ ['--n' as string]: 4 }}>
            {SESIONES.map((x) => (
              <button key={x.id} type="button" className="cut op sesion" aria-pressed={puesta === x.id} onClick={() => ajusta(x.pone)}>
                <b>{x[lang]}</b>
                <span>{x.nota}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="grupo">
          <Cab>{t.tiempo}</Cab>
          <div className="ajustes__turno">
            <output>{cfg.turno ? enReloj(cfg.turno) : '∞'}</output>
            <Opciones label={t.turno} n={3} value={String(cfg.turno)} onChange={(v) => ajusta({ turno: Number(v) })} options={[...TURNOS.map((v) => ({ value: String(v), label: `${v / 60} ${t.min}` })), { value: '0', label: t.sinTope }]} />
          </div>
          <Regla label={t.turno} value={cfg.turno || LIMITES.turno[1]} min={LIMITES.turno[0]} max={LIMITES.turno[1]} step={15} format={() => (cfg.turno ? enReloj(cfg.turno) : t.sinTope)} onChange={(turno) => ajusta({ turno })} />
          <Regla label={t.quieto} value={cfg.quieto} min={LIMITES.quieto[0]} max={LIMITES.quieto[1]} step={5} format={seg} onChange={(quieto) => ajusta({ quieto })} />
          {cfg.foto && <Regla label={t.final} value={cfg.final} min={LIMITES.final[0]} max={LIMITES.final[1]} step={5} format={seg} onChange={(final) => ajusta({ final })} />}
        </section>

        <section className="grupo">
          <Cab>{t.evento}</Cab>
          <Campo nombre={t.nombre} valor={cfg.evento} ej={t.nombreEj} max={40} pon={(evento) => ajusta({ evento })} />
          <Campo nombre={t.texto} valor={cfg.llamada} ej={t.llamada} max={32} pon={(llamada) => ajusta({ llamada })} />
          <Opciones
            label={t.idioma}
            value={cfg.idioma}
            onChange={(idioma) => ajusta({ idioma })}
            options={[
              { value: 'es', label: 'Español' },
              { value: 'en', label: 'English' },
              { value: 'persona', label: t.persona },
            ]}
          />
        </section>

        <section className="grupo">
          <Cab>{t.como}</Cab>
          <Interruptor label={t.dedo} checked={cfg.dedo} onChange={manera('dedo')} />
          <Interruptor label={t.telefono} checked={cfg.telefono} onChange={manera('telefono')} />
          <Interruptor label={t.manos} note={cfg.manos ? t.manosNota : undefined} checked={cfg.manos} onChange={manera('manos')} />
        </section>

        <section className="grupo">
          <Cab>{t.que}</Cab>
          <div className="pareja" role="group" aria-label={t.que} style={{ ['--n' as string]: 2 }}>
            {QUE.map((q) => (
              <button key={q} type="button" className="cut op" disabled={!!cfg.fija} aria-pressed={!cfg.fija && cfg.que.includes(q)} onClick={() => ajusta({ que: alterna(cfg.que, q) })}>
                {t[q]}
              </button>
            ))}
          </div>
          <label className="ajustes__campo">
            <span className="rotulo">{t.fija}</span>
            <select className="cut campo" value={cfg.fija} onChange={(x) => ajusta({ fija: x.target.value })}>
              <option value="">{t.fijaNo}</option>
              {[...new Set([...(cfg.fija ? [cfg.fija] : []), ...PRIMERAS])].map((id) => (
                <option key={id} value={id}>
                  {piezaDe(id)?.nombre ?? id}
                </option>
              ))}
            </select>
          </label>
          <Interruptor label={t.deja} checked={cfg.otra} onChange={(otra) => ajusta({ otra })} />
          <Interruptor label={t.plantillas} checked={cfg.plantillas} onChange={(plantillas) => ajusta({ plantillas })} />
        </section>

        <section className="grupo">
          <Cab>{t.lugares}</Cab>
          <div className="fotos">
            {STAGE_LIST.map((l) => (
              <button key={l.id} type="button" className="cut" aria-pressed={cfg.lugares.includes(l.id)} onClick={() => ajusta({ lugares: cfg.lugares.length === STAGE_LIST.length ? [l.id] : alterna(cfg.lugares, l.id) })}>
                <img src={`${import.meta.env.BASE_URL}mini/lugar/${l.id}.webp`} alt="" width={256} height={192} loading="lazy" />
                <span>{nombreDe(l.id, lang)}</span>
              </button>
            ))}
          </div>
          <button type="button" className="cut op ancho" disabled={cfg.lugares.length === STAGE_LIST.length} onClick={() => ajusta({ lugares: STAGE_LIST.map((l) => l.id) })}>
            {t.todos}
          </button>
        </section>

        <section className="grupo">
          <Cab>{t.foto}</Cab>
          <Interruptor label={t.foto} note={t.fotoNota} checked={cfg.foto} onChange={(foto) => ajusta({ foto })} />
          {cfg.foto && <Interruptor label={t.pase} checked={cfg.pase} onChange={(pase) => ajusta({ pase })} />}
          <Interruptor label={t.sonido} checked={cfg.sonido} onChange={(sonido) => ajusta({ sonido })} />
        </section>

        <section className="grupo">
          <Cab>{t.salida}</Cab>
          <label className="ajustes__campo">
            <span className="rotulo">{t.clave}</span>
            <input
              className="cut campo"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={clave}
              placeholder="0000"
              onChange={(x) => {
                const v = x.target.value.replace(/\D/g, '');
                setClave(v);
                if (v.length === 4 || !v) ajusta({ clave: v });
              }}
              onBlur={() => setClave(cfg.clave)}
            />
          </label>
          <p className="nota">{t.claveNota}</p>
          <p className="nota">{t.ipad}</p>
        </section>

        <section className="grupo">
          <Cab>{t.sinRed}</Cab>
          <button type="button" className="cut sec" disabled={ocupado} onClick={() => void preparaTodo()}>
            <Download className="ico" aria-hidden="true" />
            {t.prepara}
          </button>
          {prepara && (
            <p className={prepara.van === prepara.son && prepara.fallan ? 'led alerta' : 'led'} role="status" data-testid="prepara">
              {ocupado ? t.van(prepara.van, prepara.son) : prepara.fallan ? t.conFallas(prepara.fallan) : t.listoYa}
            </p>
          )}
          <p className="nota">{t.preparaNota}</p>
        </section>

        <section className="grupo">
          <Cab>{t.hoy}</Cab>
          <div className="ajustes__hoy">
            <p>
              <b>{hoy.turnos}</b> {t.turnos}
            </p>
            <p>
              <b>{hoy.fotos}</b> {t.fotos}
            </p>
            <button type="button" className="cut op" disabled={!hoy.turnos} onClick={ceroHoy}>
              {t.cero}
            </button>
          </div>
          <button type="button" className="cut op ancho" onClick={() => void navigator.clipboard?.writeText(`${location.origin}${location.pathname}?kiosko=${alEnlace(cfg)}`).then(() => avisa(t.copiado))}>
            <Copy className="ico" aria-hidden="true" />
            {t.copia}
          </button>
          <button type="button" className="cut op ancho" onClick={() => void sale()}>
            <LogOut className="ico" aria-hidden="true" />
            {t.salir}
          </button>
        </section>
      </div>
      <footer>
        <button type="button" className="cut acc" disabled={ocupado} onClick={empieza}>
          <Play className="ico" aria-hidden="true" />
          {t.empezar}
          <span>{cfg.turno ? enReloj(cfg.turno) : t.sinTope}</span>
        </button>
      </footer>
    </div>
  );
}

function Campo({ nombre, valor, ej, max, pon }: { nombre: string; valor: string; ej: string; max: number; pon: (v: string) => void }) {
  return (
    <label className="ajustes__campo">
      <span className="rotulo">{nombre}</span>
      <input className="cut campo" type="text" maxLength={max} value={valor} placeholder={ej} onChange={(x) => pon(x.target.value)} />
    </label>
  );
}
