import { create } from 'zustand';

export type Lang = 'es' | 'en';
const LLAVE = 'sgx.rffiti.lang';

const primera = (): Lang => {
  try {
    const g = localStorage.getItem(LLAVE);
    if (g === 'es' || g === 'en') return g;
  } catch {
    /* ventana privada */
  }
  return 'es';
};

export const useLang = create<{ lang: Lang }>(() => ({ lang: primera() }));
export function ponLang(lang: Lang): void {
  useLang.setState({ lang });
  try {
    localStorage.setItem(LLAVE, lang);
  } catch {
    /* ventana privada */
  }
}

const es = {
  // barra
  sonidoSi: 'Sonido prendido', sonidoNo: 'Sonido apagado', ayuda: 'Cómo se pinta', idioma: 'English', esconde: 'Ver solo la obra', ensena: 'Ver los controles', secciones: 'Secciones',
  // teclas
  kPieza: 'Pieza', kLata: 'Lata', kColor: 'Color', kEscena: 'Escena', kFoto: 'Foto', kPinta: 'Pinta',
  // estado
  eListo: 'Lata lista', eTira: 'Pintando', eMueve: 'Moviendo la vista', eCine: 'Time-lapse', eManos: (n: number) => `${n} de 2 manos`, eNoMano: 'Enseña la mano', eTel: 'Teléfono de lata', ePaleta: 'Teléfono de paleta', eBaja: 'Presión baja: agita',
  // mandos
  pinta: 'Pinta', mueve: 'Mueve', pintaTip: 'Arrastra para pintar. Botón derecho o dos dedos para girar.', mueveTip: 'Arrastra para girar la vista', centra: 'Centrar la vista', deshace: 'Deshacer', rehace: 'Rehacer', limpia: 'Limpiar la obra', izq: 'Girar a la izquierda', der: 'Girar a la derecha', agita: 'Agitar la lata',
  limpio: 'Obra limpia', agitada: 'Lata agitada: presión al 100%',
  // pieza
  donde: 'Dónde pintas', mPieza: 'Pieza', mMuro: 'Muro', mAire: 'Aire', aireNota: 'Trazos que flotan. Pinta, gira la vista y sigue pintando por el otro lado.',
  busca: 'Busca: careta, coquí, garita…', todo: 'Todo', suerte: 'Sorpréndeme', piezas: (n: number) => (n === 1 ? '1 pieza' : `${n} piezas`), vivo: 'En vivo', copia: 'Copia guardada', nada: 'No hay nada con ese nombre. Prueba con otra palabra.', mas: 'Ver más', anos: (a: number, b: number) => (a === b ? `${a}` : `${a} a ${b}`),
  highcoon: 'Highcoon es de la casa: el mapache científico de Spatialgineers.',
  azar: 'Nueva al azar', azarCareta: 'Careta', azarCemi: 'Cemí', azarNota: 'Las hace aquí mismo el generador de Brawlrikua. Las que te salgan se quedan a mano, con su pintura.', azares: 'Las que han salido', haciendo: 'Haciéndola ahora mismo',
  marca: 'De la casa', tuyo: 'Tu modelo', sube: 'Subir .glb o .obj', subeNota: 'Se queda en tu equipo. Un .gltf tiene que traer todo adentro.', subiendo: 'Abriendo tu modelo', subeFalla: 'Ese archivo no abrió. Prueba con un .glb.',
  muros: 'Muro', gPR: 'Puerto Rico', gCalle: 'Calle', gSGX: 'SGX',
  cargando: 'Bajando la pieza', falla: 'No pudimos traer la pieza. Revisa la conexión.', otra: 'Probar otra vez',
  capa: 'Capa de base', giro: 'Giro', giraSolo: 'Que gire sola', lineas: 'Líneas de luz',
  // lata
  chorro: 'Chorro', plantilla: 'Plantilla', valvulas: 'Válvula', ajuste: 'Ajuste', grosor: 'Grosor', presion: 'Presión', goteo: 'Goteo', dispersion: 'Dispersión', distancia: 'Distancia', simetria: 'Simetría',
  tagTxt: 'Tu tag', angulo: 'Ángulo', escala: 'Tamaño', fija: 'Fijar aquí', suelta: 'Soltar', alCentro: 'Fijar al centro', quita: 'Quitar plantilla', plantillaNota: 'Suelta: cada trazo la estampa donde empieza. Fija: pinta encima todo lo que quieras.', fijada: 'Plantilla fija: pinta por encima', soltada: 'Plantilla suelta',
  // color
  propio: 'Tu color', segunda: 'La otra mano', segundaNota: 'Con las dos manos, cada una lleva su color.', casa: 'Los seis pilares', calle: 'De la calle',
  // escena
  lugar: 'Lugar', luz: 'Luz', cine: 'Time-lapse', verCine: 'Ver la obra pintarse', paraCine: 'Parar', demo: 'Pintar una demostración', sinObra: 'Pinta algo primero', cineFin: 'Así se pintó', sello: 'Marco SGX en la foto',
  // modos y ajustes
  kModos: 'Modos', kAjustes: 'Ajustes', moPuesto: 'Puesto', moDedo: 'Dedo', moKiosko: 'Kiosko', moKioskoNota: 'Una pantalla para ferias y talleres: cada persona pinta su turno y se lleva la foto en su teléfono. Tú escoges el tiempo y lo que se pinta.', moKioskoAbre: 'Abrir el kiosko',
  ajIdioma: 'Idioma', ajImagen: 'Imagen', ajAuto: 'Automática', ajAlta: 'Alta', ajLigera: 'Ligera', ajImagenNota: { auto: 'Baja sola si el equipo va lento.', alta: 'Todo el brillo y el detalle, siempre.', ligera: 'Menos detalle. Gasta menos batería.' }, ajLlena: 'Pantalla completa', ajSonido: 'Sonido', ajSuena: 'Sonido de la lata', ajAyuda: 'Ayuda', ajFabrica: 'Empezar de cero', ajFabricaNota: 'La lata, el color, la escena y los ajustes vuelven a como vinieron. Lo que pintaste se queda.', ajFabricaB: 'Volver a como vino', ajSeguro: 'Toca otra vez para confirmar', ajFabricaYa: 'Todo volvió a como vino',
  ajAtajos: [['B / V', 'Pintar / mover'], ['← →', 'Girar la pieza'], ['R', 'Centrar la vista'], ['Z / ⇧Z', 'Deshacer / rehacer'], ['[ ]', 'Girar la plantilla'], ['L', 'Fijar la plantilla'], ['H', 'Ver solo la obra']] as [string, string][],
  // conecta
  telefono: 'Teléfono', manos: 'Manos', telNota: 'Tu teléfono se vuelve la lata: apunta, aprieta y pinta en esta pantalla.', telAbre: 'Conectar un teléfono', telEspera: 'Preparando el enlace', telFalla: 'No hay conexión con el enlace. Prueba otra vez.', telEscanea: 'Escanea con la cámara del teléfono', telCopia: 'Copiar el enlace', copiado: 'Enlace copiado', telVer: 'Ver el mando aquí', telSi: 'Teléfono conectado', telNo: 'El teléfono se desconectó', rolLata: 'Está de lata', rolPaleta: 'Está de paleta', calibrado: 'Centro ajustado',
  camSi: 'Prender la cámara', camNo: 'Apagar la cámara', camCarga: 'Preparando las manos', camFalla: 'No pudimos usar la cámara. Dale permiso en el navegador y prueba otra vez.', privado: 'El video no sale de tu equipo.', manosNota: 'Junta el pulgar y el índice para pintar.', cuarto: 'Tu cuarto detrás', dosManos: 'La segunda mano', dosPintan: 'También pinta', dosControla: 'Solo gestos', gestos: 'Gestos', gestosNota: 'Junta el pulgar con cada dedo.', dedos: { middle: 'Medio', ring: 'Anular', pinky: 'Meñique' }, prueba: 'Probar',
  // foto y pase
  fotoOk: 'Foto guardada', fotoNo: 'La foto no salió. Prueba otra vez.', mision: 'Misión', paseDominio: 'Este sitio todavía no puede abrir el SGX Pass. Tus misiones quedan guardadas aquí.', paseFalla: 'No pudimos abrir tu SGX Pass. Prueba otra vez.',
  // nube y presets
  nube: 'Tus presets en la nube', nubeNota: 'Entra con Google y tus combinaciones de lata, color y escena te siguen a cualquier equipo. Es la misma cuenta de tu SGX Pass.', nubeEntra: 'Entrar con Google', nubeSale: 'Salir', nubeTu: 'Tu cuenta', nubeVerifica: 'Verifica tu correo de Google para guardar en la nube.', nubeNombre: 'Nombre del preset', nubeGuarda: 'Guardar actual', nubeGuardado: 'Preset guardado', nubeBorra: 'Borrar preset', nubeVacio: 'Todavía no tienes presets guardados.', nubeError: 'No pudimos sincronizar ahora. Intenta otra vez.',
  // portada
  pKick: 'Spatialgineers · Puerto Rico', pTitulo: 'Coge la lata', pLead: 'Pinta en 3D caretas de vejigante, garitas, coquíes y todo el SGX Almacén. O tírale a un muro.', p1: 'Con el dedo o el mouse', p1b: 'Arrastra para pintar. Con dos dedos o botón derecho, gira la pieza.', p2: 'Con el teléfono', p2b: 'Escanea el código y tu teléfono es la lata.', p3: 'Con las manos', p3b: 'Prende la cámara y pinta en el aire.', pDale: 'Empezar a pintar', pTel: 'Usar mi teléfono', pKiosko: 'Modo kiosko', cierra: 'Cerrar',
  // si algo se cae
  caidaTitulo: 'Se trancó la lata', caidaTexto: 'Algo no abrió. Lo que pintaste sigue guardado en este equipo.', caidaBoton: 'Abrir otra vez', sinDibujo: 'El equipo soltó el dibujo 3D.', hayNueva: 'Hay una versión nueva', actualiza: 'Actualizar',
  // mando del teléfono
  tTitulo: 'Tu teléfono es la lata', tLead: 'Apunta a la pantalla grande y aprieta. Agítalo cuando baje la presión.', tLata: 'Usarlo de lata', tPaleta: 'Solo de paleta', tPaletaNota: 'Cambia colores y válvulas mientras pintas con las manos.', tBusca: 'Buscando la pantalla', tConectado: 'Conectado', tPrevia: 'Vista previa', tSe: 'Se fue la conexión. Volviendo a conectar.', tFalla: 'No encontramos esa pantalla. Escanea el código otra vez.', tAprieta: 'Aprieta y pinta', tSuelta: 'Pintando', tCentro: 'Apunta al centro y toca', tMover: 'Movimiento', tMoverNota: 'Inclínalo o muévelo de sitio. Si se va corriendo, apunta al centro y toca.', tPad: 'Con el dedo', tPadNota: 'Arrastra aquí: es la pantalla grande', tSinSensor: 'Este teléfono no dio permiso para el movimiento. Pinta con el dedo.', tManos: 'Manos y cámara', tFotoNota: 'La foto se guarda en la pantalla grande', trazos: (n: number) => (n === 1 ? '1 trazo' : `${n} trazos`),
};
type Textos = typeof es;

const en: Textos = {
  sonidoSi: 'Sound on', sonidoNo: 'Sound off', ayuda: 'How to paint', idioma: 'Español', esconde: 'Show only the piece', ensena: 'Show controls', secciones: 'Sections',
  kPieza: 'Piece', kLata: 'Can', kColor: 'Color', kEscena: 'Scene', kFoto: 'Photo', kPinta: 'Paint',
  eListo: 'Can ready', eTira: 'Spraying', eMueve: 'Moving the view', eCine: 'Time-lapse', eManos: (n) => `${n} of 2 hands`, eNoMano: 'Show your hand', eTel: 'Phone is the can', ePaleta: 'Phone is the palette', eBaja: 'Low pressure: shake',
  pinta: 'Paint', mueve: 'Move', pintaTip: 'Drag to paint. Right button or two fingers to turn.', mueveTip: 'Drag to turn the view', centra: 'Center the view', deshace: 'Undo', rehace: 'Redo', limpia: 'Clear the piece', izq: 'Turn left', der: 'Turn right', agita: 'Shake the can',
  limpio: 'Piece cleared', agitada: 'Can shaken: pressure at 100%',
  donde: 'Where you paint', mPieza: 'Piece', mMuro: 'Wall', mAire: 'Air', aireNota: 'Strokes that float. Paint, turn the view and keep going from the other side.',
  busca: 'Search: mask, coquí, house…', todo: 'All', suerte: 'Surprise me', piezas: (n) => (n === 1 ? '1 piece' : `${n} pieces`), vivo: 'Live', copia: 'Saved copy', nada: 'Nothing by that name. Try another word.', mas: 'Show more', anos: (a, b) => (a === b ? `${a}` : `${a} to ${b}`),
  highcoon: 'Highcoon is one of ours: the scientist raccoon of Spatialgineers.',
  azar: 'New at random', azarCareta: 'Mask', azarCemi: 'Cemí', azarNota: 'Made right here by the Brawlrikua generator. The ones you get stay at hand, with their paint.', azares: 'The ones you have made', haciendo: 'Making it right now',
  marca: 'House pieces', tuyo: 'Your model', sube: 'Upload .glb or .obj', subeNota: 'It stays on your device. A .gltf must have everything embedded.', subiendo: 'Opening your model', subeFalla: 'That file did not open. Try a .glb.',
  muros: 'Wall', gPR: 'Puerto Rico', gCalle: 'Street', gSGX: 'SGX',
  cargando: 'Getting the piece', falla: 'We could not get the piece. Check your connection.', otra: 'Try again',
  capa: 'Base coat', giro: 'Turn', giraSolo: 'Keep it turning', lineas: 'Light lines',
  chorro: 'Spray', plantilla: 'Stencil', valvulas: 'Cap', ajuste: 'Tuning', grosor: 'Width', presion: 'Pressure', goteo: 'Drip', dispersion: 'Scatter', distancia: 'Distance', simetria: 'Symmetry',
  tagTxt: 'Your tag', angulo: 'Angle', escala: 'Size', fija: 'Pin it here', suelta: 'Release', alCentro: 'Pin to center', quita: 'Remove stencil', plantillaNota: 'Loose: each stroke stamps it where it starts. Pinned: paint over it as much as you like.', fijada: 'Stencil pinned: paint over it', soltada: 'Stencil released',
  propio: 'Your color', segunda: 'Other hand', segundaNota: 'With both hands, each one carries its own color.', casa: 'The six pillars', calle: 'Street',
  lugar: 'Place', luz: 'Light', cine: 'Time-lapse', verCine: 'Watch it paint itself', paraCine: 'Stop', demo: 'Paint a demo', sinObra: 'Paint something first', cineFin: 'That is how it was painted', sello: 'SGX frame on the photo',
  kModos: 'Modes', kAjustes: 'Settings', moPuesto: 'On', moDedo: 'Finger', moKiosko: 'Kiosk', moKioskoNota: 'A screen for fairs and workshops: each person paints for a turn and takes the photo home on their phone. You choose the time and what gets painted.', moKioskoAbre: 'Open the kiosk',
  ajIdioma: 'Language', ajImagen: 'Picture', ajAuto: 'Automatic', ajAlta: 'High', ajLigera: 'Light', ajImagenNota: { auto: 'Steps down by itself if the device is slow.', alta: 'Full glow and detail, always.', ligera: 'Less detail. Uses less battery.' }, ajLlena: 'Full screen', ajSonido: 'Sound', ajSuena: 'Can sounds', ajAyuda: 'Help', ajFabrica: 'Start over', ajFabricaNota: 'Can, color, scene and settings go back to how they came. What you painted stays.', ajFabricaB: 'Back to defaults', ajSeguro: 'Tap again to confirm', ajFabricaYa: 'Everything is back to defaults',
  ajAtajos: [['B / V', 'Paint / move'], ['← →', 'Turn the piece'], ['R', 'Center the view'], ['Z / ⇧Z', 'Undo / redo'], ['[ ]', 'Turn the stencil'], ['L', 'Lock the stencil'], ['H', 'Show only the piece']] as [string, string][],
  telefono: 'Phone', manos: 'Hands', telNota: 'Your phone becomes the can: aim, squeeze and paint on this screen.', telAbre: 'Connect a phone', telEspera: 'Preparing the link', telFalla: 'The link service did not answer. Try again.', telEscanea: 'Scan with your phone camera', telCopia: 'Copy the link', copiado: 'Link copied', telVer: 'See the remote here', telSi: 'Phone connected', telNo: 'The phone disconnected', rolLata: 'It is the can', rolPaleta: 'It is the palette', calibrado: 'Center set',
  camSi: 'Turn the camera on', camNo: 'Turn the camera off', camCarga: 'Getting hands ready', camFalla: 'We could not use the camera. Allow it in your browser and try again.', privado: 'Video never leaves your device.', manosNota: 'Pinch thumb and index to spray.', cuarto: 'Your room behind', dosManos: 'Second hand', dosPintan: 'Paints too', dosControla: 'Gestures only', gestos: 'Gestures', gestosNota: 'Touch your thumb with each finger.', dedos: { middle: 'Middle', ring: 'Ring', pinky: 'Pinky' }, prueba: 'Try',
  fotoOk: 'Photo saved', fotoNo: 'The photo did not work. Try again.', mision: 'Mission', paseDominio: 'This site cannot open the SGX Pass yet. Your missions are saved here.', paseFalla: 'We could not open your SGX Pass. Try again.',
  nube: 'Cloud presets', nubeNota: 'Sign in with Google and your can, color and scene looks follow you to any device. It is the same account as your SGX Pass.', nubeEntra: 'Sign in with Google', nubeSale: 'Sign out', nubeTu: 'Your account', nubeVerifica: 'Verify your Google email to save to the cloud.', nubeNombre: 'Preset name', nubeGuarda: 'Save current', nubeGuardado: 'Preset saved', nubeBorra: 'Delete preset', nubeVacio: 'No saved presets yet.', nubeError: 'Could not sync right now. Try again.',
  pKick: 'Spatialgineers · Puerto Rico', pTitulo: 'Grab the can', pLead: 'Paint vejigante masks, sentry boxes, coquíes and the whole SGX Almacén in 3D. Or hit a wall.', p1: 'With a finger or mouse', p1b: 'Drag to paint. Two fingers or right button turn the piece.', p2: 'With your phone', p2b: 'Scan the code and your phone is the can.', p3: 'With your hands', p3b: 'Turn the camera on and paint in the air.', pDale: 'Start painting', pTel: 'Use my phone', pKiosko: 'Kiosk mode', cierra: 'Close',
  caidaTitulo: 'The can is jammed', caidaTexto: 'Something did not open. What you painted is still saved on this device.', caidaBoton: 'Open it again', sinDibujo: 'The device dropped the 3D view.', hayNueva: 'There is a new version', actualiza: 'Update',
  tTitulo: 'Your phone is the can', tLead: 'Aim at the big screen and squeeze. Shake it when pressure drops.', tLata: 'Use it as the can', tPaleta: 'Palette only', tPaletaNota: 'Change colors and caps while you paint with your hands.', tBusca: 'Looking for the screen', tConectado: 'Connected', tPrevia: 'Preview', tSe: 'Connection lost. Reconnecting.', tFalla: 'We could not find that screen. Scan the code again.', tAprieta: 'Squeeze to paint', tSuelta: 'Spraying', tCentro: 'Aim at the center and tap', tMover: 'Motion', tMoverNota: 'Tilt it or move it around. If it drifts, aim at the center and tap.', tPad: 'Finger', tPadNota: 'Drag here: this is the big screen', tSinSensor: 'This phone did not allow motion. Paint with your finger.', tManos: 'Hands and camera', tFotoNota: 'The photo is saved on the big screen', trazos: (n) => (n === 1 ? '1 stroke' : `${n} strokes`),
};

const T = { es, en };
export const useT = (): Textos => T[useLang((s) => s.lang)];
export const getT = (): Textos => T[useLang.getState().lang];

/** Nombres de las listas: español e inglés, por id. */
const NOMBRES: Record<string, [string, string]> = {
  skinny: ['Fina', 'Skinny'], fat: ['Gorda', 'Fat'], flare: ['Nube', 'Flare'], calligraphy: ['Biselada', 'Chisel'], chrome: ['Cromo', 'Chrome'], neon_uv: ['Neón', 'Neon'],
  none: ['Sin plantilla', 'No stencil'], sgx_bolt: ['Rayo', 'Bolt'], sgx_gear: ['Engranaje', 'Gear'], sgx_seal: ['Icono SGX', 'SGX icon'], crown: ['Corona', 'Crown'], arrow: ['Flecha', 'Arrow'], target: ['Mira', 'Target'], custom_tag: ['Tu tag', 'Your tag'],
  off: ['Ninguna', 'None'], mirror_x: ['Espejo', 'Mirror'], quad: ['Por cuatro', 'Four-way'],
  pr_encalado: ['Encalado', 'Whitewash'], pr_roto: ['Encalado viejo', 'Old whitewash'], pr_madera: ['Casa criolla', 'Criolla house'], pr_zinc: ['Zinc', 'Zinc'], pr_muralla: ['Muralla', 'City wall'], pr_adoquin: ['Adoquín', 'Cobblestone'],
  concrete: ['Hormigón', 'Concrete'], ph_brick: ['Ladrillo', 'Brick'], ph_shutter: ['Tormentera', 'Shutter'], ph_cracked: ['Agrietado', 'Cracked'], ph_container: ['Vagón de muelle', 'Container'], subway: ['Acero', 'Steel'],
  sgx_circuit: ['Circuito', 'Circuit'], sgx_pillars: ['Seis pilares', 'Six pillars'], sgx_gears: ['Engranajes', 'Gears'], sgx_holodeck: ['Retícula', 'Grid'], sgx_energy_net: ['Red de energía', 'Energy net'],
  'viejo-san-juan': ['Viejo San Juan', 'Old San Juan'], 'el-barrio': ['El Barrio', 'El Barrio'], 'la-muralla': ['La Muralla', 'The city wall'], 'el-batey': ['El Batey', 'El Batey'], 'la-playa': ['La Playa', 'The beach'], 'montana': ['La Montaña', 'The mountain'], 'yucayeque': ['El Yucayeque', 'Taíno village'], 'canaveral': ['El Cañaveral', 'Sugarcane field'], 'la_plaza': ['La Plaza', 'La Plaza'], 'guild_hall': ['Guild Hall', 'Guild Hall'],
  'luz:gallery': ['Más clara', 'Brighter'], 'luz:night_neon': ['Noche neón', 'Neon night'], 'luz:summit': ['La del lugar', 'As is'],
  original: ['Original', 'Original'], encalado: ['Encalada', 'Whitewash'], clay_primer: ['Primer gris', 'Gray primer'], sgx_metal: ['Metal SGX', 'SGX metal'], 'capa:chrome': ['Cromo', 'Chrome'],
  next_color: ['Próximo color', 'Next color'], prev_color: ['Color anterior', 'Previous color'], next_cap: ['Cambiar válvula', 'Next cap'], cycle_size: ['Cambiar grosor', 'Change width'], toggle_stencil_lock: ['Fijar plantilla', 'Pin stencil'], cycle_stencil: ['Cambiar plantilla', 'Next stencil'], cycle_symmetry: ['Cambiar simetría', 'Change symmetry'], cycle_lighting: ['Cambiar la luz', 'Change light'], cycle_stage: ['Cambiar de lugar', 'Change place'], shake_can: ['Agitar la lata', 'Shake the can'], undo: ['Deshacer', 'Undo'], 'gesto:none': ['Nada', 'Nothing'],
  artist: ['Artista', 'Artist'], stencil: ['Plantillas', 'Stencils'], neon_fx: ['Efectos', 'Effects'],
  story: ['Story', 'Story'], showcase: ['Showcase', 'Showcase'], spark: ['Spark', 'Spark'], stage: ['Stage', 'Stage'], system: ['System', 'System'], synthesize: ['Synthesize', 'Synthesize'], sgx_icon: ['Icono SGX', 'SGX icon'], spray_can: ['Lata', 'Spray can'], custom_model: ['Tu modelo', 'Your model'],
};
export const nombreDe = (id: string, lang: Lang): string => NOMBRES[id]?.[lang === 'es' ? 0 : 1] ?? id;
