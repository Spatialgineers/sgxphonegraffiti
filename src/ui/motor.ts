import { useEffect, useRef, useState, type RefObject } from 'react';
import { AerosolAudioEngine } from '../engine/audioEngine';
import { GraffitiSceneEngine } from '../engine/graffitiScene';
import { alTrazo, cambia, monta, useEstudio } from '../estudio/estudio';
import { getT } from '../i18n';
import { enKiosko } from '../kiosko/modo';
import { avisa } from './toast';

/** Monta el motor y le dice cuánto tapan los paneles. */
export function useMotor(hueco: RefObject<HTMLDivElement | null>) {
  const lienzo = useRef<HTMLDivElement>(null);
  const [perdido, setPerdido] = useState(false);
  if (perdido) throw new Error(getT().sinDibujo);
  useEffect(() => {
    const caja = lienzo.current!;
    const audio = new AerosolAudioEngine();
    const motor = new GraffitiSceneEngine(caja, useEstudio.getState().s, {
      onTelemetry: (tele) => cambia({ tele }),
      onSprayAudio: (va, s, fuerza) => audio.updateSpray(va, s.capType, s.pressure * fuerza),
      onReplayComplete: () => {
        if (enKiosko) return;
        audio.playReward();
        avisa(getT().cineFin);
      },
      onPieza: (pieza) => cambia({ pieza }),
      onSitio: (sitio) => cambia({ sitio }),
      onTrazo: alTrazo,
    });
    monta(motor, audio);
    // Si el equipo suelta el dibujo y no vuelve en cinco segundos, se dice.
    let suelto = 0;
    const alPerder = (e: Event) => (e.preventDefault(), (suelto = window.setTimeout(() => setPerdido(true), 5000)));
    const alVolver = () => clearTimeout(suelto);
    caja.addEventListener('webglcontextlost', alPerder, true);
    caja.addEventListener('webglcontextrestored', alVolver, true);
    const mide = () => {
      const a = caja.getBoundingClientRect();
      const b = hueco.current?.getBoundingClientRect();
      if (a.width && b?.width) motor.ponMargen({ arriba: b.top - a.top, izquierda: b.left - a.left, derecha: a.right - b.right, abajo: a.bottom - b.bottom });
    };
    const ojo = new ResizeObserver(mide);
    ojo.observe(caja);
    if (hueco.current) ojo.observe(hueco.current);
    mide();
    return () => {
      ojo.disconnect();
      clearTimeout(suelto);
      caja.removeEventListener('webglcontextlost', alPerder, true);
      caja.removeEventListener('webglcontextrestored', alVolver, true);
      monta(null, null);
      motor.dispose();
      audio.dispose();
    };
  }, [hueco]);
  return lienzo;
}
