import { lazy, Suspense } from 'react';
import { insiste } from './insiste';
import { enKiosko } from './kiosko/modo';
import { Red } from './ui/Red';

// El teléfono no baja el motor 3D, y la pantalla grande no baja el mando.
const Estudio = lazy(() => insiste(() => import('./ui/Estudio')));
const Mando = lazy(() => insiste(() => import('./ui/Mando')));
const Kiosko = lazy(() => insiste(() => import('./kiosko/Kiosko')));
const Foto = lazy(() => insiste(() => import('./kiosko/Foto')));
const q = new URLSearchParams(location.search);
const host = q.get('host');
const foto = q.get('foto');

export const App = () => (
  <Red>
    <Suspense
      fallback={
        <div className="abriendo">
          <i className="barra" />
        </div>
      }
    >
      {foto ? <Foto host={foto} /> : host ? <Mando host={host} /> : enKiosko ? <Kiosko /> : <Estudio />}
    </Suspense>
  </Red>
);
