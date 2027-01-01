/** ?kiosko abre el modo de eventos: ahí no se guarda nada de quien pinta, ni se usa la cuenta de quien montó el equipo. */
export const enKiosko = typeof location !== 'undefined' && new URLSearchParams(location.search).has('kiosko');
