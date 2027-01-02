# SGX-Rffiti en AI Studio

En vivo: https://sgxrffiti.ai.studio

GitHub `main` es la fuente de la verdad. AI Studio jala `main` y publica en Cloud Run. El código no se cambia en AI Studio y no se sube a GitHub desde ahí: el 1 de enero de 2027 un push desde AI Studio puso su copia vieja encima y deshizo tres entregas. Si se cambió algo allá, se dice, y se pasa al repo a mano.

## Publicar

1. En AI Studio, abre la app conectada a `Spatialgineers/sgxphonegraffiti`. Si avisa que tiene cambios sin subir, descártalos.
2. **Pull changes**, hasta que no quede nada por jalar, y recarga la vista previa.
3. **Publish**.
4. La primera vez, y cada vez que cambie la dirección: Firebase → Authentication → Settings → Authorized domains, y añade el dominio publicado. Sin eso Google no deja entrar al SGX Pass; lo demás funciona.
5. Verifica que lo publicado es lo nuevo: `https://<la app>/health` tiene que decir `"ok":true`.

## Lo que necesita

- **Secretos:** ninguno. La app no usa Gemini, Claude ni otra llave.
- **Base de datos:** la de esta app (`firestoreDatabaseId` en `firebase-applet-config.json`) guarda solo los presets y el último ajuste de quien entra con Google. Las obras siguen en el navegador de cada persona. El SGX Pass usa la base del Summit, y sus reglas viven en `summitxr`.
- **Reglas:** `firestore.rules`, para la base de esta app. Cuando cambian, se publican en la consola de Firebase, escogiendo esa base y no otra. Llevan las mismas listas que la app (lugares, muros, plantillas): al añadir uno, `npm test` avisa si falta en las reglas o en `firebase-blueprint.json`. Hasta que se publican, un preset con un lugar nuevo no se guarda.
- **`firebase-applet-config.json`:** lo crea AI Studio y no se cambia a mano.
- **`bun.lock`:** AI Studio lo sube a veces con `three` en 0.170. No cambia lo publicado, que sale de `package.json` (0.186, lo que piden los escenarios), pero se devuelve.
- **Cloud Run: máximo una instancia.** El puente entre el teléfono y la pantalla (`servidor/puente.ts`) lleva las salas en memoria: con dos instancias, cada uno puede caer en una distinta. No hay nada que perder al reiniciar; los equipos vuelven a entrar solos.
- **Permisos de la vista previa:** cámara (`metadata.json`).

## La vista previa

- `npm run dev` empaqueta la app y la sirve con el mismo servidor de producción. Al abrir enseña «Preparando la lata» unos segundos y se recarga sola.
- **Si dice «A la app le falta algo»**, trae la lista de los archivos que no llegaron. "Pull changes" otra vez y recargar. No le des a "Fix".
- **El teléfono de lata y el SGX Pass se prueban en la app publicada**, no en la vista previa: el código QR lleva a la dirección de la vista previa, que pide entrar a AI Studio, y Google puede no abrir su ventana dentro del panel.

## SGX Pass

`app="graffiti"`, categoría `graffiti_quest`: 80 XP por misión, 12 por cuenta. Van 9 misiones y 460 XP, en `src/pase/misiones.ts`. El id de una misión no se cambia ni se reusa. Al añadir una, sube también el número en `scripts/sello/sello.src.js` de `summitxr`.

La regla `graffiti_quest` tiene que estar publicada en la base del Summit. Hasta entonces el XP espera en el equipo de cada persona y no se pierde.

## Antes de subir

`npm run archivos`, `npm run lint`, `npm test` y `npm run build`. `server.js` va en el mismo commit que `server.ts`. `package-lock.json` no se sube.
