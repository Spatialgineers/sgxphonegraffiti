import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { HexColorPicker } from 'react-colorful';
import {
  Award,
  Box,
  Building2,
  Camera,
  Crosshair,
  Download,
  FlipHorizontal2,
  Hand,
  Layers,
  Palette,
  Pin,
  PinOff,
  Play,
  Redo2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Vibrate,
  Wind,
} from 'lucide-react';
import {
  ALL_SWATCHES,
  CAP_LIST,
  CAP_SPECS,
  DEFAULT_SPRAY_SETTINGS,
  LIGHTING_LIST,
  PAINTABLE_ASSET_LIST,
  PeerMessage,
  PhoneRole,
  SGX_PALETTE,
  SpraySettings,
  STAGE_LIST,
  STENCIL_LIST,
  STREET_PALETTE,
  SYMMETRY_LIST,
  WALL_LIST,
} from '../types/graffiti';
import { SgxIconMark } from './SgxMark';

interface MobileControllerProps {
  hostId: string;
}

/**
 * SGX Mobile Companion — Dual-Role AR & Device-Assisted Controller (MAX Edition)
 * Role 1 (LATA): Phone acts as a Quaternion-raycasted 3D Spray Can + Shake-to-Mix + Trigger.
 * Role 2 (SELECTOR AR): Phone becomes the artist's handheld Master Paint Palette for Hand/AR Mode
 * with full SGX pillars, Neon UV cap, Symmetry, Night Neon lighting, Custom Tag Stencil & Replay.
 */
export const MobileController: React.FC<MobileControllerProps> = ({ hostId }) => {
  const isDemoPreview = hostId === 'demo';
  const [connected, setConnected] = useState(isDemoPreview);
  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'error'>(
    isDemoPreview ? 'connected' : 'connecting'
  );
  const [role, setRole] = useState<PhoneRole>('can_and_palette');
  const [sensorsEnabled, setSensorsEnabled] = useState(false);
  const [isSpraying, setIsSpraying] = useState(false);
  const [showCanTuner, setShowCanTuner] = useState(false);
  const [showHexPicker, setShowHexPicker] = useState(false);
  const [telemetry, setTelemetry] = useState({ alpha: 0, beta: 0, gamma: 0, strokes: 0, pressure: 100 });
  const [shakeFlash, setShakeFlash] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [settings, setSettings] = useState<SpraySettings>(DEFAULT_SPRAY_SETTINGS);

  const connRef = useRef<DataConnection | null>(null);
  const isSprayingRef = useRef(false);
  const roleRef = useRef<PhoneRole>(role);
  const lastShakeRef = useRef(0);
  const lastImuEmitRef = useRef(0);
  const clearConfirmTimerRef = useRef(0);

  useEffect(() => {
    isSprayingRef.current = isSpraying;
  }, [isSpraying]);

  useEffect(() => {
    roleRef.current = role;
    connRef.current?.send({ type: 'role', role } satisfies PeerMessage);
  }, [role]);

  const sendMsg = useCallback((msg: PeerMessage) => {
    if (connRef.current && connRef.current.open) {
      connRef.current.send(msg);
    }
  }, []);

  const updateSetting = useCallback(
    <K extends keyof SpraySettings>(key: K, value: SpraySettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        sendMsg({ type: 'state', state: { [key]: value } });
        return next;
      });
      if (navigator.vibrate) navigator.vibrate(8);
    },
    [sendMsg]
  );

  // PeerJS WebRTC P2P Connection to Desktop Wall
  useEffect(() => {
    if (isDemoPreview) return;
    const peer = new Peer();
    peer.on('open', () => {
      const conn = peer.connect(hostId, { reliable: true });
      conn.on('open', () => {
        connRef.current = conn;
        setConnected(true);
        setConnStatus('connected');
        conn.send({ type: 'role', role: roleRef.current } satisfies PeerMessage);
        conn.send({ type: 'state', state: settings } satisfies PeerMessage);
      });
      conn.on('data', (raw) => {
        const msg = raw as PeerMessage;
        if (msg?.type === 'host_sync') {
          setSettings(msg.state);
          setTelemetry((t) => ({
            ...t,
            strokes: msg.strokeCount,
            pressure: Math.round((msg.canPressure ?? 1) * 100),
          }));
        }
      });
      conn.on('close', () => {
        setConnected(false);
        setConnStatus('connecting');
      });
      conn.on('error', () => setConnStatus('error'));
    });
    peer.on('error', () => setConnStatus('error'));

    return () => {
      peer.destroy();
    };
  }, [hostId, isDemoPreview]);

  // IMU Orientation + Accelerometer Shake-to-Mix
  useEffect(() => {
    if (!sensorsEnabled) return;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const now = performance.now();
      if (now - lastImuEmitRef.current < 16) return;
      lastImuEmitRef.current = now;

      if (roleRef.current === 'can_and_palette') {
        sendMsg({
          type: 'imu',
          alpha: e.alpha,
          beta: e.beta,
          gamma: e.gamma,
          isSpraying: isSprayingRef.current,
          pressureMod: 1.0,
        });
      }

      if (Math.random() < 0.25) {
        setTelemetry((t) => ({
          ...t,
          alpha: Math.round(e.alpha ?? 0),
          beta: Math.round(e.beta ?? 0),
          gamma: Math.round(e.gamma ?? 0),
        }));
      }
    };

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      const now = performance.now();
      if (mag > 24 && now - lastShakeRef.current > 850) {
        lastShakeRef.current = now;
        setShakeFlash(true);
        window.setTimeout(() => setShakeFlash(false), 450);
        if (navigator.vibrate) navigator.vibrate([25, 45, 25]);
        sendMsg({ type: 'action', action: 'shake' });
      }
    };

    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [sensorsEnabled, sendMsg]);

  const requestMotionSensors = async () => {
    try {
      const orientAny = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof orientAny?.requestPermission === 'function') {
        const perm = await orientAny.requestPermission();
        if (perm !== 'granted') return;
      }
      const motionAny = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof motionAny?.requestPermission === 'function') {
        await motionAny.requestPermission().catch(() => {});
      }
    } catch {
      // Non-iOS proceeds cleanly
    }
    setSensorsEnabled(true);
  };

  const calibrateCenter = () => {
    if (navigator.vibrate) navigator.vibrate(20);
    const handler = (e: DeviceOrientationEvent) => {
      sendMsg({
        type: 'calibrate',
        alpha: e.alpha ?? 0,
        beta: e.beta ?? 0,
        gamma: e.gamma ?? 0,
      });
    };
    window.addEventListener('deviceorientation', handler, { once: true });
    window.setTimeout(() => {
      sendMsg({ type: 'calibrate', alpha: telemetry.alpha, beta: telemetry.beta, gamma: telemetry.gamma });
    }, 60);
  };

  const triggerAction = (
    action:
      | 'undo'
      | 'redo'
      | 'clear'
      | 'shake'
      | 'export'
      | 'toggle_ar'
      | 'replay'
      | 'load_demo'
      | 'toggle_stencil_lock'
  ) => {
    if (navigator.vibrate) navigator.vibrate(14);
    if (action === 'shake') {
      setShakeFlash(true);
      setTelemetry((t) => ({ ...t, pressure: 100 }));
      window.setTimeout(() => setShakeFlash(false), 450);
    }
    if (action === 'clear') {
      if (!clearConfirm) {
        setClearConfirm(true);
        if (navigator.vibrate) navigator.vibrate([18, 30, 18]);
        window.clearTimeout(clearConfirmTimerRef.current);
        clearConfirmTimerRef.current = window.setTimeout(() => setClearConfirm(false), 3200);
        return;
      }
      window.clearTimeout(clearConfirmTimerRef.current);
      setClearConfirm(false);
    }
    sendMsg({ type: 'action', action });
  };

  const activeCap = CAP_SPECS[settings.capType];

  const renderSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    display: string,
    onChange: (v: number) => void
  ) => (
    <label className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="sgx-hud text-[#9a9aa4]">{label}</span>
        <span className="sgx-mono text-[#00DDFF]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="sgx-range"
      />
    </label>
  );

  // Initial Sensor Activation / Mode Selection Gate
  if (!sensorsEnabled && role === 'can_and_palette') {
    return (
      <main className="w-full h-[100dvh] sgx-stage-grid text-white flex flex-col justify-between p-5 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#32527B]/50 pb-3">
          <div className="flex items-center gap-2">
            <SgxIconMark className="w-6 h-6 shrink-0" />
            <span className="sgx-display text-sm font-bold tracking-wider">
              <span className="text-[#FDCC0D]">SGX</span>
              <span className="text-[#00DDFF]">-</span>
              <span>Rffiti</span>
            </span>
          </div>
          <div className="flex items-center gap-2 sgx-mono text-xs">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: connected ? '#00DDFF' : '#FFBB00' }}
            />
            <span className={connected ? 'text-[#00DDFF]' : 'text-[#FFBB00]'}>
              {isDemoPreview ? 'MODO VISTA PREVIA' : connected ? 'P2P CONECTADO' : 'CONECTANDO'}
            </span>
          </div>
        </div>

        <div className="my-auto flex flex-col gap-5 max-w-md mx-auto w-full">
          <div className="sgx-panel sgx-panel--solid p-6 flex flex-col gap-4">
            <p className="sgx-hud text-xs text-[#00DDFF]">ELIGE TU MODO DE CONTROL</p>
            <h1 className="sgx-display text-xl font-bold leading-tight">
              CONVIERTE TU TELÉFONO EN LATA O PALETA AR
            </h1>
            <p className="text-sm text-[#a6a6b0] leading-relaxed">
              Úsalo como aerosol 3D apuntando al muro con giroscopio de cuaterniones, o como selector de pintura, neón UV, simetría y plantillas mientras pintas con tu mano.
            </p>

            <div className="flex flex-col gap-3 pt-2">
              <span className="sgx-glow w-full">
                <button
                  onClick={requestMotionSensors}
                  className="sgx-btn sgx-btn--active w-full min-h-[52px] text-xs px-4"
                >
                  <Smartphone className="w-4 h-4" />
                  USAR COMO LATA 3D (ACTIVAR SENSORES)
                </button>
              </span>

              <button
                onClick={() => {
                  setRole('palette_only');
                  setSensorsEnabled(true);
                }}
                className="sgx-btn sgx-btn--ground w-full min-h-[48px] text-xs px-4"
              >
                <Palette className="w-4 h-4" />
                SOLO SELECTOR DE PINTURA (MODO MANO AR)
              </button>
            </div>
          </div>
        </div>

        <div className="text-center sgx-mono text-[11px] text-[#888888]">
          SGX-Rffiti · XR GRAFFITI + AR PALETTE
        </div>
      </main>
    );
  }

  return (
    <main className="w-full h-[100dvh] bg-[#050505] text-white flex flex-col overflow-hidden select-none touch-none">
      {/* Compact Top App Bar (52px) */}
      <header className="h-[52px] shrink-0 px-3 flex items-center justify-between bg-[#111216] border-b border-[#32527B]/60">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              backgroundColor:
                connStatus === 'connected' ? '#00DDFF' : connStatus === 'error' ? '#FF4757' : '#FFBB00',
            }}
          />
          <span className="sgx-mono text-xs truncate text-[#00DDFF]">
            {isDemoPreview ? 'VISTA MÓVIL' : connected ? 'MURO EN VIVO' : 'BUSCANDO'}
          </span>
        </div>

        {/* Role Switcher */}
        <div className="flex items-center border border-[#32527B]/70 bg-[#050505]">
          <button
            onClick={() => setRole('can_and_palette')}
            className={`px-2.5 h-[36px] sgx-hud text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
              role === 'can_and_palette'
                ? 'bg-[#FDCC0D] text-[#050505]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            LATA
          </button>
          <button
            onClick={() => {
              setIsSpraying(false);
              setRole('palette_only');
            }}
            className={`px-2.5 h-[36px] sgx-hud text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
              role === 'palette_only'
                ? 'bg-[#FDCC0D] text-[#050505]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            SELECTOR AR
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => triggerAction('undo')}
            aria-label="Deshacer"
            className="w-[40px] h-[40px] flex items-center justify-center border border-[#32527B]/60 bg-[#1A1A1A] text-white active:bg-[#FDCC0D] active:text-black"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => triggerAction('clear')}
            aria-label={clearConfirm ? 'Confirmar limpiar muro' : 'Limpiar muro'}
            className={`h-[40px] flex items-center justify-center gap-1 border transition-colors ${
              clearConfirm
                ? 'px-2 bg-[#FF3B5C] border-[#FF3B5C] text-[#050505] sgx-hud text-[10px] font-bold'
                : 'w-[40px] border-red-500/40 bg-red-950/30 text-red-400 active:bg-red-500 active:text-black'
            }`}
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            {clearConfirm && <span>¿OK?</span>}
          </button>
        </div>
      </header>

      {/* =================================================== */}
      {/* ROLE 1: LATA IMU (PHONE AS PHYSICAL SPRAY CAN)      */}
      {/* =================================================== */}
      {role === 'can_and_palette' ? (
        <div className="flex-1 flex flex-col justify-between p-3 gap-2.5 overflow-y-auto">
          <div className="flex flex-col gap-2.5 shrink-0">
            <div className="sgx-panel sgx-panel--solid px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-12 shrink-0 border border-white/25 relative"
                  style={{ backgroundColor: settings.color }}
                >
                  <div className="absolute top-0 inset-x-1 h-2 bg-neutral-300" />
                  <div className="absolute bottom-2 inset-x-0 h-2 bg-[#050505]/80 flex items-center justify-center">
                    <div className="w-full h-[2px] bg-[#FDCC0D]" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="sgx-hud text-xs font-bold text-white truncate">
                    {activeCap.label} · {settings.color.toUpperCase()}
                  </div>
                  <div className="sgx-mono text-[11px] text-[#00DDFF] flex items-center gap-2 mt-0.5">
                    <span>YAW {telemetry.alpha}°</span>
                    <span className="text-[#32527B]">/</span>
                    <span>BAR {telemetry.pressure}%</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowCanTuner((v) => !v)}
                className={`sgx-btn min-h-[40px] px-3 text-xs ${showCanTuner ? 'sgx-btn--active' : 'sgx-btn--ground'}`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                AJUSTES
              </button>
            </div>

            {/* Quick Paint Swatch Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {ALL_SWATCHES.map((sw) => {
                const active = settings.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    onClick={() => updateSetting('color', sw.hex)}
                    aria-label={sw.name}
                    className={`w-10 h-10 shrink-0 border-2 transition-transform ${
                      active ? 'border-[#FDCC0D] scale-105' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>

            {/* 6-Cap Strip */}
            <div className="grid grid-cols-6 gap-1">
              {CAP_LIST.map((cap) => (
                <button
                  key={cap.id}
                  onClick={() => updateSetting('capType', cap.id)}
                  className={`min-h-[40px] sgx-hud text-[10px] font-bold border transition-colors ${
                    settings.capType === cap.id
                      ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                      : cap.id === 'neon_uv'
                      ? 'bg-[#141519] text-[#00DDFF] border-[#00DDFF]/50'
                      : 'bg-[#141519] text-[#b4b4be] border-[#32527B]/50'
                  }`}
                >
                  {cap.shortLabel}
                </button>
              ))}
            </div>

            {/* Expandable Tuner inside Lata Mode */}
            {showCanTuner && (
              <div className="sgx-panel sgx-panel--solid p-3.5 flex flex-col gap-3">
                <div className="sgx-color-picker">
                  <HexColorPicker color={settings.color} onChange={(hex) => updateSetting('color', hex)} />
                </div>

                {/* Symmetry + Lighting */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <span className="sgx-hud text-[10px] text-[#9a9aa4]">SIMETRÍA</span>
                    <div className="grid grid-cols-3 gap-1">
                      {SYMMETRY_LIST.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => updateSetting('symmetry', s.id)}
                          className={`min-h-[34px] sgx-hud text-[9px] font-bold border ${
                            settings.symmetry === s.id
                              ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                              : 'bg-[#111216] text-[#c0c0ca] border-[#32527B]/50'
                          }`}
                        >
                          {s.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="sgx-hud text-[10px] text-[#9a9aa4]">LUZ</span>
                    <div className="grid grid-cols-3 gap-1">
                      {LIGHTING_LIST.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => updateSetting('lightingMood', m.id)}
                          className={`min-h-[34px] sgx-hud text-[9px] font-bold border ${
                            settings.lightingMood === m.id
                              ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                              : 'bg-[#111216] text-[#c0c0ca] border-[#32527B]/50'
                          }`}
                        >
                          {m.shortLabel.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {renderSlider(
                  'DISTANCIA AL MURO (Z)',
                  settings.wallDistance,
                  8,
                  42,
                  1,
                  `${settings.wallDistance}m`,
                  (v) => updateSetting('wallDistance', v)
                )}
                {renderSlider(
                  'GROSOR BOQUILLA',
                  settings.size,
                  0.25,
                  2.2,
                  0.05,
                  `${Math.round(settings.size * 100)}%`,
                  (v) => updateSetting('size', v)
                )}
                {renderSlider(
                  'PRESIÓN AEROSOL',
                  settings.pressure,
                  0.15,
                  1.0,
                  0.05,
                  `${Math.round(settings.pressure * 100)}%`,
                  (v) => updateSetting('pressure', v)
                )}
                {renderSlider(
                  'GOTEO (DRIP)',
                  settings.dripIntensity,
                  0,
                  2.0,
                  0.1,
                  `${Math.round(settings.dripIntensity * 50)}%`,
                  (v) => updateSetting('dripIntensity', v)
                )}
              </div>
            )}
          </div>

          {/* Natural Thumb Zone */}
          <div className="flex flex-col gap-2.5 shrink-0 pb-1">
            <div className="grid grid-cols-2 gap-2">
              <button onClick={calibrateCenter} className="sgx-btn sgx-btn--ground min-h-[48px] text-xs px-3">
                <Crosshair className="w-4 h-4 text-[#FDCC0D]" />
                FIJAR CENTRO
              </button>
              <button
                onClick={() => triggerAction('shake')}
                className={`sgx-btn min-h-[48px] text-xs px-3 ${
                  shakeFlash ? 'sgx-btn--active' : 'sgx-btn--copper'
                }`}
              >
                <Vibrate className="w-4 h-4" />
                {shakeFlash ? 'MEZCLANDO...' : 'AGITAR LATA'}
              </button>
            </div>

            <button
              onPointerDown={(e) => {
                e.preventDefault();
                setIsSpraying(true);
                if (navigator.vibrate) navigator.vibrate(15);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setIsSpraying(false);
              }}
              onPointerLeave={() => setIsSpraying(false)}
              onPointerCancel={() => setIsSpraying(false)}
              className={`w-full h-44 flex flex-col items-center justify-center gap-2 border-2 transition-all active:scale-[0.99] ${
                isSpraying
                  ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                  : 'bg-[#141519] text-white border-[#FDCC0D]/70'
              }`}
              style={{
                boxShadow: isSpraying ? '0 0 36px rgba(253, 204, 13, 0.45)' : 'none',
                clipPath:
                  'polygon(16px 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%, 0 16px)',
              }}
            >
              <Wind className={`w-10 h-10 ${isSpraying ? 'text-[#050505]' : 'text-[#FDCC0D]'}`} />
              <span className="sgx-display text-2xl font-black tracking-wider">
                {isSpraying ? 'PINTANDO' : 'GATILLO'}
              </span>
              <span className={`sgx-mono text-xs ${isSpraying ? 'text-[#050505]/80' : 'text-[#888888]'}`}>
                MANTÉN PULSADO Y APUNTA AL MURO
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* ============================================================= */
        /* ROLE 2: SELECTOR AR (MASTER HANDHELD ARTIST PALETTE)          */
        /* ============================================================= */
        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-4">
          {/* Active Mode Banner */}
          <div className="sgx-panel sgx-panel--cyan px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="sgx-hud text-xs font-bold text-[#00DDFF]">PALETA REMOTA PARA MANO / AR</div>
              <div className="text-xs text-[#a1a1aa] mt-0.5">
                Pellizca índice + pulgar en AR para pintar; cambia todo al vuelo aquí.
              </div>
            </div>
            <button onClick={() => triggerAction('toggle_ar')} className="sgx-btn min-h-[42px] px-3 text-[11px]">
              <Camera className="w-4 h-4" />
              AR
            </button>
          </div>

          {/* 1. SGX 6-Pillar Official Paint Rack */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="sgx-hud text-xs font-bold text-white">PINTURA PILARES SGX</span>
              <span className="sgx-mono text-xs text-[#00DDFF]">{settings.color.toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {SGX_PALETTE.map((sw) => {
                const active = settings.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    onClick={() => updateSetting('color', sw.hex)}
                    className={`min-h-[52px] px-3 py-2 border flex items-center gap-3 text-left transition-colors ${
                      active ? 'border-[#FDCC0D] bg-[#FDCC0D]/15' : 'border-[#32527B]/60 bg-[#141519]'
                    }`}
                  >
                    <span className="w-6 h-8 shrink-0 border border-white/25" style={{ backgroundColor: sw.hex }} />
                    <div className="min-w-0">
                      <div className="sgx-hud text-xs font-bold text-white whitespace-nowrap">{sw.pillar}</div>
                      <div className="sgx-mono text-[10px] text-[#888888]">{sw.hex}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Street Rack + Custom Hex Picker */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="sgx-hud text-xs font-bold text-white">RACK URBANO</span>
              <button
                onClick={() => setShowHexPicker((v) => !v)}
                className="sgx-hud text-[11px] text-[#FDCC0D] underline underline-offset-4 min-h-[34px]"
              >
                {showHexPicker ? 'OCULTAR ESPECTRO' : 'COLOR PERSONALIZADO'}
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {STREET_PALETTE.map((sw) => {
                const active = settings.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.id}
                    onClick={() => updateSetting('color', sw.hex)}
                    aria-label={sw.name}
                    className={`h-11 border-2 ${active ? 'border-[#FDCC0D]' : 'border-white/20'}`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>
            {showHexPicker && (
              <div className="sgx-color-picker pt-1">
                <HexColorPicker color={settings.color} onChange={(hex) => updateSetting('color', hex)} />
              </div>
            )}
          </section>

          {/* 3. 6 Interchangeable Aerosol Caps (incl. NEON UV) */}
          <section className="flex flex-col gap-2">
            <span className="sgx-hud text-xs font-bold text-white">BOQUILLA (CAP)</span>
            <div className="grid grid-cols-3 gap-1.5">
              {CAP_LIST.map((cap) => {
                const active = settings.capType === cap.id;
                return (
                  <button
                    key={cap.id}
                    onClick={() => updateSetting('capType', cap.id)}
                    className={`min-h-[48px] flex items-center justify-center gap-2 border px-2 ${
                      active
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : 'bg-[#141519] text-white border-[#32527B]/60'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border-2 shrink-0"
                      style={{
                        backgroundColor: cap.nozzleColor,
                        borderColor: active ? '#050505' : cap.ringColor,
                      }}
                    />
                    <span className="sgx-hud text-[11px] font-bold">{cap.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Symmetry & Lighting Mood */}
          <section className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="sgx-hud text-xs font-bold text-white flex items-center gap-1.5">
                <FlipHorizontal2 className="w-3.5 h-3.5 text-[#00DDFF]" />
                SIMETRÍA
              </span>
              <div className="grid grid-cols-3 gap-1">
                {SYMMETRY_LIST.map((sym) => (
                  <button
                    key={sym.id}
                    onClick={() => updateSetting('symmetry', sym.id)}
                    className={`min-h-[42px] px-1 sgx-hud text-[10px] font-bold border ${
                      settings.symmetry === sym.id
                        ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                        : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/50'
                    }`}
                  >
                    {sym.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="sgx-hud text-xs font-bold text-white flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-[#FDCC0D]" />
                ILUMINACIÓN
              </span>
              <div className="grid grid-cols-3 gap-1">
                {LIGHTING_LIST.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => updateSetting('lightingMood', m.id)}
                    className={`min-h-[42px] px-1 sgx-hud text-[10px] font-bold border ${
                      settings.lightingMood === m.id
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/50'
                    }`}
                  >
                    {m.shortLabel.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 5. Stencils + Pin Lock + Custom Tag Text */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="sgx-hud text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#FDCC0D]" />
                PLANTILLAS Y TAG
              </span>
              {settings.stencil !== 'none' && (
                <button
                  onClick={() => {
                    updateSetting('stencilLocked', !settings.stencilLocked);
                    triggerAction('toggle_stencil_lock');
                  }}
                  className={`min-h-[34px] px-2.5 sgx-hud text-[10px] font-bold border flex items-center gap-1.5 ${
                    settings.stencilLocked
                      ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                      : 'bg-[#141519] text-[#00DDFF] border-[#00DDFF]'
                  }`}
                >
                  {settings.stencilLocked ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  {settings.stencilLocked ? 'FIJADA' : 'FIJAR EN MURO'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {STENCIL_LIST.map((st) => (
                <button
                  key={st.id}
                  onClick={() => updateSetting('stencil', st.id)}
                  className={`min-h-[42px] px-1 sgx-hud text-[10px] font-semibold border ${
                    settings.stencil === st.id
                      ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                      : 'bg-[#141519] text-[#d4d4d8] border-[#32527B]/50'
                  }`}
                >
                  {st.shortLabel}
                </button>
              ))}
            </div>
            {settings.stencil === 'custom_tag' && (
              <label className="flex items-center gap-2 bg-[#141519] border border-[#00DDFF]/60 px-3 h-[44px]">
                <span className="sgx-hud text-xs text-[#00DDFF]">TAG</span>
                <input
                  type="text"
                  maxLength={10}
                  value={settings.customTagText}
                  onChange={(e) => updateSetting('customTagText', e.target.value)}
                  placeholder="SGX"
                  className="w-full bg-transparent text-white sgx-display text-sm uppercase outline-none"
                />
              </label>
            )}
          </section>

          {/* 6. 3D Stages + Paintable 3D Pillars/Assets + Wall Surfaces (Poly Haven PBR + SGX MCP) */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="sgx-hud text-xs font-bold text-white flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#00DDFF]" />
                MODO DE LIENZO
              </span>
              <div className="flex border border-[#32527B]/70">
                <button
                  onClick={() => updateSetting('canvasMode', 'wall')}
                  className={`px-2 py-1.5 sgx-hud text-[10px] font-bold ${
                    settings.canvasMode === 'wall' ? 'bg-[#FDCC0D] text-[#050505]' : 'text-[#9a9aa4]'
                  }`}
                >
                  MURO
                </button>
                <button
                  onClick={() => updateSetting('canvasMode', 'asset3d')}
                  className={`px-2 py-1.5 sgx-hud text-[10px] font-bold ${
                    settings.canvasMode === 'asset3d' ? 'bg-[#FDCC0D] text-[#050505]' : 'text-[#00DDFF]'
                  }`}
                >
                  OBJETO 3D
                </button>
                <button
                  onClick={() => updateSetting('canvasMode', 'spatial3d')}
                  className={`px-2 py-1.5 sgx-hud text-[10px] font-bold ${
                    settings.canvasMode === 'spatial3d' ? 'bg-[#FDCC0D] text-[#050505]' : 'text-[#9a9aa4]'
                  }`}
                >
                  AIRE 3D
                </button>
              </div>
            </div>

            {/* Paintable 3D Pillars & SGX Brand Models */}
            <div className="sgx-panel sgx-panel--solid p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="sgx-hud text-[11px] font-bold text-[#00DDFF] flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5 text-[#FDCC0D]" />
                  PINTAR PILARES &amp; OBJETOS 3D
                </span>
                <button
                  onClick={() => updateSetting('assetAutoRotate', !settings.assetAutoRotate)}
                  className={`px-2 py-1 sgx-hud text-[10px] font-bold border ${
                    settings.assetAutoRotate
                      ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                      : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/60'
                  }`}
                >
                  GIRO AUTO
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {PAINTABLE_ASSET_LIST.map((asset) => {
                  const active = settings.canvasMode === 'asset3d' && settings.assetId === asset.id;
                  return (
                    <button
                      key={asset.id}
                      onClick={() => {
                        setSettings((prev) => ({
                          ...prev,
                          canvasMode: 'asset3d',
                          assetId: asset.id,
                        }));
                        sendMsg({
                          type: 'state',
                          state: { canvasMode: 'asset3d', assetId: asset.id },
                        });
                      }}
                      className={`min-h-[40px] px-2 border sgx-hud text-[10px] font-bold flex items-center justify-center gap-1.5 ${
                        active
                          ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                          : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/55'
                      }`}
                    >
                      <span
                        className="w-2 h-2 shrink-0"
                        style={{ backgroundColor: asset.accentHex }}
                      />
                      <span className="truncate">{asset.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {renderSlider(
                'ROTACIÓN PEDESTAL 3D',
                settings.assetRotationY,
                -180,
                180,
                5,
                `${Math.round(settings.assetRotationY)}°`,
                (v) => updateSetting('assetRotationY', v)
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {STAGE_LIST.map((st) => {
                const isFeatured = st.id === 'guild_hall';
                return (
                  <button
                    key={st.id}
                    onClick={() => updateSetting('stagePreset', st.id)}
                    className={`${isFeatured ? 'col-span-2' : ''} min-h-[42px] px-2 sgx-hud text-[10px] font-bold border ${
                      settings.stagePreset === st.id
                        ? 'bg-[#FDCC0D] text-[#050505] border-[#FDCC0D]'
                        : isFeatured
                        ? 'bg-[#121620] text-[#00DDFF] border-[#FDCC0D]/60'
                        : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/55'
                    }`}
                  >
                    {st.shortLabel}
                    {isFeatured ? ' · LOGO 3D SGX' : ''}
                  </button>
                );
              })}
            </div>

            <span className="sgx-hud text-xs font-bold text-white flex items-center gap-1.5 pt-1">
              <Layers className="w-3.5 h-3.5 text-[#00DDFF]" />
              PAREDES (POLY HAVEN &amp; SGX MCP)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {WALL_LIST.map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    setSettings((prev) => ({
                      ...prev,
                      canvasMode: 'wall',
                      wallPreset: w.id,
                    }));
                    sendMsg({
                      type: 'state',
                      state: { canvasMode: 'wall', wallPreset: w.id },
                    });
                  }}
                  className={`min-h-[44px] px-2 border flex items-center justify-between ${
                    settings.canvasMode === 'wall' && settings.wallPreset === w.id
                      ? 'bg-[#00DDFF] text-[#050505] border-[#00DDFF]'
                      : 'bg-[#141519] text-[#c4c4ce] border-[#32527B]/55'
                  }`}
                >
                  <span className="sgx-hud text-[10px] font-bold">{w.shortLabel}</span>
                  <span
                    className={`sgx-mono text-[8px] ${
                      settings.canvasMode === 'wall' && settings.wallPreset === w.id
                        ? 'text-[#050505]/75'
                        : 'text-[#FDCC0D]'
                    }`}
                  >
                    {w.sourceTag}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 7. Precision Sliders + Official SGX Export Seal Toggle */}
          <section className="sgx-panel sgx-panel--solid p-3.5 flex flex-col gap-3">
            {renderSlider('GROSOR', settings.size, 0.25, 2.2, 0.05, `${Math.round(settings.size * 100)}%`, (v) =>
              updateSetting('size', v)
            )}
            {renderSlider(
              'PRESIÓN',
              settings.pressure,
              0.15,
              1.0,
              0.05,
              `${Math.round(settings.pressure * 100)}%`,
              (v) => updateSetting('pressure', v)
            )}
            {renderSlider(
              'GOTEO (DRIP)',
              settings.dripIntensity,
              0,
              2.0,
              0.1,
              `${Math.round(settings.dripIntensity * 50)}%`,
              (v) => updateSetting('dripIntensity', v)
            )}
            <button
              onClick={() => updateSetting('exportSeal', !settings.exportSeal)}
              className={`min-h-[40px] px-3 border sgx-hud text-[11px] font-bold flex items-center justify-between ${
                settings.exportSeal
                  ? 'bg-[#00DDFF]/15 text-[#00DDFF] border-[#00DDFF]'
                  : 'bg-[#141519] text-[#9a9aa4] border-[#32527B]/55'
              }`}
            >
              <span className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#FDCC0D]" />
                ICONO SGX EN PNG
              </span>
              <span className="sgx-mono">{settings.exportSeal ? 'ON' : 'OFF'}</span>
            </button>
          </section>

          {/* 8. Bottom Studio Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => triggerAction('load_demo')} className="sgx-btn sgx-btn--copper min-h-[44px] text-xs">
              <Sparkles className="w-4 h-4" />
              DEMO
            </button>
            <button onClick={() => triggerAction('replay')} className="sgx-btn sgx-btn--ground min-h-[44px] text-xs">
              <Play className="w-4 h-4" />
              REPLAY
            </button>
            <button onClick={() => triggerAction('export')} className="sgx-btn min-h-[44px] text-xs">
              <Download className="w-4 h-4" />
              PNG
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pb-4">
            <button onClick={() => triggerAction('undo')} aria-label="Deshacer" className="sgx-btn sgx-btn--ground min-h-[44px] text-xs">
              <Undo2 className="w-4 h-4" />
              UNDO
            </button>
            <button onClick={() => triggerAction('redo')} aria-label="Rehacer" className="sgx-btn sgx-btn--ground min-h-[44px] text-xs">
              <Redo2 className="w-4 h-4" />
              REDO
            </button>
            <button onClick={() => triggerAction('shake')} aria-label="Agitar lata" className="sgx-btn sgx-btn--copper min-h-[44px] text-xs">
              <Vibrate className="w-4 h-4" />
              AGITAR
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
