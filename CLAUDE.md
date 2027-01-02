# CLAUDE.md · SGX-Rffiti

Lee `README.md` (qué es y dónde está cada cosa) y `AI_STUDIO.md` (cómo se publica).

- Con el equipo, en español. La app es bilingüe: español primero, los textos en `src/i18n.ts`.
- Flujo: skill `sgx-aistudio-pipeline`. Todo termina en `main`; subir no es publicar.
- Antes de subir: `npm run archivos && npm run lint && npm test && npm run build`. `server.js` y `herramientas/archivos.txt` van en el commit; `package-lock.json` no.
- En `dependencies` va solo lo que carga `server.ts`. Lo de la app, en `devDependencies`.
- En el kiosko (`enKiosko`) no se guarda la obra de nadie, no se abre Firebase y no se pagan misiones: el pase que esté en ese equipo es de quien lo montó. Lo nuevo que guarde algo pasa por ahí.
- El teléfono y la pantalla hablan solo por `src/estudio/linea.ts`. Probar el enlace con dos pestañas en una máquina no prueba nada: ahí siempre conecta directo. Hay que probar también sin WebRTC y sin WebSocket.
- Cada `import()` nuevo va dentro de `insiste()`.
- No se editan aquí: `src/consola.css` y `src/pase/pase-sgx.mjs` (copias de `sgxtype` y `summitxr`).
- Highcoon es parte íntegra de Spatialgineers (Danelson, 1 ene 2027): sale en la lista y en el sorteo como personaje de la casa. El cannabis es su mundo y se queda allá: aquí nada de virere, terpenos ni consumo.
- Ningún id de modelo de IA en código, commits ni documentos.
- Nunca se escriben datos de prueba en la base del Summit.
- Los escenarios, las caretas y los cemíes salen del SGX Almacén; La Plaza y el Guild Hall, de sus propios motores. No se inventa un mapa ni una careta: si falta algo, se hace allá y se trae.
- `src/almacen/escenarios` y `src/almacen/generador` tampoco se editan: los traen `herramientas/trae-escenarios.mjs` y `herramientas/trae-generador.mjs`.
- `recetaCareta` no se cambia: la misma semilla tiene que dar la misma careta, porque la gente tiene obras pintadas encima. Lo mismo al renovar el generador.
