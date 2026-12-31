import { CAP_SPECS, CapType } from '../types/graffiti';

/**
 * Procedural Web Audio API Aerosol Synthesizer
 * Zero external audio assets — pure filtered white noise + metallic rattle synthesis.
 */
export class AerosolAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private hiPassNode: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private isMuted = false;
  private isSpraying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupSprayChain(ctx: AudioContext) {
    if (this.noiseNode) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pinkish-white aerosol turbulence noise
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + white * 0.14;
      b1 = 0.94 * b1 + white * 0.25;
      data[i] = Math.max(-1, Math.min(1, white * 0.65 + b0 * 0.22 + b1 * 0.13));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const hiPass = ctx.createBiquadFilter();
    hiPass.type = 'highpass';
    hiPass.frequency.value = 620;

    const bandPass = ctx.createBiquadFilter();
    bandPass.type = 'bandpass';
    bandPass.frequency.value = 2200;
    bandPass.Q.value = 1.0;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    noise.connect(hiPass);
    hiPass.connect(bandPass);
    bandPass.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.noiseNode = noise;
    this.hiPassNode = hiPass;
    this.filterNode = bandPass;
    this.gainNode = gain;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted && this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
    }
  }

  public updateSpray(active: boolean, capType: CapType, pressure: number) {
    if (this.isMuted) {
      if (this.isSpraying && this.gainNode && this.ctx) {
        this.gainNode.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      }
      this.isSpraying = false;
      return;
    }

    if (!active && !this.isSpraying) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.setupSprayChain(ctx);
    if (!this.gainNode || !this.filterNode) return;

    const spec = CAP_SPECS[capType];
    const now = ctx.currentTime;
    this.filterNode.frequency.setTargetAtTime(spec.filterFreq * (0.85 + pressure * 0.35), now, 0.04);
    this.filterNode.Q.setTargetAtTime(spec.filterQ, now, 0.04);

    const targetGain = active ? Math.min(0.24, 0.06 + pressure * 0.16) : 0.0001;
    this.gainNode.gain.setTargetAtTime(targetGain, now, active ? 0.025 : 0.04);
    this.isSpraying = active;
  }

  /** Procedural metallic mixing ball rattle when shaking the can */
  public playShakeRattle() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const hits = [0, 0.085, 0.175, 0.27, 0.36];
    hits.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc2.type = 'square';
      const baseFreq = 1850 + (idx % 2) * 420 + Math.random() * 180;
      osc.frequency.setValueAtTime(baseFreq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + offset + 0.045);
      osc2.frequency.setValueAtTime(baseFreq * 1.48, now + offset);

      filter.type = 'bandpass';
      filter.frequency.value = 2600;
      filter.Q.value = 3.2;

      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.14 - idx * 0.015, now + offset + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.055);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);

      osc.start(now + offset);
      osc2.start(now + offset);
      osc.stop(now + offset + 0.06);
      osc2.stop(now + offset + 0.06);
    });
  }

  /** Crisp hardware click when swapping caps or colors (sgx-ui-sfx-bfxr blip family) */
  public playCapClick() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const jitter = 0.97 + Math.random() * 0.06;
    osc.frequency.setValueAtTime(1120 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(360 * jitter, now + 0.042);
    g.gain.setValueAtTime(0.075, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Ascending two-note harmonic chime when locking stencil or pairing P2P (confirm family) */
  public playConfirm() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.0001, now + i * 0.065);
      g.gain.linearRampToValueAtTime(0.09, now + i * 0.065 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.17);
    });
  }

  /** Short low pulse for destructive confirmation / clear warning (error/warn family) */
  public playWarn() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.11);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Bright 3-step triad chime when exporting PNG or completing timelapse (premio family) */
  public playReward() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.0001, now + i * 0.06);
      g.gain.linearRampToValueAtTime(0.085, now + i * 0.06 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.23);
    });
  }

  /** Co, y después quí: la primera nota baja y corta, la segunda sube. Suena al cumplir una misión. */
  public playCoqui() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const [de, a, t, dura] of [[1180, 1200, 0.02, 0.1], [1950, 2450, 0.18, 0.17]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + t;
      osc.frequency.setValueAtTime(de, t0);
      osc.frequency.exponentialRampToValueAtTime(a, t0 + dura);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.012);
      g.gain.setValueAtTime(0.09, t0 + dura * 0.7);
      g.gain.linearRampToValueAtTime(0, t0 + dura);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dura + 0.02);
    }
  }

  /** Rising telemetry sweep when changing 3D Stage or Lighting Mood (transición family) */
  public playTransition() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1280, now + 0.18);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public dispose() {
    try {
      this.noiseNode?.stop();
      this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.noiseNode = null;
    this.ctx = null;
  }
}
