import { drawSgxSealBadge } from '../engine/sgxSealRenderer';
import { traceLocalStencilPath } from '../engine/wallTextures';
import type { StencilType } from '../types/graffiti';

const LADO = 256;
let ultima: { firma: string; hueco: Uint8Array } | null = null;

/** El dibujo de la plantilla como una máscara de 256 × 256: dónde hay hueco. */
export function huecoDe(tipo: StencilType, texto: string): (x: number, y: number) => boolean {
  const firma = `${tipo}|${texto}`;
  if (ultima?.firma !== firma) {
    const c = document.createElement('canvas');
    c.width = c.height = LADO;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.translate(LADO / 2, LADO / 2);
    x.fillStyle = '#fff';
    if (tipo === 'custom_tag') {
      const t = (texto || 'SGX').trim().slice(0, 10).toUpperCase() || 'SGX';
      let px = 150;
      const pon = () => (x.font = `700 ${px}px "SGX Volt Title", Orbitron, sans-serif`);
      pon();
      px = Math.min(150, (px * LADO * 0.94) / x.measureText(t).width);
      pon();
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(t, 0, 0);
    } else if (tipo === 'sgx_seal') {
      drawSgxSealBadge(x, 0, 0, LADO * 0.46, { ringColor: '#fff', accentColor: '#fff', textColor: '#fff' }, '');
    } else {
      traceLocalStencilPath(x, tipo, LADO * 0.47);
      x.fill('evenodd');
    }
    const d = x.getImageData(0, 0, LADO, LADO).data;
    const hueco = new Uint8Array(LADO * LADO);
    for (let i = 0; i < hueco.length; i++) hueco[i] = d[i * 4 + 3] > 90 ? 1 : 0;
    ultima = { firma, hueco };
  }
  const { hueco } = ultima;
  return (a, b) => {
    const i = Math.floor((a * 0.5 + 0.5) * LADO);
    const j = Math.floor((0.5 - b * 0.5) * LADO);
    return i >= 0 && j >= 0 && i < LADO && j < LADO && hueco[j * LADO + i] === 1;
  };
}
