import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { QRCodeSVG } from 'qrcode.react';
import { HexColorPicker } from 'react-colorful';
import {
  Award,
  Box,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FlipHorizontal2,
  Hand,
  Layers,
  Lock,
  Orbit,
  Paintbrush,
  Pin,
  PinOff,
  Play,
  QrCode,
  Redo2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALL_SWATCHES,
  AssetSurfaceFinish,
  CAP_LIST,
  DEFAULT_GESTURE_BINDINGS,
  DEFAULT_SPRAY_SETTINGS,
  FingerGestureSlot,
  GESTURE_ACTION_LIST,
  GESTURE_PRESETS,
  GestureAction,
  GestureBindings,
  InputSource,
  LIGHTING_LIST,
  PAINTABLE_ASSET_LIST,
  PaintableAssetId,
  PeerMessage,
  PhoneRole,
  SpraySettings,
  STAGE_LIST,
  STENCIL_LIST,
  SYMMETRY_LIST,
  WALL_LIST,
} from '../types/graffiti';
import { AerosolAudioEngine } from '../engine/audioEngine';
import { GraffitiSceneEngine, SceneTelemetry } from '../engine/graffitiScene';
import { getPillarByHex } from '../engine/sgxPillars3d';
import { TrackedHandFrame, useHandTracker } from '../hooks/useHandTracker';
import { SgxIconMark, SgxViewfinderCorners } from './SgxMark';

type StudioTab = 'scene' | 'stencil' | 'gestures';

const GESTURE_STORAGE_KEY = 'sgx_ar_gesture_bindings_v1';

function loadSavedGestures(): GestureBindings {
  try {
    const raw = localStorage.getItem(GESTURE_STORAGE_KEY);
    if (!raw) return DEFAULT_GESTURE_BINDINGS;
    const parsed = JSON.parse(raw) as Partial<GestureBindings>;
    return {
      middle: parsed.middle ?? DEFAULT_GESTURE_BINDINGS.middle,
      ring: parsed.ring ?? DEFAULT_GESTURE_BINDINGS.ring,
      pinky: parsed.pinky ?? DEFAULT_GESTURE_BINDINGS.pinky,
    };
  } catch {
    return DEFAULT_GESTURE_BINDINGS;
  }
}

function getActionShortLabel(action: GestureAction): string {
  return GESTURE_ACTION_LIST.find((a) => a.id === action)?.shortLabel ?? 'OFF';
}

/**
 * SGX-Rffiti — XR Graffiti & 3D Spray Studio
 * - Direct 3D Asset Surface Spray-Painting (6 SGX Pillars, SGX Icon, Spray Can, or Custom .GLB/.GLTF/.OBJ)
 * - 2-Handed AR Painting (MediaPipe numHands: 2, Dual 3D Cans, Dual Colors)
 * - Customizable Thumb-to-Finger AR Gestures (Middle / Ring / Pinky)
 * - Fixed / Pinned Wall & 3D Asset Stencils for effortless Touch, Mouse & AR spraying
 * - 5 3D Stages + 12 Walls (Poly Haven 1k PBR + Official SGX MCP Circuit/Pillar/Gear Textures + AR Vivo)
 * - PeerJS WebRTC Phone Companion (Lata 3D IMU + Selector AR)
 */
export const DesktopStudio: React.FC = () => {
  const [settings, setSettings] = useState<SpraySettings>(DEFAULT_SPRAY_SETTINGS);
  const [gestureBindings, setGestureBindings] = useState<GestureBindings>(loadSavedGestures);
  const [lastTriggeredSlot, setLastTriggeredSlot] = useState<FingerGestureSlot | null>(null);
  const [customModelName, setCustomModelName] = useState<string | null>(null);

  const [orbitMode, setOrbitMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hudOpen, setHudOpen] = useState(true);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('scene');
  const [qrOpen, setQrOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [handArEnabled, setHandArEnabled] = useState(false);
  const [peerId, setPeerId] = useState<string | null>(null);
  const [phoneConnected, setPhoneConnected] = useState(false);
  const [phoneRole, setPhoneRole] = useState<PhoneRole>('can_and_palette');
  const [activeInput, setActiveInput] = useState<InputSource>('mouse');
  const [toast, setToast] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);

  const [telemetry, setTelemetry] = useState<SceneTelemetry>({
    x: 0,
    y: 0,
    z: 0,
    isSpraying: false,
    isReplaying: false,
    canPressure: 1.0,
    strokeCount: 0,
    recordedCount: 0,
    canUndo: false,
    canRedo: false,
    isSoftwareGl: false,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const engineRef = useRef<GraffitiSceneEngine | null>(null);
  const audioRef = useRef<AerosolAudioEngine | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const settingsRef = useRef<SpraySettings>(settings);
  const gestureBindingsRef = useRef<GestureBindings>(gestureBindings);
  const handArRef = useRef<boolean>(handArEnabled);
  const toastTimerRef = useRef<number>(0);
  const gestureFlashTimerRef = useRef<number>(0);
  const clearConfirmTimerRef = useRef<number>(0);
  const qrBtnRef = useRef<HTMLButtonElement | null>(null);
  const estudioBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.applySettings(settings);
    if (connRef.current?.open) {
      connRef.current.send({
        type: 'host_sync',
        state: settings,
        activeInput,
        strokeCount: telemetry.strokeCount,
        canPressure: telemetry.canPressure,
      } satisfies PeerMessage);
    }
  }, [settings, activeInput, telemetry.strokeCount, telemetry.canPressure]);

  useEffect(() => {
    gestureBindingsRef.current = gestureBindings;
    try {
      localStorage.setItem(GESTURE_STORAGE_KEY, JSON.stringify(gestureBindings));
    } catch {
      // ignore storage quota errors
    }
  }, [gestureBindings]);

  useEffect(() => {
    handArRef.current = handArEnabled;
    if (!handArEnabled) {
      engineRef.current?.stopExternalSpray();
    }
  }, [handArEnabled]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const updateSetting = useCallback(<K extends keyof SpraySettings>(key: K, value: SpraySettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'stencil' && value === 'none') {
        next.stencilLocked = false;
      }
      return next;
    });
    if (key === 'stagePreset' || key === 'lightingMood' || key === 'canvasMode') {
      audioRef.current?.playTransition();
    } else if (key === 'stencilLocked' || key === 'exportSeal') {
      audioRef.current?.playConfirm();
    } else if (
      key === 'capType' ||
      key === 'stencil' ||
      key === 'wallPreset' ||
      key === 'symmetry' ||
      key === 'assetId' ||
      key === 'assetFinish'
    ) {
      audioRef.current?.playCapClick();
    }
  }, []);

  const selectPaintableAsset = useCallback(
    (assetId: PaintableAssetId) => {
      setSettings((prev) => ({
        ...prev,
        canvasMode: 'asset3d',
        assetId,
      }));
      const meta = PAINTABLE_ASSET_LIST.find((a) => a.id === assetId);
      audioRef.current?.playCapClick();
      showToast(`PINTANDO OBJETO 3D: ${meta ? meta.label.toUpperCase() : assetId.toUpperCase()}`);
    },
    [showToast]
  );

  const handleCustomModelUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !engineRef.current) return;
      try {
        showToast(`CARGANDO MODELO 3D: ${file.name.toUpperCase()}...`);
        const loadedName = await engineRef.current.loadCustomAssetFile(file);
        setCustomModelName(loadedName);
        setSettings((prev) => ({
          ...prev,
          canvasMode: 'asset3d',
          assetId: 'custom_model',
          assetRotationY: 0,
        }));
        audioRef.current?.playReward();
        showToast(`MODELO 3D LISTO PARA PINTAR: ${loadedName.toUpperCase()}`);
      } catch {
        audioRef.current?.playWarn();
        showToast('ERROR AL CARGAR MODELO 3D (.GLB / .GLTF / .OBJ)');
      }
    },
    [showToast]
  );

  const cycleAssetFinish = useCallback(() => {
    const order: AssetSurfaceFinish[] = ['sgx_metal', 'clay_primer', 'chrome'];
    setSettings((prev) => {
      const idx = order.indexOf(prev.assetFinish);
      const nextFinish = order[(idx + 1) % order.length];
      const label =
        nextFinish === 'sgx_metal'
          ? 'METAL SGX'
          : nextFinish === 'clay_primer'
          ? 'PRIMER MATE'
          : 'CROMO ESPEJO';
      audioRef.current?.playCapClick();
      showToast(`ACABADO 3D: ${label}`);
      return { ...prev, assetFinish: nextFinish };
    });
  }, [showToast]);

  const toggleStencilLock = useCallback(() => {
    setSettings((prev) => {
      if (prev.stencil === 'none') return prev;
      if (!prev.stencilLocked) {
        const uv = engineRef.current?.getCurrentWallUV() ?? { u: 0.5, v: 0.5 };
        audioRef.current?.playConfirm();
        showToast('PLANTILLA FIJADA · PINTA LIBREMENTE ENCIMA');
        return {
          ...prev,
          stencilLocked: true,
          stencilAnchorU: uv.u,
          stencilAnchorV: uv.v,
        };
      } else {
        audioRef.current?.playCapClick();
        showToast('PLANTILLA LIBERADA · MUEVE PARA REUBICAR');
        return {
          ...prev,
          stencilLocked: false,
        };
      }
    });
  }, [showToast]);

  const centerAndLockStencil = useCallback(() => {
    setSettings((prev) => {
      if (prev.stencil === 'none') return prev;
      const uv = engineRef.current?.getDefaultStencilCenterUV() ?? { u: 0.5, v: 0.5 };
      audioRef.current?.playConfirm();
      showToast(
        prev.canvasMode === 'asset3d'
          ? 'PLANTILLA FIJADA AL CENTRO DEL OBJETO 3D'
          : 'PLANTILLA FIJADA AL CENTRO DEL MURO'
      );
      return {
        ...prev,
        stencilLocked: true,
        stencilAnchorU: uv.u,
        stencilAnchorV: uv.v,
      };
    });
  }, [showToast]);

  const handleExportPng = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const dataUrl = engine.exportPng(videoRef.current);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `sgx-rffiti-${Date.now()}.png`;
    a.click();
    audioRef.current?.playReward();
    showToast(settingsRef.current.exportSeal ? 'OBRA EXPORTADA EN PNG CON ICONO SGX' : 'OBRA EXPORTADA EN PNG');
  }, [showToast]);

  const handleClearWall = useCallback(() => {
    if (!clearConfirm) {
      setClearConfirm(true);
      audioRef.current?.playWarn();
      showToast('PULSA DE NUEVO PARA LIMPIAR EL MURO');
      window.clearTimeout(clearConfirmTimerRef.current);
      clearConfirmTimerRef.current = window.setTimeout(() => setClearConfirm(false), 3200);
      return;
    }
    window.clearTimeout(clearConfirmTimerRef.current);
    setClearConfirm(false);
    engineRef.current?.clearAll();
    audioRef.current?.playCapClick();
    showToast('MURO LIMPIADO');
  }, [clearConfirm, showToast]);

  const handleShake = useCallback(() => {
    engineRef.current?.triggerShakeEffect();
    audioRef.current?.playShakeRattle();
    showToast('LATA AGITADA · PRESIÓN AL 100%');
  }, [showToast]);

  const handleToggleReplay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (telemetry.isReplaying) {
      engine.stopReplay();
      showToast('REPLAY DETENIDO');
    } else if (engine.startReplay()) {
      showToast('REPRODUCIENDO TIMELAPSE EN VIVO');
    } else {
      showToast('PINTA O CARGA DEMO SGX PRIMERO');
    }
  }, [showToast, telemetry.isReplaying]);

  const handleLoadDemo = useCallback(() => {
    engineRef.current?.loadDemoMural();
    showToast('PINTANDO MURAL SHOWCASE SGX');
  }, [showToast]);

  const toggleHandAr = useCallback(() => {
    setHandArEnabled((prev) => {
      const next = !prev;
      if (next) {
        setActiveInput('hand_ar');
        setSettings((s) => (s.wallPreset === 'ar_live' ? s : { ...s, wallPreset: 'ar_live' }));
        showToast('MODO AR 2 MANOS ACTIVO · PELLIZCA ÍNDICE PARA PINTAR');
      } else {
        setActiveInput(phoneConnected && phoneRole === 'can_and_palette' ? 'phone_can' : 'mouse');
        setSettings((s) => (s.wallPreset === 'ar_live' ? { ...s, wallPreset: 'concrete' } : s));
      }
      return next;
    });
  }, [phoneConnected, phoneRole, showToast]);

  // Execute customizable AR Finger-to-Thumb gesture actions
  const executeGestureAction = useCallback(
    (action: GestureAction, sourceLabel?: string) => {
      if (action === 'none') return;
      const prefix = sourceLabel ? `${sourceLabel} → ` : '';

      if (action === 'next_color' || action === 'prev_color') {
        const curIdx = ALL_SWATCHES.findIndex(
          (sw) => sw.hex.toLowerCase() === settingsRef.current.color.toLowerCase()
        );
        const dir = action === 'next_color' ? 1 : -1;
        const nextIdx = (curIdx + dir + ALL_SWATCHES.length) % ALL_SWATCHES.length;
        const sw = ALL_SWATCHES[nextIdx];
        updateSetting('color', sw.hex);
        audioRef.current?.playCapClick();
        showToast(`${prefix}COLOR: ${sw.name.toUpperCase()}`);
      } else if (action === 'next_cap') {
        const curIdx = CAP_LIST.findIndex((c) => c.id === settingsRef.current.capType);
        const nextCap = CAP_LIST[(curIdx + 1) % CAP_LIST.length];
        updateSetting('capType', nextCap.id);
        showToast(`${prefix}BOQUILLA: ${nextCap.shortLabel}`);
      } else if (action === 'cycle_size') {
        const steps = [0.55, 1.0, 1.5, 2.0];
        const cur = settingsRef.current.size;
        const nextSize = steps.find((s) => s > cur + 0.1) ?? steps[0];
        updateSetting('size', nextSize);
        audioRef.current?.playCapClick();
        showToast(`${prefix}GROSOR: ${Math.round(nextSize * 100)}%`);
      } else if (action === 'toggle_stencil_lock') {
        if (settingsRef.current.stencil === 'none') {
          updateSetting('stencil', 'sgx_bolt');
          showToast(`${prefix}PLANTILLA RAYO SGX ACTIVADA`);
        } else {
          toggleStencilLock();
        }
      } else if (action === 'cycle_stencil') {
        const curIdx = STENCIL_LIST.findIndex((st) => st.id === settingsRef.current.stencil);
        const nextSt = STENCIL_LIST[(curIdx + 1) % STENCIL_LIST.length];
        updateSetting('stencil', nextSt.id);
        showToast(`${prefix}PLANTILLA: ${nextSt.shortLabel}`);
      } else if (action === 'cycle_symmetry') {
        const curIdx = SYMMETRY_LIST.findIndex((sym) => sym.id === settingsRef.current.symmetry);
        const nextSym = SYMMETRY_LIST[(curIdx + 1) % SYMMETRY_LIST.length];
        updateSetting('symmetry', nextSym.id);
        showToast(`${prefix}SIMETRÍA: ${nextSym.shortLabel}`);
      } else if (action === 'cycle_lighting') {
        const curIdx = LIGHTING_LIST.findIndex((m) => m.id === settingsRef.current.lightingMood);
        const nextMood = LIGHTING_LIST[(curIdx + 1) % LIGHTING_LIST.length];
        updateSetting('lightingMood', nextMood.id);
        showToast(`${prefix}ILUMINACIÓN: ${nextMood.shortLabel}`);
      } else if (action === 'cycle_stage') {
        const curIdx = STAGE_LIST.findIndex((st) => st.id === settingsRef.current.stagePreset);
        const nextStage = STAGE_LIST[(curIdx + 1) % STAGE_LIST.length];
        updateSetting('stagePreset', nextStage.id);
        showToast(`${prefix}ESCENARIO: ${nextStage.shortLabel}`);
      } else if (action === 'shake_can') {
        handleShake();
      } else if (action === 'undo') {
        engineRef.current?.undo();
        audioRef.current?.playCapClick();
        showToast(`${prefix}TRAZO DESHECHO`);
      }
    },
    [handleShake, showToast, toggleStencilLock, updateSetting]
  );

  const handleGestureTrigger = useCallback(
    (slot: FingerGestureSlot, handLabel: 'Left' | 'Right') => {
      const action = gestureBindingsRef.current[slot];
      setLastTriggeredSlot(slot);
      window.clearTimeout(gestureFlashTimerRef.current);
      gestureFlashTimerRef.current = window.setTimeout(() => setLastTriggeredSlot(null), 900);

      const fingerName = slot === 'middle' ? 'MEDIO' : slot === 'ring' ? 'ANULAR' : 'MEÑIQUE';
      const handEs = handLabel === 'Right' ? 'DER' : 'IZQ';
      executeGestureAction(action, `PULGAR+${fingerName} (${handEs})`);
    },
    [executeGestureAction]
  );

  // Mount Three.js Studio Engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new AerosolAudioEngine();
    audioRef.current = audio;

    const engine = new GraffitiSceneEngine(container, settingsRef.current, {
      onTelemetry: (t) => setTelemetry(t),
      onSprayAudio: (active, s, pressureMod) => {
        audio.updateSpray(active, s.capType, s.pressure * pressureMod);
      },
      onReplayComplete: () => {
        audio.playReward();
        showToast('TIMELAPSE COMPLETADO');
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [showToast]);

  useEffect(() => {
    engineRef.current?.setOrbitMode(orbitMode);
  }, [orbitMode]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  // Real-Time Two-Hand Webcam AR Tracker
  const handleHandsFrame = useCallback((hands: TrackedHandFrame[]) => {
    if (!handArRef.current) return;
    if (hands.length > 0) {
      engineRef.current?.updateFromHands(hands);
    } else {
      engineRef.current?.stopExternalSpray();
    }
  }, []);

  const { status: handStatus, errorMsg: handError, handsDetectedCount } = useHandTracker({
    enabled: handArEnabled,
    videoRef,
    overlayCanvasRef: handOverlayRef,
    onHandsFrame: handleHandsFrame,
    onGestureTrigger: handleGestureTrigger,
  });

  // PeerJS WebRTC Host for Phone-as-Can & Phone-as-AR-Selector
  useEffect(() => {
    const peer = new Peer();
    peer.on('open', (id) => setPeerId(id));
    peer.on('connection', (conn) => {
      connRef.current = conn;
      setPhoneConnected(true);
      setQrOpen(false);
      showToast('TELÉFONO CONECTADO POR P2P');

      conn.on('open', () => {
        conn.send({
          type: 'host_sync',
          state: settingsRef.current,
          activeInput: handArRef.current ? 'hand_ar' : 'phone_can',
          strokeCount: 0,
          canPressure: 1.0,
        } satisfies PeerMessage);
      });

      conn.on('data', (raw) => {
        const msg = raw as PeerMessage;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'role') {
          setPhoneRole(msg.role);
          if (msg.role === 'palette_only') {
            engineRef.current?.stopExternalSpray();
            setActiveInput(handArRef.current ? 'hand_ar' : 'mouse');
            showToast('TELÉFONO EN MODO SELECTOR AR');
          } else {
            setActiveInput('phone_can');
            showToast('TELÉFONO EN MODO LATA 3D IMU');
          }
        } else if (msg.type === 'state') {
          setSettings((prev) => ({ ...prev, ...msg.state }));
          if (msg.state.capType || msg.state.stencil || msg.state.lightingMood || msg.state.stagePreset) {
            audioRef.current?.playCapClick();
          }
        } else if (msg.type === 'calibrate') {
          engineRef.current?.calibrateImu(msg.alpha, msg.beta, msg.gamma);
          showToast('CENTRO DE LATA CALIBRADO');
        } else if (msg.type === 'imu') {
          if (!handArRef.current) {
            setActiveInput('phone_can');
            engineRef.current?.updateFromPhoneImu(
              msg.alpha,
              msg.beta,
              msg.gamma,
              msg.isSpraying,
              msg.pressureMod ?? 1.0
            );
          }
        } else if (msg.type === 'action') {
          if (msg.action === 'undo') engineRef.current?.undo();
          if (msg.action === 'redo') engineRef.current?.redo();
          if (msg.action === 'clear') {
            engineRef.current?.clearAll();
            showToast('MURO LIMPIADO');
          }
          if (msg.action === 'shake') handleShake();
          if (msg.action === 'export') handleExportPng();
          if (msg.action === 'toggle_ar') toggleHandAr();
          if (msg.action === 'replay') handleToggleReplay();
          if (msg.action === 'load_demo') handleLoadDemo();
          if (msg.action === 'toggle_stencil_lock') toggleStencilLock();
        }
      });

      conn.on('close', () => {
        connRef.current = null;
        setPhoneConnected(false);
        engineRef.current?.stopExternalSpray();
        setActiveInput(handArRef.current ? 'hand_ar' : 'mouse');
        showToast('TELÉFONO DESCONECTADO');
      });
    });

    return () => {
      peer.destroy();
    };
  }, [handleExportPng, handleLoadDemo, handleShake, handleToggleReplay, showToast, toggleHandAr, toggleStencilLock]);

  // Keyboard shortcuts (Esc = Close modal/drawer + restore focus, H = Zen, O = Orbit, R = Reset Cam, L = Lock Stencil, [ / ] = Rotate Stencil, Ctrl+Z = Undo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (qrOpen) {
          e.preventDefault();
          setQrOpen(false);
          window.requestAnimationFrame(() => qrBtnRef.current?.focus());
          return;
        }
        if (tunerOpen) {
          e.preventDefault();
          setTunerOpen(false);
          window.requestAnimationFrame(() => estudioBtnRef.current?.focus());
          return;
        }
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'h') setHudOpen((v) => !v);
      else if ((e.metaKey || e.ctrlKey) && key === 'z' && e.shiftKey) {
        e.preventDefault();
        engineRef.current?.redo();
      } else if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault();
        engineRef.current?.undo();
      } else if (key === 'o') setOrbitMode((v) => !v);
      else if (key === 'r') engineRef.current?.resetCamera();
      else if (key === 'l') toggleStencilLock();
      else if (key === '[') {
        setSettings((s) => ({ ...s, stencilAngle: Math.max(-180, s.stencilAngle - 10) }));
      } else if (key === ']') {
        setSettings((s) => ({ ...s, stencilAngle: Math.min(180, s.stencilAngle + 10) }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrOpen, toggleStencilLock, tunerOpen]);

  const joinUrl = peerId
    ? `${window.location.origin}${window.location.pathname}?host=${peerId}`
    : `${window.location.origin}${window.location.pathname}?host=demo`;

  const copyJoinUrl = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).then(() => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    });
  };

  const modeLabel =
    telemetry.isReplaying
      ? 'TIMELAPSE'
      : handArEnabled
      ? `AR ${handsDetectedCount}/2 MANOS`
      : phoneConnected && phoneRole === 'can_and_palette'
      ? 'LATA P2P'
      : orbitMode
      ? 'ÓRBITA 3D'
      : settings.canvasMode === 'asset3d'
      ? 'OBJETO 3D'
      : 'ESTUDIO';

  const pressurePct = Math.round(telemetry.canPressure * 100);
  const activePillar = getPillarByHex(settings.color);
  const normalizedAssetAngle = ((Math.round(settings.assetRotationY) % 360) + 360) % 360;
  const finishShortLabel =
    settings.assetFinish === 'sgx_metal'
      ? 'METAL SGX'
      : settings.assetFinish === 'clay_primer'
      ? 'PRIMER'
      : 'CROMO';

  return (
    <main
      data-testid="sgx-studio"
      data-strokes={telemetry.strokeCount}
      data-pressure={pressurePct}
      data-lighting={settings.lightingMood}
      data-stage={settings.stagePreset}
      data-wall={settings.wallPreset}
      data-cap={settings.capType}
      data-symmetry={settings.symmetry}
      data-canvas-mode={settings.canvasMode}
      data-asset={settings.assetId}
      data-stencil-locked={settings.stencilLocked ? 'true' : 'false'}
      data-replaying={telemetry.isReplaying ? 'true' : 'false'}
      className="relative w-full h-[100dvh] overflow-hidden bg-[#050505] text-white select-none"
    >
      {/* Hidden Custom 3D Model File Input (.glb, .gltf, .obj) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,.obj"
        onChange={handleCustomModelUpload}
        className="hidden"
      />

      {/* Live AR Webcam Passthrough Layer */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`fixed inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none transition-opacity duration-300 ${
          handArEnabled && settings.wallPreset === 'ar_live' ? 'opacity-100 z-0' : 'opacity-0 -z-10'
        }`}
      />

      {/* Isolated WebGL2 Three.js Mount Container (100% Unobstructed Viewport) */}
      <div
        ref={mountRef}
        data-testid="graffiti-canvas-mount"
        className={`fixed inset-0 z-[1] ${orbitMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
      />

      {/* Official SGX Yellow 18px Viewfinder L-Corners */}
      <SgxViewfinderCorners />

      {/* =================================================== */}
      {/* TOP BAR (Adaptive Responsive SGX 3-Zone HUD)        */}
      {/* =================================================== */}
      <header className="fixed top-2.5 left-2.5 right-2.5 sm:top-4 sm:left-5 sm:right-5 z-20 flex items-center justify-between gap-2 sm:gap-3 pointer-events-none">
        {/* Brand Wordmark + Unboxed Cyan Telemetry (leaves center window clear for overhead 3D SGX Logo) */}
        <div className="pointer-events-auto min-w-0 max-w-[calc(100%-172px)] sm:max-w-[calc(50%-60px)] flex items-center gap-3 bg-[#0d0e12]/92 border border-[#32527B]/65 px-2.5 sm:px-3.5 py-2">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <SgxIconMark className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            <span className="sgx-display text-xs sm:text-sm font-bold tracking-wider text-white">
              <span className="text-[#FDCC0D]">SGX</span>
              <span className="text-[#00DDFF]">-</span>
              <span>Rffiti</span>
            </span>
          </div>

          <span className="h-4 w-px bg-[#32527B]/60 hidden xl:block shrink-0" aria-hidden="true" />

          <div className="hidden xl:flex items-center gap-2.5 sgx-mono text-[11px] text-[#9a9aa4] whitespace-nowrap truncate">
            <span className="text-[#00DDFF]">{modeLabel}</span>
            <span className="hidden 2xl:inline" aria-hidden="true">/</span>
            <span className="hidden 2xl:inline">
              X {telemetry.x.toFixed(1)} Y {telemetry.y.toFixed(1)}
            </span>
            <span aria-hidden="true">/</span>
            <span>TRAZOS {telemetry.strokeCount}</span>
            <span aria-hidden="true">/</span>
            <span className={pressurePct < 55 ? 'text-[#FFBB00]' : 'text-[#00DDFF]'}>
              BAR {pressurePct}%
            </span>
            {phoneConnected && (
              <>
                <span aria-hidden="true">/</span>
                <span className="inline-flex items-center gap-1.5 text-[#FDCC0D]">
                  <span className="w-2 h-2 rounded-full bg-[#00DDFF]" />
                  {phoneRole === 'palette_only' ? 'PALETA P2P' : 'LATA P2P'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right Primary Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={toggleHandAr}
            aria-label={handArEnabled ? `AR ${handsDetectedCount}/2 manos` : 'Activar Mano / AR'}
            className={`sgx-btn h-[36px] sm:h-[40px] px-2.5 sm:px-3 text-[11px] sm:text-xs ${
              handArEnabled ? 'sgx-btn--active' : 'sgx-btn--ground'
            }`}
          >
            <Hand className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden">{handArEnabled ? `${handsDetectedCount}/2` : 'AR'}</span>
            <span className="hidden sm:inline">{handArEnabled ? `AR ${handsDetectedCount}/2` : 'MANO / AR'}</span>
          </button>

          <span className={phoneConnected ? '' : 'sgx-glow'}>
            <button
              ref={qrBtnRef}
              onClick={() => setQrOpen((v) => !v)}
              aria-label={phoneConnected ? 'Teléfono P2P conectado' : 'Conectar teléfono'}
              className={`sgx-btn h-[36px] sm:h-[40px] px-2.5 sm:px-3 text-[11px] sm:text-xs ${
                phoneConnected ? 'sgx-btn--ground' : ''
              }`}
            >
              <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">{phoneConnected ? 'P2P' : 'MÓVIL'}</span>
              <span className="hidden sm:inline xl:hidden">{phoneConnected ? 'P2P' : 'CONECTAR'}</span>
              <span className="hidden xl:inline">{phoneConnected ? 'TELÉFONO P2P' : 'CONECTAR TELÉFONO'}</span>
            </button>
          </span>

          <button
            onClick={handleExportPng}
            aria-label="Exportar obra en PNG"
            className="sgx-btn sgx-btn--ground h-[36px] sm:h-[40px] px-2.5 sm:px-3 text-[11px] sm:text-xs"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden md:inline">PNG</span>
          </button>
        </div>
      </header>

      {/* Compact Tactical 2-Hand AR PiP + Live Gesture Legend (only when Hand AR is active) */}
      {handArEnabled && (
        <div className="fixed top-14 sm:top-16 right-2.5 sm:right-5 z-20 sgx-panel sgx-panel--solid w-52 sm:w-64 p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="sgx-hud font-bold text-[#00DDFF] flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" />
              AR 2 MANOS ({handsDetectedCount}/2)
            </span>
            <span className="sgx-mono text-[10px] text-[#FDCC0D]">
              {handStatus === 'loading'
                ? 'CARGANDO'
                : handStatus === 'error'
                ? 'SIN CÁMARA'
                : handsDetectedCount > 0
                ? telemetry.isSpraying
                  ? 'PINTANDO'
                  : 'LISTO'
                : 'MUESTRA MANOS'}
            </span>
          </div>

          <div className="relative w-full h-32 bg-[#050505] border border-[#32527B]/60 overflow-hidden">
            <canvas
              ref={handOverlayRef}
              width={240}
              height={130}
              className="w-full h-full block"
            />
            {handStatus === 'error' && (
              <div className="absolute inset-0 p-2 flex items-center justify-center text-center text-[11px] text-[#FFBB00]">
                {handError || 'Permiso de cámara requerido'}
              </div>
            )}
          </div>

          {/* Live Finger-to-Thumb Gesture Cheat Sheet */}
          <div className="border-t border-[#32527B]/50 pt-1.5 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="sgx-hud text-[10px] text-[#9a9aa4]">GESTOS PULGAR + DEDO</span>
              <button
                onClick={() => {
                  setHudOpen(true);
                  setTunerOpen(true);
                  setStudioTab('gestures');
                }}
                className="sgx-hud text-[10px] text-[#FDCC0D] underline underline-offset-2 hover:text-white"
              >
                EDITAR
              </button>
            </div>
            <div className="grid grid-cols-1 gap-0.5 sgx-mono text-[10px]">
              <div className="flex justify-between text-[#c4c4ce]">
                <span>ÍNDICE</span>
                <span className="text-[#00DDFF]">PINTAR (M1/M2)</span>
              </div>
              {(['middle', 'ring', 'pinky'] as FingerGestureSlot[]).map((slot) => {
                const isFlashing = lastTriggeredSlot === slot;
                const label = slot === 'middle' ? 'MEDIO' : slot === 'ring' ? 'ANULAR' : 'MEÑIQUE';
                return (
                  <div
                    key={slot}
                    className={`flex justify-between px-1 ${
                      isFlashing ? 'bg-[#FDCC0D] text-[#050505] font-bold' : 'text-[#9a9aa4]'
                    }`}
                  >
                    <span>{label}</span>
                    <span className={isFlashing ? 'text-[#050505]' : 'text-[#FDCC0D]'}>
                      {getActionShortLabel(gestureBindings[slot])}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Transient Status Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1.5rem)] truncate bg-[#121318] border border-[#FDCC0D] px-3 sm:px-4 py-1.5 sm:py-2 sgx-hud text-[11px] sm:text-xs text-[#FDCC0D] pointer-events-none"
        >
          {toast}
        </div>
      )}

      {/* =================================================== */}
      {/* ON-DEMAND PHONE PAIRING DRAWER                      */}
      {/* =================================================== */}
      {qrOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conectar Teléfono a SGX-Rffiti"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="sgx-panel sgx-panel--solid sgx-panel--yellow sgx-drawer-enter w-full max-w-md p-6 flex flex-col gap-5 relative">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="sgx-hud text-xs text-[#00DDFF]">EMPAREJAMIENTO P2P SIN INSTALACIÓN</div>
                <h2 className="sgx-display text-lg font-bold text-white mt-1">
                  CONECTAR TELÉFONO · SGX-Rffiti
                </h2>
              </div>
              <button
                data-close-modal
                onClick={() => setQrOpen(false)}
                aria-label="Cerrar panel de conexión"
                className="w-9 h-9 flex items-center justify-center border border-[#32527B]/60 text-[#a1a1aa] hover:text-white hover:border-[#FDCC0D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[176px_1fr] gap-4 items-center">
              <div className="bg-white p-3 mx-auto border-2 border-[#FDCC0D]">
                <QRCodeSVG value={joinUrl} size={148} level="M" />
              </div>

              <div className="flex flex-col gap-3 text-xs text-[#c4c4ce]">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#FDCC0D] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white sgx-hud block">MODO 1 · LATA 3D IMU</strong>
                    Apunta con tu teléfono como aerosol real, agita para recargar presión y pulsa el gatillo.
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Hand className="w-4 h-4 text-[#00DDFF] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white sgx-hud block">MODO 2 · SELECTOR AR</strong>
                    Sostén el teléfono como paleta de colores, neón, simetría, muros y plantillas mientras pintas con 1 o 2 manos.
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#32527B]/40">
              <button
                onClick={copyJoinUrl}
                className="sgx-btn sgx-btn--ground h-[42px] px-3.5 text-xs flex-1"
              >
                {copiedUrl ? <Check className="w-4 h-4 text-[#00DDFF]" /> : <Copy className="w-4 h-4" />}
                {copiedUrl ? 'ENLACE COPIADO' : 'COPIAR ENLACE'}
              </button>

              <a
                href={joinUrl}
                target="_blank"
                rel="noreferrer"
                className="sgx-btn h-[42px] px-3.5 text-xs flex-1"
              >
                <ExternalLink className="w-4 h-4" />
                ABRIR CONTROL MÓVIL
              </a>
            </div>
          </div>
        </div>
      )}

      {/* =================================================== */}
      {/* UNIFIED ADAPTIVE BOTTOM CONTROL DOCK                */}
      {/* =================================================== */}
      <div className="fixed bottom-2 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-20 w-[calc(100vw-1rem)] sm:w-[min(1340px,calc(100vw-2rem))] max-h-[calc(100dvh-4.25rem)] flex flex-col items-center pointer-events-none">
        {/* Touch-Friendly Floating Stencil Pin Bar whenever any Stencil is active! */}
        {settings.stencil !== 'none' && hudOpen && (
          <div
            data-testid="stencil-pin-bar"
            className="mb-1.5 pointer-events-auto max-w-full overflow-x-auto no-scrollbar flex items-center gap-1.5 sm:gap-2 bg-[#0d0e12]/95 border border-[#FDCC0D]/80 px-2.5 py-1.5"
          >
            <button
              data-testid="toggle-stencil-lock-btn"
              onClick={toggleStencilLock}
              className={`sgx-btn h-[32px] px-2.5 text-[10px] sm:text-[11px] shrink-0 whitespace-nowrap ${
                settings.stencilLocked ? 'sgx-btn--active' : 'sgx-btn--ground'
              }`}
            >
              {settings.stencilLocked ? <PinOff className="w-3.5 h-3.5 shrink-0" /> : <Pin className="w-3.5 h-3.5 shrink-0" />}
              <span>{settings.stencilLocked ? 'FIJADA (SOLTAR)' : 'FIJAR PLANTILLA'}</span>
            </button>

            <button
              onClick={centerAndLockStencil}
              title="Fijar al centro del muro o activo 3D"
              className="h-[32px] px-2.5 bg-[#14151a] border border-[#32527B]/65 text-[#00DDFF] hover:border-[#FDCC0D] sgx-hud text-[10px] font-semibold shrink-0 whitespace-nowrap"
            >
              CENTRAR Y FIJAR
            </button>

            <div className="flex items-center gap-1 border border-[#32527B]/60 bg-[#14151a] px-1 shrink-0">
              <button
                onClick={() => updateSetting('stencilAngle', Math.max(-180, settings.stencilAngle - 15))}
                aria-label="Rotar plantilla -15 grados"
                className="w-7 h-7 flex items-center justify-center text-[#c4c4ce] hover:text-[#FDCC0D]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <span className="sgx-mono text-[10px] text-[#00DDFF] w-9 text-center">
                {settings.stencilAngle}°
              </span>
              <button
                onClick={() => updateSetting('stencilAngle', Math.min(180, settings.stencilAngle + 15))}
                aria-label="Rotar plantilla +15 grados"
                className="w-7 h-7 flex items-center justify-center text-[#c4c4ce] hover:text-[#FDCC0D]"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="flex items-center gap-2 bg-[#14151a] border border-[#32527B]/60 px-2 h-[32px] shrink-0">
              <span className="sgx-hud text-[10px] text-[#9a9aa4] whitespace-nowrap">ESCALA</span>
              <input
                type="range"
                min={0.45}
                max={2.2}
                step={0.05}
                value={settings.stencilScale}
                onChange={(e) => updateSetting('stencilScale', parseFloat(e.target.value))}
                className="sgx-range w-16 sm:w-20"
              />
              <span className="sgx-mono text-[10px] text-[#00DDFF] w-7">
                {settings.stencilScale.toFixed(1)}x
              </span>
            </label>

            <button
              onClick={() => updateSetting('stencil', 'none')}
              aria-label="Quitar plantilla"
              className="w-8 h-[32px] shrink-0 flex items-center justify-center border border-[#32527B]/60 text-[#9a9aa4] hover:text-[#FF3B5C] hover:border-[#FF3B5C]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Slim Adaptive Floating 3D Asset & Turntable Bar (hides cleanly when ESTUDIO drawer is open to preserve viewport space) */}
        {settings.canvasMode === 'asset3d' && hudOpen && !tunerOpen && (
          <div
            data-testid="asset3d-turntable-bar"
            className="mb-1.5 pointer-events-auto w-full flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 bg-[#0d0e12]/95 border border-[#00DDFF]/75 px-2.5 py-1.5"
          >
            {/* 6 Official SGX 3D Pillars + 3 SGX Brand Models + Custom .GLB/.OBJ */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 w-full lg:w-auto lg:flex-1">
              <span className="sgx-hud text-[10px] font-bold text-[#00DDFF] mr-0.5 flex items-center gap-1 shrink-0 whitespace-nowrap">
                <Box className="w-3.5 h-3.5" />
                3D:
              </span>
              {PAINTABLE_ASSET_LIST.map((asset) => {
                const active = settings.assetId === asset.id;
                return (
                  <button
                    key={asset.id}
                    title={asset.subtitle}
                    onClick={() => selectPaintableAsset(asset.id)}
                    className={`h-[28px] px-2 sgx-hud text-[10px] font-bold border transition-colors flex items-center gap-1 shrink-0 whitespace-nowrap ${
                      active
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : 'bg-[#14151a] text-[#d4d4dc] border-[#32527B]/60 hover:border-[#00DDFF]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 shrink-0 border border-black/40"
                      style={{ backgroundColor: asset.accentHex }}
                    />
                    <span>{asset.shortLabel}</span>
                  </button>
                );
              })}

              {customModelName && (
                <button
                  onClick={() => selectPaintableAsset('custom_model')}
                  className={`h-[28px] px-2 sgx-hud text-[10px] font-bold border transition-colors shrink-0 whitespace-nowrap ${
                    settings.assetId === 'custom_model'
                      ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                      : 'bg-[#14151a] text-[#00DDFF] border-[#00DDFF]/65'
                  }`}
                >
                  {customModelName.slice(0, 12).toUpperCase()}
                </button>
              )}

              <button
                data-testid="upload-3d-asset-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Cargar cualquier modelo 3D (.glb, .gltf, .obj) para pintarlo"
                className="h-[28px] px-2 bg-[#121620] border border-[#FDCC0D] text-[#FDCC0D] hover:bg-[#FDCC0D] hover:text-[#050505] sgx-hud text-[10px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
              >
                <Upload className="w-3 h-3 shrink-0" />
                <span>+ .GLB / .OBJ</span>
              </button>
            </div>

            {/* 360° Turntable Rotation + Finish + Wireframe Controls */}
            <div className="flex items-center justify-between lg:justify-end gap-1 overflow-x-auto no-scrollbar w-full lg:w-auto shrink-0">
              <div className="flex items-center border border-[#32527B]/65 bg-[#14151a] h-[28px] px-0.5 shrink-0">
                <button
                  data-testid="rotate-asset-left-btn"
                  onClick={() =>
                    updateSetting('assetRotationY', Math.round(settings.assetRotationY - 30))
                  }
                  title="Girar pedestal -30°"
                  aria-label="Girar objeto 3D -30 grados"
                  className="w-6 h-6 flex items-center justify-center text-[#c4c4ce] hover:text-[#FDCC0D]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="sgx-mono text-[10px] text-[#00DDFF] w-9 text-center">
                  {normalizedAssetAngle}°
                </span>
                <button
                  data-testid="rotate-asset-right-btn"
                  onClick={() =>
                    updateSetting('assetRotationY', Math.round(settings.assetRotationY + 30))
                  }
                  title="Girar pedestal +30°"
                  aria-label="Girar objeto 3D +30 grados"
                  className="w-6 h-6 flex items-center justify-center text-[#c4c4ce] hover:text-[#FDCC0D]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => updateSetting('assetAutoRotate', !settings.assetAutoRotate)}
                className={`h-[28px] px-2 sgx-hud text-[10px] font-bold border shrink-0 whitespace-nowrap ${
                  settings.assetAutoRotate
                    ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                    : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/60 hover:border-[#00DDFF]'
                }`}
              >
                GIRO AUTO
              </button>

              <button
                onClick={cycleAssetFinish}
                title="Cambiar material base del objeto 3D (Metal SGX / Primer Mate / Cromo)"
                className="h-[28px] px-2 bg-[#14151a] border border-[#32527B]/60 hover:border-[#FDCC0D] sgx-hud text-[10px] font-bold text-[#FDCC0D] shrink-0 whitespace-nowrap"
              >
                {finishShortLabel}
              </button>

              <button
                onClick={() => updateSetting('assetWireframe', !settings.assetWireframe)}
                title="Mostrar u ocultar bordes técnicos 3D"
                className={`h-[28px] px-2 sgx-hud text-[10px] font-bold border shrink-0 whitespace-nowrap ${
                  settings.assetWireframe
                    ? 'bg-[#14151a] text-[#00DDFF] border-[#00DDFF]/70'
                    : 'bg-[#14151a] text-[#7c7c88] border-[#32527B]/50'
                }`}
              >
                BORDES 3D
              </button>
            </div>
          </div>
        )}

        {telemetry.strokeCount === 0 &&
          settings.stencil === 'none' &&
          !orbitMode &&
          !handArEnabled &&
          hudOpen &&
          !tunerOpen && (
            <div className="mb-1.5 max-w-full px-3 py-1 bg-[#0b0c10]/88 border border-[#32527B]/55 text-[11px] sm:text-xs text-[#b4b4be] tracking-wide pointer-events-auto flex items-center justify-between sm:justify-center gap-2.5">
              <span className="truncate">
                {settings.canvasMode === 'asset3d' ? (
                  <>
                    Pinta directo sobre el <span className="text-[#00DDFF]">Objeto 3D</span> o sube tu <span className="text-[#FDCC0D]">.GLB / .OBJ</span>
                  </>
                ) : (
                  <>
                    Arrastra para pintar · Prueba <span className="text-[#00DDFF]">OBJETO 3D</span> o <span className="text-[#FDCC0D]">AR</span>
                  </>
                )}
              </span>
              <button
                onClick={handleLoadDemo}
                className="sgx-hud text-[10px] sm:text-[11px] font-bold text-[#FDCC0D] underline underline-offset-4 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                DEMO SGX
              </button>
            </div>
          )}

        {/* Collapse / Expand Zenith Handle */}
        <button
          onClick={() => setHudOpen((v) => !v)}
          aria-expanded={hudOpen}
          className="pointer-events-auto px-3.5 py-1 bg-[#121318] border border-b-0 border-[#32527B]/70 sgx-hud text-[10px] sm:text-[11px] text-[#00DDFF] hover:text-[#FDCC0D] flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {hudOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{hudOpen ? 'OCULTAR CONTROLES (H)' : 'MOSTRAR CONTROLES (H)'}</span>
        </button>

        {hudOpen && (
          <div data-bottom-dock className="pointer-events-auto w-full sgx-panel sgx-panel--solid flex flex-col min-w-0">
            {/* Expandable 3-Tab Studio Drawer inside the Dock (viewport-height bounded & scrollable) */}
            {tunerOpen && (
              <div
                data-studio-drawer
                className="sgx-drawer-enter border-b border-[#32527B]/50 flex flex-col max-h-[min(46dvh,380px)] overflow-hidden"
              >
                {/* Drawer Tab Navigation */}
                <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[#32527B]/40 bg-[#0b0c10] shrink-0">
                  <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar min-w-0 w-full md:w-auto">
                    <button
                      onClick={() => setStudioTab('scene')}
                      className={`h-[30px] px-2 sm:px-3 sgx-hud text-[10px] sm:text-[11px] font-bold border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap flex-1 sm:flex-none shrink-0 ${
                        studioTab === 'scene'
                          ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                          : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">MUROS</span>
                      <span className="hidden sm:inline">MUROS &amp; ESCENARIOS</span>
                    </button>
                    <button
                      onClick={() => setStudioTab('stencil')}
                      className={`h-[30px] px-2 sm:px-3 sgx-hud text-[10px] sm:text-[11px] font-bold border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap flex-1 sm:flex-none shrink-0 ${
                        studioTab === 'stencil'
                          ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                          : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">PLANTILLA</span>
                      <span className="hidden sm:inline">PLANTILLA &amp; FÍSICA</span>
                    </button>
                    <button
                      onClick={() => setStudioTab('gestures')}
                      className={`h-[30px] px-2 sm:px-3 sgx-hud text-[10px] sm:text-[11px] font-bold border flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap flex-1 sm:flex-none shrink-0 ${
                        studioTab === 'gestures'
                          ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                          : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                      }`}
                    >
                      <Hand className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">AR 2 MANOS</span>
                      <span className="hidden sm:inline">AR 2 MANOS &amp; GESTOS</span>
                    </button>
                  </div>

                  <div className="hidden md:flex items-center gap-2 shrink-0">
                    <button
                      onClick={handleLoadDemo}
                      className="sgx-btn sgx-btn--copper h-[28px] text-[10px] px-2.5"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>DEMO SGX</span>
                    </button>
                    <button
                      onClick={handleToggleReplay}
                      disabled={!telemetry.isReplaying && telemetry.recordedCount === 0}
                      className={`sgx-btn h-[28px] text-[10px] px-2.5 disabled:opacity-35 ${
                        telemetry.isReplaying ? 'sgx-btn--active' : 'sgx-btn--ground'
                      }`}
                    >
                      {telemetry.isReplaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      <span>{telemetry.isReplaying ? 'PARAR' : 'REPLAY'}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-y-auto overscroll-contain flex-1 min-h-0">
                {/* TAB 1: WALLS (POLY HAVEN PBR + SGX MCP) + 3D STAGES + 3D ASSETS + HEX + LIGHTING */}
                {studioTab === 'scene' && (
                  <div className="px-3 sm:px-4 py-3 grid grid-cols-1 md:grid-cols-[185px_1fr_1.45fr] gap-4 items-start">
                    {/* Hex Color Picker + Official SGX Active Pillar Info */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="sgx-hud text-[#9a9aa4]">ESPECTRO HEX</span>
                        <span className="sgx-mono text-[#00DDFF]">{settings.color.toUpperCase()}</span>
                      </div>
                      <div className="sgx-color-picker">
                        <HexColorPicker
                          color={settings.color}
                          onChange={(hex) => updateSetting('color', hex)}
                        />
                      </div>
                      {activePillar && (
                        <div className="border border-[#32527B]/60 bg-[#0b0d12] px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="sgx-hud text-[10px] font-bold leading-tight truncate"
                              style={{ color: activePillar.textColor }}
                            >
                              {activePillar.name} · {activePillar.role}
                            </div>
                            <div className="text-[9px] text-[#9a9aa4] truncate leading-tight mt-0.5">
                              {activePillar.covers}
                            </div>
                          </div>
                          <span
                            className="w-2.5 h-6 shrink-0 border border-white/25"
                            style={{ backgroundColor: activePillar.hex }}
                          />
                        </div>
                      )}
                    </div>

                    {/* 3D Stages (5 — Guild Hall Featured) + Lighting Moods (3) */}
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="sgx-hud text-[11px] text-[#9a9aa4] flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#00DDFF]" />
                          ESCENARIO 3D (5)
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {STAGE_LIST.map((st) => {
                            const isFeatured = st.id === 'guild_hall';
                            const active = settings.stagePreset === st.id;
                            return (
                              <button
                                key={st.id}
                                onClick={() => updateSetting('stagePreset', st.id)}
                                className={`${isFeatured ? 'col-span-2 h-[44px]' : 'h-[40px]'} px-2.5 text-left border transition-colors flex flex-col justify-center ${
                                  active
                                    ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                                    : isFeatured
                                    ? 'bg-[#121620] text-white border-[#FDCC0D]/70 hover:border-[#00DDFF]'
                                    : 'bg-[#14151a] text-white border-[#32527B]/55 hover:border-[#00DDFF]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="sgx-hud text-[10px] font-bold leading-tight">
                                    {st.shortLabel}
                                  </span>
                                  {isFeatured && (
                                    <span
                                      className={`sgx-mono text-[8px] leading-none ${
                                        active ? 'text-[#050505]/80' : 'text-[#FDCC0D]'
                                      }`}
                                    >
                                      LOGO 3D SGX · MCP
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`text-[9px] leading-tight truncate ${
                                    active ? 'text-[#050505]/75' : 'text-[#8e8e98]'
                                  }`}
                                >
                                  {st.subtitle}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="sgx-hud text-[11px] text-[#9a9aa4] flex items-center gap-1.5">
                          <Sun className="w-3.5 h-3.5 text-[#FDCC0D]" />
                          ILUMINACIÓN
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {LIGHTING_LIST.map((m) => (
                            <button
                              key={m.id}
                              onClick={() => updateSetting('lightingMood', m.id)}
                              className={`h-[32px] px-1.5 sgx-hud text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                                settings.lightingMood === m.id
                                  ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                                  : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                              }`}
                            >
                              {m.shortLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 12 Wall Surfaces + Direct 3D Pillar & Custom Asset Selector */}
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="sgx-hud text-[11px] text-[#9a9aa4]">
                            PAREDES Y MATERIALES (5 SGX MCP + 4 POLY HAVEN PBR)
                          </span>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                          {WALL_LIST.map((w) => {
                            const active = settings.canvasMode === 'wall' && settings.wallPreset === w.id;
                            return (
                              <button
                                key={w.id}
                                onClick={() => {
                                  if (w.id === 'ar_live' && !handArEnabled) {
                                    toggleHandAr();
                                  } else {
                                    setSettings((prev) => ({
                                      ...prev,
                                      canvasMode: 'wall',
                                      wallPreset: w.id,
                                    }));
                                    audioRef.current?.playCapClick();
                                  }
                                }}
                                className={`h-[38px] px-1.5 border transition-colors flex flex-col items-center justify-center gap-0.5 ${
                                  active
                                    ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                                    : 'bg-[#14151a] text-[#d4d4dc] border-[#32527B]/55 hover:border-[#FDCC0D]'
                                }`}
                              >
                                <span className="sgx-hud text-[10px] font-bold whitespace-nowrap leading-none">
                                  {w.shortLabel}
                                </span>
                                <span
                                  className={`sgx-mono text-[8px] leading-none ${
                                    active
                                      ? 'text-[#050505]/75'
                                      : w.sourceTag === 'SGX MCP'
                                      ? 'text-[#FDCC0D]'
                                      : w.sourceTag === 'POLY HAVEN'
                                      ? 'text-[#00DDFF]'
                                      : 'text-[#888894]'
                                  }`}
                                >
                                  {w.sourceTag}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Direct 3D Pillar & Custom Asset Selector inside ESTUDIO */}
                      <div className="flex flex-col gap-1.5 pt-1 border-t border-[#32527B]/40">
                        <div className="flex items-center justify-between gap-2">
                          <span className="sgx-hud text-[10px] font-bold text-[#00DDFF] flex items-center gap-1.5">
                            <Box className="w-3.5 h-3.5 text-[#FDCC0D]" />
                            PINTAR PILARES 3D &amp; ASSETS (.GLB / .OBJ)
                          </span>
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2 py-0.5 bg-[#121620] border border-[#FDCC0D] text-[#FDCC0D] hover:bg-[#FDCC0D] hover:text-[#050505] sgx-hud text-[9px] font-bold flex items-center gap-1"
                          >
                            <Upload className="w-3 h-3" />
                            <span>SUBIR .GLB / .OBJ</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                          {PAINTABLE_ASSET_LIST.map((asset) => {
                            const active =
                              settings.canvasMode === 'asset3d' && settings.assetId === asset.id;
                            return (
                              <button
                                key={asset.id}
                                onClick={() => selectPaintableAsset(asset.id)}
                                className={`h-[30px] px-1.5 border sgx-hud text-[9px] font-bold flex items-center justify-center gap-1 transition-colors ${
                                  active
                                    ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                                    : 'bg-[#14151a] text-[#d4d4dc] border-[#32527B]/55 hover:border-[#00DDFF]'
                                }`}
                              >
                                <span
                                  className="w-1.5 h-1.5 shrink-0"
                                  style={{ backgroundColor: asset.accentHex }}
                                />
                                <span className="truncate">{asset.shortLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: STENCILS (WITH PIN LOCK) + SYMMETRY + AEROSOL PHYSICS */}
                {studioTab === 'stencil' && (
                  <div className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-5 items-start">
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="sgx-hud text-[11px] text-[#9a9aa4]">PLANTILLA (STENCIL)</span>
                          {settings.stencil !== 'none' && (
                            <button
                              onClick={toggleStencilLock}
                              className={`px-2.5 py-1 sgx-hud text-[10px] font-bold border flex items-center gap-1.5 ${
                                settings.stencilLocked
                                  ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                                  : 'bg-[#14151a] text-[#00DDFF] border-[#00DDFF]'
                              }`}
                            >
                              {settings.stencilLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                              {settings.stencilLocked ? 'FIJADA EN MURO' : 'FIJAR EN MURO (L)'}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {STENCIL_LIST.map((st) => (
                            <button
                              key={st.id}
                              onClick={() => updateSetting('stencil', st.id)}
                              className={`h-[32px] px-1 sgx-hud text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                                settings.stencil === st.id
                                  ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                                  : st.id === 'sgx_seal'
                                  ? 'bg-[#141820] text-[#00DDFF] border-[#00DDFF]/55 hover:border-[#FDCC0D]'
                                  : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                              }`}
                            >
                              {st.shortLabel}
                            </button>
                          ))}
                        </div>

                        {settings.stencil !== 'none' && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                            {settings.stencil === 'custom_tag' && (
                              <label className="flex items-center gap-2 bg-[#08090c] border border-[#32527B]/70 px-2.5 h-[34px]">
                                <span className="sgx-hud text-[10px] text-[#00DDFF] shrink-0">TAG</span>
                                <input
                                  type="text"
                                  maxLength={10}
                                  value={settings.customTagText}
                                  onChange={(e) => updateSetting('customTagText', e.target.value)}
                                  aria-label="Texto de plantilla personalizada"
                                  placeholder="SGX"
                                  className="w-full bg-transparent text-white sgx-display text-xs uppercase outline-none"
                                />
                              </label>
                            )}
                            <label className="flex flex-col gap-1">
                              <div className="flex justify-between text-[10px]">
                                <span className="sgx-hud text-[#9a9aa4]">ÁNGULO</span>
                                <span className="sgx-mono text-[#00DDFF]">{settings.stencilAngle}°</span>
                              </div>
                              <input
                                type="range"
                                min={-180}
                                max={180}
                                step={5}
                                value={settings.stencilAngle}
                                onChange={(e) => updateSetting('stencilAngle', parseInt(e.target.value, 10))}
                                className="sgx-range"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <div className="flex justify-between text-[10px]">
                                <span className="sgx-hud text-[#9a9aa4]">ESCALA STENCIL</span>
                                <span className="sgx-mono text-[#00DDFF]">{settings.stencilScale.toFixed(1)}x</span>
                              </div>
                              <input
                                type="range"
                                min={0.45}
                                max={2.2}
                                step={0.05}
                                value={settings.stencilScale}
                                onChange={(e) => updateSetting('stencilScale', parseFloat(e.target.value))}
                                className="sgx-range"
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                        <div className="flex flex-col gap-1.5">
                          <span className="sgx-hud text-[11px] text-[#9a9aa4] flex items-center gap-1.5">
                            <FlipHorizontal2 className="w-3.5 h-3.5 text-[#00DDFF]" />
                            SIMETRÍA EN VIVO
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {SYMMETRY_LIST.map((sym) => (
                              <button
                                key={sym.id}
                                onClick={() => updateSetting('symmetry', sym.id)}
                                className={`h-[32px] px-2 sgx-hud text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                                  settings.symmetry === sym.id
                                    ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                                    : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/50 hover:border-[#00DDFF]'
                                }`}
                              >
                                {sym.shortLabel}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <span className="sgx-hud text-[11px] text-[#9a9aa4] flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-[#FDCC0D]" />
                            ICONO SGX EN PNG
                          </span>
                          <button
                            onClick={() => updateSetting('exportSeal', !settings.exportSeal)}
                            className={`h-[32px] px-3 sgx-hud text-[10px] font-bold border transition-colors whitespace-nowrap ${
                              settings.exportSeal
                                ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                                : 'bg-[#14151a] text-[#9a9aa4] border-[#32527B]/50 hover:border-[#00DDFF]'
                            }`}
                          >
                            {settings.exportSeal ? 'ICONO SGX: ON' : 'ICONO SGX: OFF'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Aerosol Physics Sliders */}
                    <div className="flex flex-col gap-2.5">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="sgx-hud text-[#9a9aa4]">GROSOR</span>
                            <span className="sgx-mono text-[#00DDFF]">{Math.round(settings.size * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.25}
                            max={2.2}
                            step={0.05}
                            value={settings.size}
                            onChange={(e) => updateSetting('size', parseFloat(e.target.value))}
                            className="sgx-range"
                          />
                        </label>

                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="sgx-hud text-[#9a9aa4]">PRESIÓN</span>
                            <span className="sgx-mono text-[#00DDFF]">{Math.round(settings.pressure * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0.15}
                            max={1.0}
                            step={0.05}
                            value={settings.pressure}
                            onChange={(e) => updateSetting('pressure', parseFloat(e.target.value))}
                            className="sgx-range"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px]">
                            <span className="sgx-hud text-[#9a9aa4]">GOTEO</span>
                            <span className="sgx-mono text-[#00DDFF]">{Math.round(settings.dripIntensity * 50)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2.0}
                            step={0.1}
                            value={settings.dripIntensity}
                            onChange={(e) => updateSetting('dripIntensity', parseFloat(e.target.value))}
                            className="sgx-range"
                          />
                        </label>

                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px]">
                            <span className="sgx-hud text-[#9a9aa4]">DISPERSIÓN</span>
                            <span className="sgx-mono text-[#00DDFF]">{settings.scatter.toFixed(1)}x</span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={2.5}
                            step={0.1}
                            value={settings.scatter}
                            onChange={(e) => updateSetting('scatter', parseFloat(e.target.value))}
                            className="sgx-range"
                          />
                        </label>

                        <label className="flex flex-col gap-1">
                          <div className="flex justify-between text-[10px]">
                            <span className="sgx-hud text-[#9a9aa4]">DIST Z</span>
                            <span className="sgx-mono text-[#00DDFF]">{settings.wallDistance}m</span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={42}
                            step={1}
                            value={settings.wallDistance}
                            onChange={(e) => updateSetting('wallDistance', parseFloat(e.target.value))}
                            className="sgx-range"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: TWO-HAND AR + CUSTOMIZABLE FINGER-TO-THUMB GESTURE MAPPER */}
                {studioTab === 'gestures' && (
                  <div className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-[1fr_1.45fr] gap-5 items-start">
                    {/* Left: Two-Hand AR Mode + 2nd Hand Independent Color */}
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="sgx-hud text-[11px] text-[#00DDFF]">
                          MODO 2 MANOS EN AR
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={() => updateSetting('twoHandMode', 'dual_spray')}
                            className={`h-[34px] px-2 sgx-hud text-[10px] font-bold border ${
                              settings.twoHandMode === 'dual_spray'
                                ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                                : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/55 hover:border-[#00DDFF]'
                            }`}
                          >
                            2 LATAS SIMULTÁNEAS
                          </button>
                          <button
                            onClick={() => updateSetting('twoHandMode', 'offhand_controls')}
                            className={`h-[34px] px-2 sgx-hud text-[10px] font-bold border ${
                              settings.twoHandMode === 'offhand_controls'
                                ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                                : 'bg-[#14151a] text-[#c4c4ce] border-[#32527B]/55 hover:border-[#00DDFF]'
                            }`}
                          >
                            1 LATA + MANO GESTOS
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="sgx-hud text-[11px] text-[#9a9aa4]">COLOR 2DA MANO (M2)</span>
                          <button
                            onClick={() =>
                              updateSetting('dualHandDifferentColor', !settings.dualHandDifferentColor)
                            }
                            className={`px-2 py-0.5 sgx-mono text-[10px] border ${
                              settings.dualHandDifferentColor
                                ? 'border-[#00DDFF] text-[#00DDFF]'
                                : 'border-[#32527B]/50 text-[#888894]'
                            }`}
                          >
                            {settings.dualHandDifferentColor ? 'INDEPENDIENTE' : 'IGUAL A M1'}
                          </button>
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {ALL_SWATCHES.slice(0, 11).map((sw) => {
                            const active =
                              settings.dualHandDifferentColor &&
                              settings.secondaryColor.toLowerCase() === sw.hex.toLowerCase();
                            return (
                              <button
                                key={sw.id}
                                title={`Mano 2: ${sw.name}`}
                                onClick={() => {
                                  setSettings((prev) => ({
                                    ...prev,
                                    dualHandDifferentColor: true,
                                    secondaryColor: sw.hex,
                                  }));
                                }}
                                className={`w-6 h-7 border transition-transform ${
                                  active
                                    ? 'border-[#00DDFF] scale-110 ring-1 ring-[#00DDFF]'
                                    : 'border-white/20 hover:scale-105'
                                }`}
                                style={{ backgroundColor: sw.hex }}
                              />
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#8e8e98] leading-snug">
                          Pellizca <strong className="text-white">Pulgar + Índice</strong> con ambas manos para pintar en paralelo con dos latas 3D.
                        </p>
                      </div>
                    </div>

                    {/* Right: Customizable Finger-to-Thumb Gesture Bindings */}
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="sgx-hud text-[11px] text-[#FDCC0D]">
                          GESTOS PERSONALIZABLES (PULGAR + DEDO EN FULL AR)
                        </span>
                        <div className="flex items-center gap-1">
                          {GESTURE_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              onClick={() => {
                                setGestureBindings(preset.bindings);
                                showToast(`PERFIL DE GESTOS: ${preset.label}`);
                              }}
                              className="px-2 py-0.5 bg-[#14151a] border border-[#32527B]/60 hover:border-[#FDCC0D] sgx-hud text-[9px] text-[#c4c4ce]"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            { slot: 'middle' as const, title: 'PULGAR + MEDIO', hint: 'Toque rápido' },
                            { slot: 'ring' as const, title: 'PULGAR + ANULAR', hint: 'Toque rápido' },
                            { slot: 'pinky' as const, title: 'PULGAR + MEÑIQUE', hint: 'Toque rápido' },
                          ] as const
                        ).map(({ slot, title, hint }) => {
                          const isFlashing = lastTriggeredSlot === slot;
                          return (
                            <div
                              key={slot}
                              className={`p-2.5 border flex flex-col gap-1.5 transition-colors ${
                                isFlashing
                                  ? 'border-[#FDCC0D] bg-[#FDCC0D]/15'
                                  : 'border-[#32527B]/60 bg-[#121318]'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="sgx-hud text-[10px] font-bold text-[#00DDFF]">
                                  {title}
                                </span>
                                <button
                                  onClick={() => executeGestureAction(gestureBindings[slot], title)}
                                  className="px-1.5 py-0.5 bg-[#1b1e26] border border-[#32527B]/70 hover:border-[#FDCC0D] sgx-mono text-[9px] text-[#FDCC0D]"
                                >
                                  PROBAR
                                </button>
                              </div>
                              <select
                                aria-label={`Acción para ${title}`}
                                value={gestureBindings[slot]}
                                onChange={(e) =>
                                  setGestureBindings((prev) => ({
                                    ...prev,
                                    [slot]: e.target.value as GestureAction,
                                  }))
                                }
                                className="h-[32px] px-2 bg-[#08090c] border border-[#32527B]/70 text-white sgx-hud text-[11px] outline-none focus:border-[#00DDFF]"
                              >
                                {GESTURE_ACTION_LIST.map((act) => (
                                  <option key={act.id} value={act.id} className="bg-[#0b0c10] text-white">
                                    {act.label}
                                  </option>
                                ))}
                              </select>
                              <span className="sgx-mono text-[9px] text-[#7c7c88]">{hint}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
                </div>
              </div>
            )}

            {/* Main Adaptive Engineering Dock (zero wrapping, zero clipping at 360px..2560px) */}
            <div className="px-2 sm:px-3 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-w-0">
              {/* Paint Swatch Rack (6 SGX Pillars + Street Rack — all 13 visible at every width) */}
              <div className="flex items-center gap-[3px] sm:gap-1 w-full sm:w-auto shrink-0">
                {ALL_SWATCHES.map((sw) => {
                  const active = settings.color.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      title={`${sw.name} (${sw.hex})`}
                      aria-label={sw.name}
                      onClick={() => updateSetting('color', sw.hex)}
                      className={`flex-1 sm:flex-none h-7 sm:w-6 sm:h-7 xl:w-[21px] xl:h-7 2xl:w-6 2xl:h-8 border transition-transform ${
                        active
                          ? 'border-[#FDCC0D] scale-110 ring-1 ring-[#FDCC0D] z-10'
                          : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
              </div>

              {/* 6 Nozzle Caps Selector (incl. NEÓN UV) */}
              <div className="flex items-center justify-between sm:justify-start gap-0.5 border border-[#32527B]/55 bg-[#0c0d11] p-0.5 sm:p-1 w-full sm:w-auto shrink-0">
                {CAP_LIST.map((cap) => {
                  const active = settings.capType === cap.id;
                  return (
                    <button
                      key={cap.id}
                      title={cap.description}
                      onClick={() => updateSetting('capType', cap.id)}
                      className={`flex-1 sm:flex-none h-[28px] sm:h-[30px] px-1 sm:px-2 xl:px-1.5 2xl:px-2 sgx-hud text-[9.5px] sm:text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#FDCC0D] text-[#050505]'
                          : cap.id === 'neon_uv'
                          ? 'text-[#00DDFF] hover:text-white hover:bg-white/5'
                          : 'text-[#b4b4be] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {cap.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Mode & Studio Tools (cleanly wraps action buttons on mobile with zero clipping) */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-1 sm:gap-1.5 w-full sm:w-auto shrink-0">
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <div className="flex items-center border border-[#32527B]/55 bg-[#0c0d11] shrink-0">
                    <button
                      onClick={() => updateSetting('canvasMode', 'wall')}
                      className={`h-[30px] sm:h-[32px] px-2 xl:px-1.5 2xl:px-2 sgx-hud text-[10px] font-bold whitespace-nowrap shrink-0 ${
                        settings.canvasMode === 'wall'
                          ? 'bg-[#00DDFF] text-[#050505]'
                          : 'text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      MURO
                    </button>
                    <button
                      data-testid="mode-asset3d-btn"
                      onClick={() => updateSetting('canvasMode', 'asset3d')}
                      title="Pintar directamente sobre cualquiera de los 6 Pilares SGX, SGX Icon, Lata o tu propio archivo .GLB/.OBJ"
                      className={`h-[30px] sm:h-[32px] px-2 xl:px-1.5 2xl:px-2 sgx-hud text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        settings.canvasMode === 'asset3d'
                          ? 'bg-[#FDCC0D] text-[#050505]'
                          : 'text-[#FDCC0D] hover:text-white'
                      }`}
                    >
                      <Box className="w-3 h-3 shrink-0" />
                      <span>OBJETO 3D</span>
                    </button>
                    <button
                      onClick={() => updateSetting('canvasMode', 'spatial3d')}
                      className={`h-[30px] sm:h-[32px] px-2 xl:px-1.5 2xl:px-2 sgx-hud text-[10px] font-bold whitespace-nowrap shrink-0 ${
                        settings.canvasMode === 'spatial3d'
                          ? 'bg-[#00DDFF] text-[#050505]'
                          : 'text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      AIRE 3D
                    </button>
                  </div>

                  <button
                    onClick={() => setOrbitMode((v) => !v)}
                    title="Alternar cámara orbital (O)"
                    className={`h-[30px] sm:h-[32px] px-2 xl:px-1.5 2xl:px-2 border sgx-hud text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      orbitMode
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : 'bg-[#14151a] text-[#d4d4d8] border-[#32527B]/60 hover:border-[#00DDFF]'
                    }`}
                  >
                    {orbitMode ? <Paintbrush className="w-3.5 h-3.5 shrink-0" /> : <Orbit className="w-3.5 h-3.5 shrink-0" />}
                    <span className="hidden sm:inline">{orbitMode ? 'PINTAR' : 'ÓRBITA'}</span>
                  </button>

                  {orbitMode && (
                    <button
                      onClick={() => engineRef.current?.resetCamera()}
                      title="Centrar vista al muro (R)"
                      aria-label="Restablecer cámara"
                      className="h-[30px] sm:h-[32px] w-7 sm:w-8 shrink-0 flex items-center justify-center border border-[#32527B]/60 bg-[#14151a] text-[#00DDFF] hover:border-[#FDCC0D]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    ref={estudioBtnRef}
                    onClick={() => setTunerOpen((v) => !v)}
                    aria-expanded={tunerOpen}
                    className={`h-[30px] sm:h-[32px] px-2 xl:px-1.5 2xl:px-2 border sgx-hud text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      tunerOpen
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : 'bg-[#14151a] text-[#d4d4d8] border-[#32527B]/60 hover:border-[#00DDFF]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>ESTUDIO</span>
                  </button>
                </div>

                {/* Action Icon Cluster (full-width row on mobile, inline on sm+) */}
                <div className="flex items-center justify-between sm:justify-end gap-1 w-full sm:w-auto shrink-0">
                  <button
                    onClick={handleShake}
                    title="Agitar lata para mezclar pigmento y recargar presión"
                    aria-label="Agitar lata"
                    className="h-[30px] sm:h-[32px] flex-1 sm:flex-none sm:w-8 xl:w-7 2xl:w-8 shrink-0 flex items-center justify-center border border-[#B87000]/80 bg-[#14151a] text-[#FDCC0D] hover:bg-[#B87000] hover:text-[#050505]"
                  >
                    <Vibrate className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => engineRef.current?.undo()}
                    disabled={!telemetry.canUndo}
                    title="Deshacer (Ctrl+Z)"
                    aria-label="Deshacer"
                    className="h-[30px] sm:h-[32px] flex-1 sm:flex-none sm:w-8 xl:w-7 2xl:w-8 shrink-0 flex items-center justify-center border border-[#32527B]/60 bg-[#14151a] text-[#d4d4d8] hover:border-[#00DDFF] disabled:opacity-30"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => engineRef.current?.redo()}
                    disabled={!telemetry.canRedo}
                    title="Rehacer (Ctrl+Shift+Z)"
                    aria-label="Rehacer"
                    className="h-[30px] sm:h-[32px] flex-1 sm:flex-none sm:w-8 xl:w-7 2xl:w-8 shrink-0 flex items-center justify-center border border-[#32527B]/60 bg-[#14151a] text-[#d4d4d8] hover:border-[#00DDFF] disabled:opacity-30"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => setMuted((m) => !m)}
                    title={muted ? 'Activar audio aerosol' : 'Silenciar audio'}
                    aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                    className="h-[30px] sm:h-[32px] flex-1 sm:flex-none sm:w-8 xl:w-7 2xl:w-8 shrink-0 flex items-center justify-center border border-[#32527B]/60 bg-[#14151a] text-[#00DDFF] hover:border-[#FDCC0D]"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5 text-[#71717a]" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    onClick={handleClearWall}
                    data-clear-confirm={clearConfirm ? 'true' : 'false'}
                    title={clearConfirm ? 'Confirmar limpiar muro' : 'Limpiar muro (2 toques)'}
                    aria-label={clearConfirm ? 'Confirmar limpiar muro' : 'Limpiar muro'}
                    className={`h-[30px] sm:h-[32px] border shrink-0 flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                      clearConfirm
                        ? 'px-2.5 bg-[#FF3B5C] border-[#FF3B5C] text-[#050505] sgx-hud text-[10px] font-bold'
                        : 'flex-1 sm:flex-none sm:w-8 xl:w-7 2xl:w-8 border-[#FF3B5C]/50 bg-[#14151a] text-[#FF3B5C] hover:bg-[#FF3B5C] hover:text-white'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    {clearConfirm && <span>¿BORRAR?</span>}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
