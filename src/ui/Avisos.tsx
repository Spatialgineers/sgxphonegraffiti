import { quitaAviso, useAvisos } from './toast';

export function Avisos() {
  const { avisos } = useAvisos();
  return (
    <div className="avisos" role="status">
      {avisos.map((a) => (
        <div key={a.id} className="cut aviso">
          <span>{a.texto}</span>
          {a.xp && <b>+{a.xp} XP</b>}
          {a.boton && (
            <button type="button" className="cut sec" onClick={() => (a.boton!.haz(), quitaAviso(a.id))}>
              {a.boton.texto}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** El desenfoque que usan las muestras de válvula. */
export const Filtros = () => (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <filter id="nube" x="-20%" y="-60%" width="140%" height="220%">
      <feGaussianBlur stdDeviation="3" />
    </filter>
  </svg>
);
