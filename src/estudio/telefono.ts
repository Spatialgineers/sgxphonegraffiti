import type { DataConnection, Peer } from 'peerjs';
import { getT } from '../i18n';
import { ACCIONES, type Accion, type PeerMessage, type SpraySettings } from '../types/graffiti';
import { avisa } from '../ui/toast';
import { limpia } from './ajustes';
import { abrePeer } from './peer';
import { cambia, elMotor, entrada, hace, pon, useEstudio } from './estudio';

/** La pantalla grande: espera al teléfono, le obedece y le cuenta cómo va todo. */
let peer: Peer | null = null;
let con: DataConnection | null = null;
let vigia = 0;
const lee = useEstudio.getState;

/** En un evento, quién entra y qué puede cambiar lo decide el kiosko (src/kiosko/kiosko.ts). */
export interface Anfitrion {
  /** true: es la lata de este turno. Si no, el kiosko ya le contestó. */
  entra(c: DataConnection): boolean;
  entro(): void;
  toca(): void;
  deja(p: Partial<SpraySettings>): Partial<SpraySettings>;
  /** true: lo atendió el kiosko. */
  manda(a: Accion): boolean;
  cuenta(): Extract<PeerMessage, { type: 'host_sync' }>['kiosko'];
  cola: string;
}
let anfitrion: Anfitrion | null = null;
export const ponAnfitrion = (a: Anfitrion | null) => void (anfitrion = a);

/** Le dice algo al teléfono y lo suelta. */
export function sueltaTelefono(m: PeerMessage): void {
  const c = con;
  con = null;
  clearTimeout(vigia);
  elMotor()?.stopExternalSpray();
  enlace({ conectado: false });
  if (c) despide(c, m);
}
export function despide(c: DataConnection, m: PeerMessage): void {
  const di = () => {
    c.send(m);
    // El teléfono cierra cuando lo recibió. Si no contesta, se cierra aquí.
    setTimeout(() => c.close(), 20000);
  };
  if (c.open) di();
  else c.on('open', di);
}
const enlace = (p: Partial<ReturnType<typeof lee>['enlace']>) => cambia((s) => ({ enlace: { ...s.enlace, ...p } }));

export const enlaceDelMando = (id: string) => `${location.origin}${location.pathname}?host=${encodeURIComponent(id)}${anfitrion ? `&t=${anfitrion.cola}` : ''}`;

export async function abreEnlace(): Promise<void> {
  if (peer || lee().enlace.estado === 'abriendo') return;
  enlace({ estado: 'abriendo' });
  try {
    const p = await abrePeer();
    peer = p;
    p.on('open', (id) => enlace({ id, estado: 'listo' }));
    p.on('disconnected', () => !p.destroyed && setTimeout(() => !p.destroyed && p.disconnected && p.reconnect(), 2000));
    p.on('error', (e) => {
      // Si ya hay un teléfono conectado, que se caiga el servicio de enlace no importa.
      if (con?.open || /peer-unavailable/.test(e.type)) return;
      p.destroy();
      peer = null;
      enlace({ estado: 'falla' });
    });
    p.on('connection', recibe);
  } catch {
    enlace({ estado: 'falla' });
  }
}

function recibe(c: DataConnection): void {
  if (anfitrion && !anfitrion.entra(c)) return;
  // El último que llega manda: así un teléfono que recargó la página vuelve a entrar.
  const viejo = con;
  con = c;
  viejo?.close();
  c.on('open', () => {
    enlace({ conectado: true });
    avisa(getT().telSi);
    anfitrion?.entro();
    cuenta(true);
  });
  c.on('data', (m) => con === c && obedece(m as PeerMessage));
  c.on('close', () => {
    if (con !== c) return;
    con = null;
    calla();
    enlace({ conectado: false });
    avisa(getT().telNo);
  });
}

const calla = () => {
  clearTimeout(vigia);
  if (!lee().manos) elMotor()?.stopExternalSpray();
};

function obedece(m: PeerMessage): void {
  if (!m || typeof m !== 'object') return;
  const motor = elMotor();
  if (m.type === 'role') {
    if (m.role !== 'palette_only' && m.role !== 'can_and_palette') return;
    enlace({ rol: m.role });
    calla();
  } else if (m.type === 'state') {
    anfitrion?.toca();
    pon(anfitrion ? anfitrion.deja(limpia(m.state)) : limpia(m.state));
  } else if (m.type === 'action') {
    anfitrion?.toca();
    if (ACCIONES.includes(m.action) && !anfitrion?.manda(m.action)) hace(m.action);
  } else if (m.type === 'calibrate') {
    if (![m.alpha, m.beta, m.gamma].every(Number.isFinite)) return;
    motor?.calibrateImu(m.alpha, m.beta, m.gamma);
    avisa(getT().calibrado);
  } else if (m.type === 'imu' || m.type === 'pad') {
    if (lee().manos) return;
    if (m.type === 'imu') {
      if (![m.alpha, m.beta, m.gamma].every(Number.isFinite)) return;
      motor?.updateFromPhoneImu(m.alpha, m.beta, m.gamma, m.isSpraying === true, 1);
    } else {
      if (![m.x, m.y].every(Number.isFinite)) return;
      motor?.updateFromPad(m.x, m.y, m.isSpraying === true);
    }
    // Si el teléfono se apaga con el dedo puesto, la lata no se queda tirando.
    clearTimeout(vigia);
    if (m.isSpraying) anfitrion?.toca();
    if (m.isSpraying) vigia = window.setTimeout(calla, 700);
  }
}

let firma = '';
let espera = 0;
export function cuenta(ya = false): void {
  if (!con?.open) return;
  if (espera && !ya) return;
  clearTimeout(espera);
  const { s, tele } = lee();
  const m: PeerMessage = { type: 'host_sync', state: s, activeInput: entrada(), strokeCount: tele.strokeCount, canPressure: Math.round(tele.canPressure * 20) / 20, replaying: tele.isReplaying, manos: lee().manos, ...(anfitrion ? { kiosko: anfitrion.cuenta() } : {}) };
  const f = JSON.stringify(m);
  if (f !== firma || ya) con.send(m);
  firma = f;
  espera = window.setTimeout(() => {
    espera = 0;
    if (JSON.stringify(lee().s) !== JSON.stringify(m.state)) cuenta();
  }, 90);
}
useEstudio.subscribe(() => cuenta());
