# SGX-Rffiti

Estudio de graffiti en 3D de [Spatialgineers](https://spatialgineers.com), en Puerto Rico. Se pintan las 469 piezas del SGX Almacén (caretas de vejigante, garitas, coquíes, piraguas), un muro o el aire. Se pinta con el dedo o el mouse, con el teléfono de lata, o con las manos frente a la cámara.

```bash
npm install
npm run dev      # http://localhost:3000; empaqueta y vuelve a empaquetar si algo cambia
npm run lint     # tipos y eslint
npm test
npm run build    # deja la app en dist/ y el servidor en server.js
npm start        # lo que corre en producción
```

## Qué hace

- **Pieza:** cualquiera del Almacén, los seis pilares, la lata, o un `.glb` / `.obj` tuyo. `?pieza=coqui` abre una directo.
- **Muro:** 17 superficies, seis de ellas de Puerto Rico (encalado, casa criolla, zinc, muralla, adoquín).
- **Aire:** trazos que flotan.
- **Lata:** seis válvulas, presión que baja y se recupera agitando, goteo que corre por la forma de la pieza, plantillas que se proyectan, simetría.
- **Modos:** dedo, teléfono, manos y kiosko, todos en el botón «Modos». Idioma, imagen, sonido y ayuda, en «Ajustes».
- **Modo kiosko, para eventos:** `?kiosko`. Turnos con reloj, pantalla de espera que se pinta sola, y la foto al teléfono de quien pintó. Cómo se monta: `KIOSKO.md`.
- **Lugares:** los ocho escenarios del SGX Almacén (Viejo San Juan, El Barrio, La Muralla, El Batey, La Playa, La Montaña, El Yucayeque y El Cañaveral), La Plaza y el Guild Hall.
- **Caretas y cemíes:** los del generador oficial de Brawlrikua, y con «Nueva al azar» sale una que no estaba. La semilla va en su id (`careta-azar-8231`): con la misma sale la misma, así que `?pieza=careta-azar-8231` la abre donde sea. Son diseños para un juego; no copian la careta de ningún artesano ni son piezas arqueológicas.
- **Teléfono:** escanea el código y el teléfono es la lata (giroscopio o dedo) o la paleta.
- **Manos:** hasta dos, por la cámara. El video no sale del equipo.
- **SGX Pass:** nueve misiones, 460 XP. Sin entrar, quedan guardadas en el navegador y se cobran al entrar.
- Cada obra se guarda sola en el navegador. Hay time-lapse y foto con marco SGX.

Atajos: `B` pinta, `V` mueve, `R` centra, `Z` / `⇧Z` deshace y rehace, `←` `→` giran la pieza, `L` fija la plantilla, `[` `]` la rotan, `H` esconde los controles.

## Mapa

| Carpeta | Qué hay |
| --- | --- |
| `src/engine` | La escena (`graffitiScene.ts`), lo que se pinta en 3D (`taller3d.ts`), el muro (`sprayCanvasEngine.ts`) y el sonido |
| `src/pintura` | El spray: cada partícula es un rayo contra la malla. Trazos, historial, plantillas, material |
| `src/almacen` | La lista en vivo del Almacén, cómo se carga una pieza y dónde se guardan las obras (IndexedDB) |
| `src/firebase.ts`, `src/estudio/nube.ts` | La cuenta de Google, una sola para el SGX Pass y los presets; y los presets en la base de esta app. Firebase baja solo cuando hace falta |
| `src/kiosko` | El modo de eventos: `config.ts` (ajustes y reloj, sin pantalla), `kiosko.ts` (los turnos) y sus pantallas |
| `public/sw-kiosko.js` | Guarda lo que se baja por si se cae el internet. Solo se instala en el kiosko, y se quita al salir |
| `src/escena` | El fondo donde se para la obra (`fondo.ts`) y el batey de reserva por si no hay conexión (`lugares.ts`) |
| `src/almacen/escenarios` | El cargador de escenarios del Almacén, ya compilado. No se edita: lo trae `herramientas/trae-escenarios.mjs` |
| `src/almacen/azar.ts` | Las caretas y los cemíes al azar: la receta de cada semilla y el taller que los hace |
| `src/almacen/generador` | El generador del Almacén, ya compilado. No se edita: lo trae `herramientas/trae-generador.mjs`. Los moldes se piden en vivo |
| `public/lugares` | La Plaza y el Guild Hall en 360 |
| `src/estudio` | El estado y las acciones. Consola, teclado, gestos y teléfono llaman a lo mismo |
| `src/ui` | La consola (`Estudio.tsx`), el mando del teléfono (`Mando.tsx`) y los paneles que comparten |
| `server.ts` | El servidor: entrega `dist/` y `/health`. `server.js` es su build y se sube |
| `src/pase` | SGX Pass. `pase-sgx.mjs` es copia del módulo del Summit: no se edita aquí |

`src/consola.css` es la consola compartida de las apps del estudio: tampoco se edita aquí. Lo propio va en `src/rffiti.css`.

## Herramientas

- `npm run archivos` renueva la lista con que el build nombra lo que no le llegó a AI Studio. Corre después de añadir o quitar archivos.
- `node herramientas/copia-almacen.mjs` renueva la copia de la lista del Almacén que se usa sin conexión.
- `node herramientas/minis.cjs` vuelve a sacar las miniaturas de `public/mini` (necesita Playwright y `npm run dev`).
- **El teléfono como lata** (`src/estudio/apunta.ts`): suma lo que se inclina y lo que se mueve de sitio, contra la gravedad, así que da igual cómo se aguante. Mover de sitio sale del acelerómetro: coge bien un movimiento de la mano, pierde uno muy lento, y se va corriendo con el tiempo. Por eso el botón de centrar.
- **El teléfono conecta de dos maneras** (`src/estudio/linea.ts`): directo, de equipo a equipo (PeerJS), y si en 2.5 segundos no abre, por el puente de nuestro servidor (`servidor/puente.ts`; WebSocket, o HTTP donde no lo dejen pasar). El puente pasa mensajes y no guarda nada.
- Para probar el teléfono sin el servicio público de PeerJS: levanta un servidor `peer` y corre con `VITE_PEER_HOST=localhost VITE_PEER_PORT=9000`.

## Publicar

Va por AI Studio, como las demás apps del estudio: Claude → GitHub `main` → AI Studio → Cloud Run. Los pasos, y qué hacer si algo sale mal, están en [`AI_STUDIO.md`](AI_STUDIO.md).
