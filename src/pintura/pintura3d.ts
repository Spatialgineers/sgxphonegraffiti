import * as THREE from 'three';
import { randomSeed } from './azar';
import { Spray, type Hecho, type Pincel, type Plantilla, type Superficie, type V3 } from './spray';

export interface Trazo {
  id: string;
  color: string;
  hecho: Hecho;
}

type Paso = { que: 'pon'; trazo: Trazo } | { que: 'limpia'; trazos: Trazo[] };
export type Canal = 0 | 1;

interface Vivo {
  id: string;
  spray: Spray;
  puntos: THREE.Points;
  version: number;
  subidas: number;
  desde: number;
}

export interface Muestra {
  mira: V3;
  ojo: V3;
  abre?: number;
  fuerza?: number;
  plantilla?: Plantilla | null;
}

/** Reflejos de la simetría, en el espacio de la pieza: signo de x y de z. */
const ESPEJOS = { off: [[1, 1]], mirror_x: [[1, 1], [-1, 1]], quad: [[1, 1], [-1, 1], [1, -1], [-1, -1]] } as const;

const MAX_PASOS = 100;
let cuenta = 0;
/** Se ordenan solos por fecha: así vuelve la obra en el orden en que se pintó. */
const nuevoId = () => `${Date.now().toString(36).padStart(9, '0')}-${(cuenta++).toString(36).padStart(4, '0')}`;

/**
 * Una obra en 3D: sus trazos, los dos que se pueden estar tirando a la vez (dos
 * manos), los que todavía chorrean, el historial y el time-lapse.
 */
export class Pintura3D {
  readonly grupo = new THREE.Group();
  private trazos: Trazo[] = [];
  private malla = new Map<string, THREE.Points>();
  private hechos: Paso[] = [];
  private deshechos: Paso[] = [];
  private vivos: [Vivo | null, Vivo | null] = [null, null];
  private secando: Vivo[] = [];
  private cine: { desde: number; dura: number; total: number } | null = null;
  private orden = 10;

  constructor(
    private readonly material: THREE.ShaderMaterial,
    private readonly avisa: { alPoner?: (t: Trazo[]) => void; alQuitar?: (ids: string[]) => void; alPintar?: (t: Trazo) => void } = {},
  ) {}

  get cuantos(): number {
    return this.trazos.length + this.secando.length + (this.vivos[0] ? 1 : 0) + (this.vivos[1] ? 1 : 0);
  }
  get puedeDeshacer(): boolean {
    return this.hechos.length > 0 || this.secando.length > 0;
  }
  get puedeRehacer(): boolean {
    return this.deshechos.length > 0;
  }
  get enCine(): boolean {
    return this.cine !== null;
  }
  get lista(): readonly Trazo[] {
    return this.trazos;
  }

  empieza(canal: Canal, pincel: Pincel, superficie: Superficie | null): void {
    this.termina(canal);
    const spray = new Spray(pincel, randomSeed(), superficie);
    const puntos = new THREE.Points(ata(spray, true), this.material);
    puntos.frustumCulled = false;
    puntos.renderOrder = this.orden++;
    this.grupo.add(puntos);
    this.vivos[canal] = { id: nuevoId(), spray, puntos, version: spray.version, subidas: 0, desde: performance.now() };
  }

  pintando(canal: Canal): boolean {
    return this.vivos[canal] !== null;
  }

  tira(canal: Canal, simetria: keyof typeof ESPEJOS, m: Muestra, tMs?: number): void {
    const v = this.vivos[canal];
    if (!v) return;
    const t = tMs ?? performance.now() - v.desde;
    ESPEJOS[simetria].forEach(([sx, sz], voz) => {
      const f = (p: V3): V3 => [p[0] * sx, p[1], p[2] * sz];
      const [x, y, z] = f(m.mira);
      const plantilla = m.plantilla && voz ? { ...m.plantilla, centro: f(m.plantilla.centro), u: f(m.plantilla.u), v: f(m.plantilla.v) } : m.plantilla;
      v.spray.muestra(x, y, z, t, f(m.ojo), { voz, abre: m.abre, fuerza: m.fuerza, plantilla });
    });
  }

  termina(canal: Canal): void {
    const v = this.vivos[canal];
    if (!v) return;
    this.vivos[canal] = null;
    if (v.spray.chorreando) this.secando.push(v);
    else this.fija(v);
  }

  /** Cada cuadro: bajan las gotas, sube a la tarjeta solo lo nuevo y corre el time-lapse. */
  avanza(dt: number): { punto: THREE.Vector3; color: string } | null {
    for (const v of [...this.vivos, ...this.secando]) {
      if (!v) continue;
      v.spray.avanza(dt);
      sube(v);
    }
    const secos = this.secando.filter((v) => !v.spray.chorreando);
    if (secos.length) {
      this.secando = this.secando.filter((v) => v.spray.chorreando);
      secos.forEach((v) => this.fija(v));
    }
    return this.cine ? this.pasoDeCine() : null;
  }

  private fija(v: Vivo): void {
    this.grupo.remove(v.puntos);
    v.puntos.geometry.dispose();
    // Un chorro que nunca tocó la pieza no deja nada.
    if (v.spray.count < 12) return;
    const trazo: Trazo = { id: v.id, color: v.spray.pincel.color, hecho: v.spray.termina() };
    this.pon(trazo, v.puntos.renderOrder);
    this.hechos = [...this.hechos, { que: 'pon' as const, trazo }].slice(-MAX_PASOS);
    this.deshechos = [];
    this.avisa.alPoner?.([trazo]);
    this.avisa.alPintar?.(trazo);
  }

  private pon(t: Trazo, orden = this.orden++): void {
    const p = new THREE.Points(ata(t.hecho, false), this.material);
    p.renderOrder = orden;
    this.malla.set(t.id, p);
    this.grupo.add(p);
    this.trazos.push(t);
  }

  private saca(ids: string[]): void {
    for (const id of ids) {
      const p = this.malla.get(id);
      if (!p) continue;
      this.grupo.remove(p);
      p.geometry.dispose();
      this.malla.delete(id);
    }
    const fuera = new Set(ids);
    this.trazos = this.trazos.filter((t) => !fuera.has(t.id));
  }

  /** Lo que todavía chorrea cuenta como hecho antes de deshacer, borrar o guardar. */
  seca(): void {
    this.termina(0);
    this.termina(1);
    const v = this.secando;
    this.secando = [];
    v.forEach((x) => this.fija(x));
  }

  deshace(): boolean {
    this.paraCine();
    this.seca();
    const p = this.hechos.pop();
    if (!p) return false;
    this.deshechos.push(p);
    if (p.que === 'pon') {
      this.saca([p.trazo.id]);
      this.avisa.alQuitar?.([p.trazo.id]);
    } else {
      p.trazos.forEach((t) => this.pon(t));
      this.avisa.alPoner?.(p.trazos);
    }
    return true;
  }

  rehace(): boolean {
    this.paraCine();
    const p = this.deshechos.pop();
    if (!p) return false;
    this.hechos.push(p);
    if (p.que === 'pon') {
      this.pon(p.trazo);
      this.avisa.alPoner?.([p.trazo]);
    } else {
      const ids = p.trazos.map((t) => t.id);
      this.saca(ids);
      this.avisa.alQuitar?.(ids);
    }
    return true;
  }

  /** Se puede deshacer. */
  limpia(): boolean {
    this.paraCine();
    this.seca();
    if (!this.trazos.length) return false;
    const trazos = this.trazos;
    const ids = trazos.map((t) => t.id);
    this.saca(ids);
    this.hechos = [...this.hechos, { que: 'limpia' as const, trazos }].slice(-MAX_PASOS);
    this.deshechos = [];
    this.avisa.alQuitar?.(ids);
    return true;
  }

  /** Cambia de obra: quita lo que hay de la escena (ya está guardado) y pone otra. */
  carga(trazos: Trazo[]): void {
    this.paraCine();
    this.seca();
    this.saca(this.trazos.map((t) => t.id));
    this.hechos = [];
    this.deshechos = [];
    trazos.forEach((t) => this.pon(t));
  }

  /** Time-lapse: la obra vuelve a salir partícula por partícula, en el orden en que cayó. */
  empiezaCine(dura = 7): boolean {
    this.seca();
    const total = this.trazos.reduce((s, t) => s + t.hecho.count, 0);
    if (!total) return false;
    this.cine = { desde: performance.now(), dura, total };
    this.revela(0);
    return true;
  }

  paraCine(): void {
    if (!this.cine) return;
    this.cine = null;
    this.revela(Infinity);
  }

  private pasoDeCine(): { punto: THREE.Vector3; color: string } | null {
    const c = this.cine!;
    // Por reloj: dura lo mismo aunque el equipo vaya lento.
    const t = (performance.now() - c.desde) / 1000;
    const r = this.revela((t / c.dura) * c.total);
    if (t >= c.dura) this.paraCine();
    return r;
  }

  private revela(hasta: number): { punto: THREE.Vector3; color: string } | null {
    let falta = hasta;
    let ultimo: { punto: THREE.Vector3; color: string } | null = null;
    for (const t of this.trazos) {
      const n = Math.max(0, Math.min(t.hecho.count, Math.floor(falta)));
      this.malla.get(t.id)?.geometry.setDrawRange(0, falta === Infinity ? Infinity : n);
      if (n > 0 && falta !== Infinity) ultimo = { punto: new THREE.Vector3().fromArray(t.hecho.positions, (n - 1) * 3), color: t.color };
      falta -= t.hecho.count;
    }
    return ultimo;
  }

  suelta(): void {
    this.malla.forEach((p) => p.geometry.dispose());
    [...this.vivos, ...this.secando].forEach((v) => v?.puntos.geometry.dispose());
    this.grupo.clear();
  }
}

function ata(b: Omit<Hecho, 'count'>, cambia: boolean): THREE.BufferGeometry {
  const uso = cambia ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.positions, 3).setUsage(uso));
  g.setAttribute('aNormal', new THREE.BufferAttribute(b.normals, 4, true).setUsage(uso));
  g.setAttribute('aColor', new THREE.BufferAttribute(b.colors, 4, true).setUsage(uso));
  g.setAttribute('aSize', new THREE.BufferAttribute(b.sizes, 1).setUsage(uso));
  if (cambia) g.setDrawRange(0, 0);
  return g;
}

function sube(v: Vivo): void {
  if (v.spray.version !== v.version) {
    v.puntos.geometry.dispose();
    v.puntos.geometry = ata(v.spray, true);
    v.version = v.spray.version;
    v.subidas = 0;
  }
  const n = v.spray.count;
  if (n > v.subidas) {
    for (const [nombre, k] of [['position', 3], ['aNormal', 4], ['aColor', 4], ['aSize', 1]] as const) {
      const a = v.puntos.geometry.getAttribute(nombre) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(v.subidas * k, (n - v.subidas) * k);
      a.needsUpdate = true;
    }
    v.subidas = n;
  }
  v.puntos.geometry.setDrawRange(0, n);
}
