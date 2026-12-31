import { Component, type ReactNode } from 'react';
import { getT } from '../i18n';

/** Si algo se cae, la pantalla lo dice y ofrece abrir otra vez. Las obras siguen guardadas en el equipo. */
export class Red extends Component<{ children: ReactNode }, { falla: Error | null }> {
  state = { falla: null as Error | null };
  static getDerivedStateFromError(falla: Error) {
    return { falla };
  }
  render() {
    const { falla } = this.state;
    if (!falla) return this.props.children;
    const t = getT();
    return (
      <main className="caida" role="alert">
        <div className="cut portada__caja">
          <h2>{t.caidaTitulo}</h2>
          <p>{t.caidaTexto}</p>
          <button type="button" className="cut acc" onClick={() => location.reload()}>
            {t.caidaBoton}
          </button>
          <p className="nota">{falla.message || String(falla)}</p>
        </div>
      </main>
    );
  }
}
