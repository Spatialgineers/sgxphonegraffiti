import { useCallback, useEffect, useRef } from 'react';
import { cambia, elMotor, elVideo, gestoDeDedo, useEstudio } from '../estudio/estudio';
import { useHandTracker, type TrackedHandFrame } from '../hooks/useHandTracker';

/** La cámara: el video del cuarto va detrás de la obra, y la mano con su esqueleto en el visor de la esquina. */
export function useManos() {
  const video = useRef<HTMLVideoElement>(null);
  const visor = useRef<HTMLCanvasElement>(null);
  const manos = useEstudio((e) => e.manos);

  const alCuadro = useCallback((h: TrackedHandFrame[]) => {
    if (!useEstudio.getState().manos) return;
    if (h.length) elMotor()?.updateFromHands(h);
    else elMotor()?.stopExternalSpray();
  }, []);
  const { status, handsDetectedCount } = useHandTracker({ enabled: manos, videoRef: video, overlayCanvasRef: visor, onHandsFrame: alCuadro, onGestureTrigger: gestoDeDedo });

  useEffect(() => {
    elVideo.ahora = video.current;
  }, []);
  useEffect(() => {
    if (manos) cambia({ manosEstado: status === 'active' ? 'listo' : status === 'error' ? 'falla' : 'cargando', manosN: handsDetectedCount });
  }, [manos, status, handsDetectedCount]);
  return { video, visor };
}
