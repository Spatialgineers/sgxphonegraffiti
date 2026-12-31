import { lazy, Suspense } from 'react';
import { insiste } from './insiste';
import { Red } from './ui/Red';

// El teléfono no baja el motor 3D, y la pantalla grande no baja el mando.
const Estudio = lazy(() => insiste(() => import('./ui/Estudio')));
const Mando = lazy(() => insiste(() => import('./ui/Mando')));
const host = new URLSearchParams(location.search).get('host');

export const App = () => (
  <Red>
    <Suspense
      fallback={
        <div className="abriendo">
          <i className="barra" />
        </div>
      }
    >
      {host ? <Mando host={host} /> : <Estudio />}
    </Suspense>
  </Red>
);
