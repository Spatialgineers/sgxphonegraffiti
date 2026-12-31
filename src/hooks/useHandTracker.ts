import { useCallback, useEffect, useRef, useState } from 'react';
import type { HandLandmarker as Rastreador } from '@mediapipe/tasks-vision';
import {
  createInitialFingerPinchState,
  detectFingerPinchGesture,
  FingerPinchState,
} from '../engine/sprayMath';
import { insiste } from '../insiste';
import { FingerGestureSlot } from '../types/graffiti';

export interface TrackedHandFrame {
  slot: 0 | 1;
  handedness: 'Left' | 'Right';
  detected: boolean;
  nx: number;       // 0..1 mirrored horizontal screen coord
  ny: number;       // 0..1 vertical screen coord
  nz: number;       // palm scale depth proxy
  isPinching: boolean;
  pressure: number; // 0..1 continuous thumb+index pinch squeeze
  activeGesture: FingerGestureSlot | null;
}

export type HandTrackerStatus = 'idle' | 'loading' | 'active' | 'error';

interface UseHandTrackerOptions {
  enabled: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onHandsFrame: (hands: TrackedHandFrame[]) => void;
  onGestureTrigger?: (slot: FingerGestureSlot, handLabel: 'Left' | 'Right') => void;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

interface PerHandInternal {
  nx: number;
  ny: number;
  nz: number;
  initialized: boolean;
  pinchState: FingerPinchState;
  lastGestureAt: number;
  lastGestureSlot: FingerGestureSlot | null;
}

function makeInternalHand(): PerHandInternal {
  return {
    nx: 0.5,
    ny: 0.5,
    nz: 0.16,
    initialized: false,
    pinchState: createInitialFingerPinchState(),
    lastGestureAt: 0,
    lastGestureSlot: null,
  };
}

/**
 * Real-time On-Device TWO-HAND Tracking Hook via MediaPipe Tasks Vision + Webcam.
 * - Tracks up to 2 simultaneous hands for 2-handed AR graffiti!
 * - Thumb + Index pinch sprays continuously with squeeze pressure.
 * - Thumb + Middle / Ring / Pinky pinches fire customizable AR variable gestures with cooldown.
 */
export function useHandTracker({
  enabled,
  videoRef,
  overlayCanvasRef,
  onHandsFrame,
  onGestureTrigger,
}: UseHandTrackerOptions) {
  const [status, setStatus] = useState<HandTrackerStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [handsDetectedCount, setHandsDetectedCount] = useState(0);

  const landmarkerRef = useRef<Rastreador | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const handTrackersRef = useRef<[PerHandInternal, PerHandInternal]>([
    makeInternalHand(),
    makeInternalHand(),
  ]);

  const onHandsFrameRef = useRef(onHandsFrame);
  const onGestureTriggerRef = useRef(onGestureTrigger);

  useEffect(() => {
    onHandsFrameRef.current = onHandsFrame;
  }, [onHandsFrame]);

  useEffect(() => {
    onGestureTriggerRef.current = onGestureTrigger;
  }, [onGestureTrigger]);

  const stopTracker = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
    }
    handTrackersRef.current = [makeInternalHand(), makeInternalHand()];
    setHandsDetectedCount(0);
    setStatus('idle');
  }, [overlayCanvasRef, videoRef]);

  useEffect(() => {
    if (!enabled) {
      stopTracker();
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setErrorMsg(null);

    async function init() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Tu navegador no soporta acceso a cámara WebRTC.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        // Load MediaPipe HandLandmarker with numHands: 2 for two-handed AR painting!
        if (!landmarkerRef.current) {
          const { FilesetResolver, HandLandmarker } = await insiste(() => import('@mediapipe/tasks-vision'));
          const vision = await FilesetResolver.forVisionTasks(
            `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${__MEDIAPIPE_VERSION__}/wasm`
          );
          try {
            landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
                delegate: 'GPU',
              },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.52,
              minHandPresenceConfidence: 0.52,
              minTrackingConfidence: 0.48,
            });
          } catch {
            landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath:
                  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
                delegate: 'CPU',
              },
              runningMode: 'VIDEO',
              numHands: 2,
            });
          }
        }

        if (cancelled) return;
        setStatus('active');

        let lastVideoTime = -1;
        const loop = () => {
          if (cancelled) return;
          const vid = videoRef.current;
          const lm = landmarkerRef.current;

          if (vid && lm && vid.readyState >= 2 && vid.currentTime !== lastVideoTime) {
            lastVideoTime = vid.currentTime;
            const now = performance.now();
            const res = lm.detectForVideo(vid, now);

            const canvas = overlayCanvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (canvas && ctx) {
              ctx.save();
              ctx.globalAlpha = 0.6;
              ctx.scale(-1, 1);
              ctx.drawImage(vid, -canvas.width, 0, canvas.width, canvas.height);
              ctx.restore();
            }

            const detectedLandmarks = res.landmarks || [];
            const detectedHandedness = res.handedness || [];
            const count = Math.min(2, detectedLandmarks.length);
            setHandsDetectedCount(count);

            const frames: TrackedHandFrame[] = [];

            // Sort detected hands consistently: Right hand first (slot 0), Left hand second (slot 1)
            const indexed = detectedLandmarks.slice(0, 2).map((pts, i) => {
              const rawCat = detectedHandedness[i]?.[0]?.categoryName;
              // Mirror camera flips MediaPipe Left/Right naturally
              const handedness: 'Left' | 'Right' = rawCat === 'Left' ? 'Right' : 'Left';
              return { pts, handedness };
            });

            // Cada mano se queda con su lata: se reparte por cercanía a donde estaba, no por cuál llegó primero.
            const [t0, t1] = handTrackersRef.current;
            const lejos = (m: (typeof indexed)[number], t: PerHandInternal) =>
              t.initialized ? Math.hypot(1 - m.pts[8].x - t.nx, m.pts[8].y - t.ny) : 0.6;
            let puestas: ((typeof indexed)[number] | undefined)[] = [];
            if (indexed.length === 2) {
              const [a, b] = indexed;
              const derecho = t0.initialized || t1.initialized ? lejos(a, t0) + lejos(b, t1) <= lejos(b, t0) + lejos(a, t1) : a.handedness === 'Right';
              puestas = derecho ? [a, b] : [b, a];
            } else if (indexed.length === 1) {
              const m = indexed[0];
              puestas = t1.initialized && t1.pinchState.index && lejos(m, t1) < lejos(m, t0) ? [undefined, m] : [m];
            }

            for (let slot = 0; slot < 2; slot++) {
              const tracker = handTrackersRef.current[slot];
              const item = puestas[slot];
              if (!item) {
                tracker.pinchState = createInitialFingerPinchState();
                tracker.initialized = false;
                continue;
              }

              const { pts, handedness } = item;
              const wrist = pts[0];
              const thumbTip = pts[4];
              const indexTip = pts[8];
              const middleMcp = pts[9];
              const middleTip = pts[12];
              const ringTip = pts[16];
              const pinkyTip = pts[20];

              const rawX = 1 - (indexTip.x * 0.72 + thumbTip.x * 0.28);
              const rawY = indexTip.y * 0.72 + thumbTip.y * 0.28;
              const palmSize = Math.max(
                0.06,
                Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y)
              );

              const distToThumb = (tip: { x: number; y: number }) =>
                Math.hypot(tip.x - thumbTip.x, tip.y - thumbTip.y) / palmSize;

              const evalRes = detectFingerPinchGesture(
                {
                  index: distToThumb(indexTip),
                  middle: distToThumb(middleTip),
                  ring: distToThumb(ringTip),
                  pinky: distToThumb(pinkyTip),
                },
                tracker.pinchState
              );
              tracker.pinchState = evalRes.state;

              if (evalRes.triggered && now - tracker.lastGestureAt > 420) {
                tracker.lastGestureAt = now;
                tracker.lastGestureSlot = evalRes.triggered;
                onGestureTriggerRef.current?.(evalRes.triggered, handedness);
              }

              if (!tracker.initialized) {
                tracker.nx = rawX;
                tracker.ny = rawY;
                tracker.nz = palmSize;
                tracker.initialized = true;
              } else {
                tracker.nx += (rawX - tracker.nx) * 0.38;
                tracker.ny += (rawY - tracker.ny) * 0.38;
                tracker.nz += (palmSize - tracker.nz) * 0.25;
              }

              const activeGesture =
                now - tracker.lastGestureAt < 500 ? tracker.lastGestureSlot : null;

              frames.push({
                slot: slot as 0 | 1,
                handedness,
                detected: true,
                nx: tracker.nx,
                ny: tracker.ny,
                nz: tracker.nz,
                isPinching: evalRes.state.index,
                pressure: evalRes.sprayPressure,
                activeGesture,
              });

              // Draw crisp dual-hand SGX skeleton in PiP overlay
              if (canvas && ctx) {
                const cw = canvas.width;
                const ch = canvas.height;
                const baseStroke = slot === 0 ? '#00DDFF' : '#D98A1A';
                ctx.lineWidth = 3;
                ctx.strokeStyle = evalRes.state.index
                  ? '#FDCC0D'
                  : activeGesture
                  ? '#FFFFFF'
                  : baseStroke;

                for (const [a, b] of HAND_CONNECTIONS) {
                  const pa = pts[a];
                  const pb = pts[b];
                  ctx.beginPath();
                  ctx.moveTo((1 - pa.x) * cw, pa.y * ch);
                  ctx.lineTo((1 - pb.x) * cw, pb.y * ch);
                  ctx.stroke();
                }

                // Highlight finger tips (Thumb, Index, Middle, Ring, Pinky)
                const tipIndices = [4, 8, 12, 16, 20];
                tipIndices.forEach((ti, idx) => {
                  const tp = pts[ti];
                  const tx = (1 - tp.x) * cw;
                  const ty = tp.y * ch;
                  const isActiveTip =
                    (idx === 1 && evalRes.state.index) ||
                    (idx === 2 && evalRes.state.middle) ||
                    (idx === 3 && evalRes.state.ring) ||
                    (idx === 4 && evalRes.state.pinky);
                  ctx.fillStyle = isActiveTip ? '#FDCC0D' : idx === 0 ? '#FFFFFF' : baseStroke;
                  ctx.fillRect(tx - 5, ty - 5, 10, 10);
                });
              }
            }

            onHandsFrameRef.current(frames);
          }
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo activar la cámara para rastreo de manos AR.';
        setErrorMsg(msg);
        setStatus('error');
      }
    }

    init();
    return () => {
      cancelled = true;
      stopTracker();
    };
  }, [enabled, overlayCanvasRef, stopTracker, videoRef]);

  return { status, errorMsg, handsDetectedCount, handDetected: handsDetectedCount > 0 };
}
