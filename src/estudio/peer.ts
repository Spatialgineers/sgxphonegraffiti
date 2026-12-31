import type { Peer as TPeer } from 'peerjs';
import { insiste } from '../insiste';

/** El enlace entre el teléfono y la pantalla. Para probar en casa: VITE_PEER_HOST y VITE_PEER_PORT con un servidor `peer` local. */
export async function abrePeer(): Promise<TPeer> {
  const { Peer } = await insiste(() => import('peerjs'));
  const host = import.meta.env.VITE_PEER_HOST as string | undefined;
  return host ? new Peer({ host, port: Number(import.meta.env.VITE_PEER_PORT ?? 9000), path: '/', secure: false }) : new Peer();
}
