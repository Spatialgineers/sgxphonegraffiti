import { lazy, Suspense } from 'react';

// El teléfono no baja el motor 3D, y la pantalla grande no baja el mando.
const Estudio = lazy(() => import('./ui/Estudio'));
const Mando = lazy(() => import('./ui/Mando'));
const host = new URLSearchParams(location.search).get('host');

export const App = () => <Suspense fallback={null}>{host ? <Mando host={host} /> : <Estudio />}</Suspense>;
