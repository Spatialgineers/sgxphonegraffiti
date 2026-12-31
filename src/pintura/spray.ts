import { CAP_SPECS, CapType } from '../types/graffiti';
import { createRng } from './azar';

export type V3 = [number, number, number];

export interface Hit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  /** Distancia desde el origen del rayo. */
  d: number;
}

/** Donde cae la pintura. El resultado puede reusarse entre llamadas. */
export interface Superficie {
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far?: number): Hit | null;
}

/** Una plantilla es un proyector: deja pasar la pintura solo por su dibujo, desde donde se mire. */
export interface Plantilla {
  centro: V3;
  /** Ejes del cartón, unitarios y ya girados. */
  u: V3;
  v: V3;
  /** Medio ancho, en unidades de la escena. */
  radio: number;
  /** x hacia u, y hacia v; de -1 a 1. */
  deja(x: number, y: number): boolean;
}

export interface Pincel {
  cap: CapType;
  color: string;
  /** Radio del chorro en unidades de la escena, con la válvula ya contada. */
  radio: number;
  /** 0–1. */
  presion: number;
  dispersion: number;
  goteo: number;
}

/** Lo que la tarjeta necesita para dibujar un trazo. */
export interface Hecho {
  positions: Float32Array;
  /** Normal (−127..127) y acabado por partícula. Normal cero: está en el aire. */
  normals: Int8Array;
  /** sRGB y opacidad. */
  colors: Uint8Array;
  sizes: Float32Array;
  count: number;
}

/** Partículas por segundo a presión completa. */
const CAUDAL = 6000;
/** Lo mínimo por radio recorrido, para que una línea rápida no se rompa. */
const MINIMO_LINEAL = 16;
/** Tope por muestra: un tirón nunca congela el cuadro. */
const TOPE = 1000;
/** Pintura acumulada (segundos quieto) antes de que chorree. */
const UMBRAL_GOTA = 0.45;
const MAX_DT = 0.05;
/** La tinta de un cuadro sin movimiento espera esto antes de caer en el mismo punto: así una
 * pantalla a 60 con una cámara o un teléfono a 30 no deja la línea hecha un rosario. */
const ESPERA = 0.12;
/** Hasta dónde sigue la pintura que pasó por un hueco. */
const ALCANCE = 5;
const DESPEGUE = 0.008;

/** Cuánta pintura cae en el centro duro, y la forma del chorro. */
const FORMA: Record<CapType, { nucleo: number; densidad: number; gotea: number; aplasta: number; acabado: number }> = {
  skinny: { nucleo: 0.6, densidad: 1.1, gotea: 0.45, aplasta: 1, acabado: 0 },
  fat: { nucleo: 0.42, densidad: 1, gotea: 1, aplasta: 1, acabado: 0 },
  flare: { nucleo: 0.05, densidad: 0.75, gotea: 0.15, aplasta: 1, acabado: 0 },
  calligraphy: { nucleo: 0.75, densidad: 1.1, gotea: 0.35, aplasta: 0.2, acabado: 0 },
  chrome: { nucleo: 0.5, densidad: 1.15, gotea: 0.8, aplasta: 1, acabado: 64 },
  neon_uv: { nucleo: 0.45, densidad: 0.95, gotea: 0.7, aplasta: 1, acabado: 127 },
};

export const radioDe = (cap: CapType, size: number, distancia: number) =>
  0.34 * size * CAP_SPECS[cap].spreadMultiplier * (0.62 + distancia / 48);

interface Voz {
  ultima: [number, number, number, number] | null;
  mojado: number;
  guardado: number;
}

interface Gota {
  p: V3;
  n: V3;
  lado: V3;
  ancho: number;
  paso: number;
  i: number;
  pasos: number;
  /** Segundos que tarda en bajar completa. */
  dura: number;
  t: number;
}

/**
 * Convierte muestras de la boquilla en partículas, de a poco: cada muestra solo
 * añade las suyas. Con superficie, cada partícula es un rayo desde el ojo: la
 * pintura envuelve, entra por los huecos y cae en lo que haya detrás. Sin
 * superficie, se queda flotando. Varias voces (simetría) comparten el trazo.
 */
export class Spray {
  positions: Float32Array;
  normals: Int8Array;
  colors: Uint8Array;
  sizes: Float32Array;
  count = 0;
  /** Sube cada vez que los arreglos se vuelven a pedir. */
  version = 0;

  private readonly rng: () => number;
  private readonly rgb: V3;
  private readonly forma: (typeof FORMA)[CapType];
  private readonly voces: Voz[] = [];
  private gotas: Gota[] = [];

  constructor(readonly pincel: Pincel, semilla: number, private readonly superficie: Superficie | null, inicial = 8192) {
    this.rng = createRng(semilla);
    this.rgb = deHex(pincel.color);
    this.forma = FORMA[pincel.cap];
    this.positions = new Float32Array(inicial * 3);
    this.normals = new Int8Array(inicial * 4);
    this.colors = new Uint8Array(inicial * 4);
    this.sizes = new Float32Array(inicial);
  }

  /** Dónde apunta el centro del chorro, cuándo, desde qué ojo, y con qué presión y abertura en ese momento. */
  muestra(
    x: number,
    y: number,
    z: number,
    tMs: number,
    ojo: V3,
    { voz = 0, abre = 1, fuerza = 1, plantilla = null }: { voz?: number; abre?: number; fuerza?: number; plantilla?: Plantilla | null } = {},
  ): void {
    const s = (this.voces[voz] ??= { ultima: null, mojado: 0, guardado: 0 });
    const antes = s.ultima;
    s.ultima = [x, y, z, tMs];
    const flujo = this.pincel.presion * fuerza * this.forma.densidad;
    const r = Math.max(this.pincel.radio * abre, 1e-4);
    if (!antes) {
      // Un toque deja su punto.
      this.echa(s.ultima, s.ultima, Math.round(CAUDAL * 0.025 * flujo), ojo, r, plantilla);
      return;
    }
    const dt = Math.min(MAX_DT, Math.max(0, (tMs - antes[3]) / 1000));
    const dist = Math.hypot(x - antes[0], y - antes[1], z - antes[2]);

    let n = 0;
    if (dist < r * 0.05) {
      s.guardado += dt;
      if (s.guardado >= ESPERA) {
        n = CAUDAL * s.guardado * flujo;
        s.guardado = 0;
      }
    } else {
      // La lata suelta por tiempo: despacio es denso, rápido es fino.
      n = Math.max(CAUDAL * (dt + s.guardado) * flujo, (dist / r) * MINIMO_LINEAL * flujo);
      s.guardado = 0;
    }
    this.echa(antes, s.ultima, Math.min(TOPE, Math.round(n)), ojo, r, plantilla);

    if (plantilla || this.pincel.goteo <= 0) return;
    const vel = dt > 0 ? dist / dt : Infinity;
    if (vel < r * 2) s.mojado += dt * this.pincel.presion * this.forma.gotea * this.pincel.goteo;
    else s.mojado *= 0.85;
    if (s.mojado > UMBRAL_GOTA) {
      s.mojado -= UMBRAL_GOTA;
      this.sueltaGota(x, y, z, r, ojo);
    }
  }

  get chorreando(): boolean {
    return this.gotas.length > 0;
  }

  /** Las gotas bajan solas, también después de soltar la válvula. */
  avanza(dt: number): void {
    for (const g of this.gotas) {
      g.t += dt;
      // Arranca con peso y se va frenando mientras se seca.
      const k = Math.min(1, g.t / g.dura);
      const hasta = Math.ceil(g.pasos * (1 - Math.pow(1 - k, 1.9)));
      while (g.i < hasta) this.pasoDeGota(g);
    }
    this.gotas = this.gotas.filter((g) => g.i < g.pasos);
  }

  termina(): Hecho {
    return {
      positions: this.positions.slice(0, this.count * 3),
      normals: this.normals.slice(0, this.count * 4),
      colors: this.colors.slice(0, this.count * 4),
      sizes: this.sizes.slice(0, this.count),
      count: this.count,
    };
  }

  private echa(a: number[], b: number[], n: number, ojo: V3, r: number, plantilla: Plantilla | null): void {
    if (n <= 0) return;
    this.reserva(n);
    const { rng, forma, pincel, superficie } = this;
    const halo = r * pincel.dispersion;
    const alfa = 0.45 + pincel.presion * 0.55;

    for (let i = 0; i < n; i++) {
      const t = rng();
      const cx = a[0] + (b[0] - a[0]) * t;
      const cy = a[1] + (b[1] - a[1]) * t;
      const cz = a[2] + (b[2] - a[2]) * t;
      const nucleo = rng() < forma.nucleo;
      const rad = nucleo ? Math.sqrt(rng()) * r * 0.45 : Math.min(Math.sqrt(-2 * Math.log(1 - rng() * 0.999)) * 0.42, 1.7) * halo;
      const ang = rng() * Math.PI * 2;
      let ox = Math.cos(ang) * rad;
      let oy = Math.sin(ang) * rad;
      if (forma.aplasta !== 1) {
        // Boquilla biselada: una cinta a 45°.
        const l = ox * 1.7;
        const s = oy * forma.aplasta;
        ox = (l - s) * Math.SQRT1_2;
        oy = (l + s) * Math.SQRT1_2;
      }
      const f = norm([cx - ojo[0], cy - ojo[1], cz - ojo[2]]);
      const [u, v] = base(f);
      const px = cx + u[0] * ox + v[0] * oy;
      const py = cy + u[1] * ox + v[1] * oy;
      const pz = cz + u[2] * ox + v[2] * oy;
      const d = norm([px - ojo[0], py - ojo[1], pz - ojo[2]]);
      if (plantilla && !pasa(plantilla, ojo, d)) continue;

      const orilla = nucleo ? 0 : Math.min(rad / (halo * 1.7), 1);
      const grano = 0.86 + rng() * 0.28;
      const opaco = (nucleo ? 0.92 : 0.7 * (1 - orilla * 0.7)) * alfa;
      const tam = Math.max(r, 0.02) * (nucleo ? 0.5 : 0.26) * (0.5 + rng()) * (plantilla ? 0.6 : 1);
      if (!superficie) {
        const k = (rng() - 0.5) * r * 0.5;
        this.pon(px + f[0] * k, py + f[1] * k, pz + f[2] * k, 0, 0, 0, grano, opaco, tam);
        continue;
      }
      const lejos = Math.hypot(cx - ojo[0], cy - ojo[1], cz - ojo[2]) + ALCANCE;
      const h = superficie.cast(ojo[0], ojo[1], ojo[2], d[0], d[1], d[2], lejos);
      if (h) this.pon(h.x + h.nx * DESPEGUE, h.y + h.ny * DESPEGUE, h.z + h.nz * DESPEGUE, h.nx, h.ny, h.nz, grano, opaco, tam);
    }
  }

  private sueltaGota(x: number, y: number, z: number, r: number, ojo: V3): void {
    if (this.gotas.length > 40) return;
    const { rng, superficie, pincel, forma } = this;
    const f = norm([x - ojo[0], y - ojo[1], z - ojo[2]]);
    const [lado] = base(f);
    const k = (rng() - 0.5) * r * 1.1;
    let p: V3 = [x + lado[0] * k, y + lado[1] * k, z + lado[2] * k];
    let n: V3 = [0, 0, 0];
    if (superficie) {
      const d = norm([p[0] - ojo[0], p[1] - ojo[1], p[2] - ojo[2]]);
      const h = superficie.cast(ojo[0], ojo[1], ojo[2], d[0], d[1], d[2]);
      if (!h) return;
      p = [h.x, h.y, h.z];
      n = [h.nx, h.ny, h.nz];
    }
    const largo = Math.max(r, 0.08) * (2.5 + rng() * 6) * (0.6 + forma.gotea * 0.4) * Math.min(1.5, 0.6 + pincel.goteo * 0.45);
    const ancho = Math.max(r * 0.13, 0.015);
    const paso = ancho * 0.4;
    this.gotas.push({ p, n, lado, ancho, paso, i: 0, pasos: Math.min(280, Math.ceil(largo / paso)), dura: 0.8 + rng() * 1.6, t: 0 });
  }

  private pasoDeGota(g: Gota): void {
    const { rng, superficie } = this;
    this.reserva(8);
    const k = g.i / g.pasos;
    const w = g.ancho * (1 - k * 0.45);
    for (let q = 0; q < 2; q++) {
      const j = (rng() - 0.5) * w * 0.5;
      this.pon(g.p[0] + g.lado[0] * j + g.n[0] * DESPEGUE, g.p[1] + g.n[1] * DESPEGUE, g.p[2] + g.lado[2] * j + g.n[2] * DESPEGUE, g.n[0], g.n[1], g.n[2], 0.88 + rng() * 0.14, 0.9, w * 1.7);
    }
    g.i++;
    if (g.i >= g.pasos) return this.perla(g);
    if (!superficie) {
      g.p = [g.p[0], g.p[1] - g.paso, g.p[2]];
      return;
    }
    // Baja por la gravedad proyectada en la superficie y se vuelve a pegar a ella.
    const { n } = g;
    const b: V3 = [n[0] * n[1], -1 + n[1] * n[1], n[2] * n[1]];
    const l = Math.hypot(b[0], b[1], b[2]);
    if (l < 0.25) return this.perla(g); // piso plano: hace charco
    const q: V3 = [g.p[0] + (b[0] / l) * g.paso, g.p[1] + (b[1] / l) * g.paso, g.p[2] + (b[2] / l) * g.paso];
    const s = g.paso * 3;
    const h = superficie.cast(q[0] + n[0] * s, q[1] + n[1] * s, q[2] + n[2] * s, -n[0], -n[1], -n[2], s * 2.5);
    if (!h) return this.perla(g); // se acabó la pared
    g.p = [h.x, h.y, h.z];
    g.n = [h.nx, h.ny, h.nz];
  }

  private perla(g: Gota): void {
    g.i = g.pasos;
    for (let i = 0; i < 5; i++) this.pon(g.p[0] + g.n[0] * DESPEGUE, g.p[1] + g.n[1] * DESPEGUE, g.p[2] + g.n[2] * DESPEGUE, g.n[0], g.n[1], g.n[2], 0.85, 0.95, g.ancho * 1.9);
  }

  private pon(x: number, y: number, z: number, nx: number, ny: number, nz: number, grano: number, opaco: number, tam: number): void {
    const i = this.count++;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    const q = i * 4;
    this.normals[q] = Math.round(nx * 127);
    this.normals[q + 1] = Math.round(ny * 127);
    this.normals[q + 2] = Math.round(nz * 127);
    this.normals[q + 3] = this.forma.acabado;
    for (let k = 0; k < 3; k++) this.colors[q + k] = Math.min(255, this.rgb[k] * grano);
    this.colors[q + 3] = Math.min(255, opaco * 255);
    this.sizes[i] = tam;
  }

  private reserva(mas: number): void {
    const falta = this.count + Math.ceil(mas);
    if (falta <= this.sizes.length) return;
    let c = this.sizes.length;
    while (c < falta) c *= 2;
    const crece = <T extends Float32Array | Int8Array | Uint8Array>(a: T, de: T): T => (a.set(de as never), a);
    this.positions = crece(new Float32Array(c * 3), this.positions);
    this.normals = crece(new Int8Array(c * 4), this.normals);
    this.colors = crece(new Uint8Array(c * 4), this.colors);
    this.sizes = crece(new Float32Array(c), this.sizes);
    this.version++;
  }
}

/** Dónde cruza el rayo el cartón de la plantilla, y si ahí hay hueco. */
function pasa(p: Plantilla, ojo: V3, d: V3): boolean {
  const { u, v, centro: c, radio } = p;
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const den = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
  if (Math.abs(den) < 1e-5) return false;
  const t = (n[0] * (c[0] - ojo[0]) + n[1] * (c[1] - ojo[1]) + n[2] * (c[2] - ojo[2])) / den;
  if (t <= 0) return false;
  const q: V3 = [ojo[0] + d[0] * t - c[0], ojo[1] + d[1] * t - c[1], ojo[2] + d[2] * t - c[2]];
  return p.deja((q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / radio, (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / radio);
}

function deHex(hex: string): V3 {
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Dos vectores que abren el disco de frente a `f`: el primero, horizontal hacia la derecha; el segundo, hacia arriba. */
export function base(f: V3): [V3, V3] {
  const u = norm(Math.abs(f[1]) > 0.98 ? [1, 0, 0] : [-f[2], 0, f[0]]);
  return [u, [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]]];
}
