import * as THREE from 'three';
import { cargaDeAlmacen, cargaDeUrl, type PiezaLista } from '../almacen/carga';
import { SGX_PILLARS } from '../engine/sgxPillars3d';
import { createRng } from '../pintura/azar';
import type { StagePreset } from '../types/graffiti';

export const PISO = -7.14;

interface Puesto {
  id: string;
  x: number;
  z: number;
  escala: number;
  giro?: number;
  y?: number;
}

type Loma = [z: number, alto: number, semilla: number, color: string, ancho: number];
interface LugarDef {
  bajo: string;
  alto: string;
  tibio?: string;
  luna?: [number, number, number];
  estrellas?: number;
  bruma?: string;
  /** Color del piso y de sus rayas. */
  piso?: string;
  raya?: string;
  lomas?: Loma[];
  puestos?: Puesto[];
  arma?: (g: THREE.Group) => void;
}

const NOCHE = '#04060c';
const AZUL = '#010510';
const RAYA = '#305090';

const LUGARES: Record<StagePreset, LugarDef> = {
  monte: {
    bajo: '#16324a',
    alto: NOCHE,
    tibio: '#6d4a12',
    luna: [-0.34, 0.15, -0.92],
    lomas: [
      [-100, 40, 7, '#1d4e7a', 360],
      [-74, 26, 21, '#0092b0', 290],
      [-52, 13, 4, '#b87000', 220],
    ],
    puestos: [
      { id: 'bohio-campesino', x: -26, z: -22, escala: 1.15, giro: 0.7 },
      { id: 'palma-real-1', x: 20, z: -15, escala: 1.7 },
      { id: 'palma-real-1', x: 28, z: -24, escala: 2.1, giro: 2 },
      { id: 'platano-1', x: -17, z: -15, escala: 0.72, giro: 1 },
      { id: 'platano-1', x: 15.5, z: -12, escala: 0.62, giro: 3 },
    ],
  },
  viejo_san_juan: {
    bajo: '#123a52',
    alto: NOCHE,
    tibio: '#a3431c',
    luna: [0.4, 0.15, -0.9],
    lomas: [[-86, 8, 12, '#0092b0', 340]],
    puestos: [
      { id: 'garita', x: 21, z: -14, escala: 1.45, giro: -0.6 },
      { id: 'dos-pisos-balcon', x: -24, z: -18, escala: 1.45, giro: 0.6 },
      { id: 'palma-coco-1', x: 30, z: -22, escala: 1.7 },
      { id: 'farola', x: -15.5, z: -9, escala: 0.85 },
    ],
  },
  batey: { bajo: '#0a1120', alto: NOCHE },
  guild_hall: { bajo: '#0b2a3d', alto: '#050a14', estrellas: 0, arma: guildHall },
  gallery: { bruma: '#8d96a2', bajo: '#aab2bd', alto: '#59626f', estrellas: 0, piso: '#6d747e', raya: '#8a929d', arma: galeria },
  subway_tunnel: { bajo: '#0c141d', alto: '#05080f', estrellas: 0, piso: '#05070b', arma: tunel },
  rooftop_skyline: {
    bajo: '#3b1f4a',
    alto: '#060714',
    tibio: '#b5531f',
    luna: [-0.42, 0.2, -0.88],
    arma: azotea,
    puestos: [{ id: 'palma-coco-1', x: 25, z: -14, escala: 1.25 }],
  },
  sgx_hangar: {
    bajo: '#10283b',
    alto: '#060c17',
    estrellas: 0,
    arma: hangar,
    puestos: [
      { id: 'nave-guaraguao', x: -23, z: -20, escala: 1.5, giro: 0.7 },
      { id: 'nave-zumbador', x: 23, z: -22, escala: 1.3, giro: -0.8 },
    ],
  },
};

/** Los lugares donde se pinta: todo sale de código, con piezas del Almacén que llegan después. */
export class Lugares {
  readonly grupo = new THREE.Group();
  private lugar: StagePreset | null = null;
  private basura: (() => void)[] = [];
  private turno = 0;
  private readonly piso: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ola = 0;

  constructor() {
    this.piso = new THREE.Mesh(new THREE.CircleGeometry(92, 64), materialBatey());
    this.piso.rotation.x = -Math.PI / 2;
    this.piso.position.y = PISO + 0.02;
    this.piso.renderOrder = -5;
  }

  pon(lugar: StagePreset): void {
    if (lugar === this.lugar) return;
    this.limpia();
    this.lugar = lugar;
    const L = LUGARES[lugar];
    const u = this.piso.material.uniforms;
    u.uPiso.value.set(L.piso ?? AZUL);
    u.uRaya.value.set(L.raya ?? RAYA);
    const cielo = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 32), materialCielo(L));
    cielo.renderOrder = -10;
    cielo.frustumCulled = false;
    this.grupo.add(cielo, this.piso);
    this.basura.push(() => bota(cielo));
    L.lomas?.forEach((l) => this.loma(...l));
    if (L.arma) {
      const g = new THREE.Group();
      L.arma(g);
      this.grupo.add(g);
      this.basura.push(() => bota(g));
    }
    const turno = ++this.turno;
    if (lugar === 'guild_hall') void this.pilares(turno);
    if (L.puestos) void this.vecindario(L.puestos, turno);
  }

  /** El color en que se pierde lo lejano. */
  get bruma(): string {
    return LUGARES[this.lugar ?? 'monte'].bruma ?? '#05080f';
  }

  /** Una ola de color por el piso: al empezar a pintar, al agitar, al llegar una pieza. */
  pulsa(color: string): void {
    const u = this.piso.material.uniforms;
    this.ola = (this.ola + 1) % 3;
    u.uOlas.value[this.ola].x = u.uT.value;
    u.uColores.value[this.ola].set(color);
  }

  avanza(t: number): void {
    this.piso.material.uniforms.uT.value = t;
  }

  /** Los seis pilares del estudio, en semicírculo. */
  private async pilares(turno: number): Promise<void> {
    await new Promise((si) => setTimeout(si, 600));
    for (const [i, p] of SGX_PILLARS.entries()) {
      const pieza = await cargaDeUrl(p.glb).catch(() => null);
      if (!pieza) continue;
      if (turno !== this.turno) return pieza.suelta();
      pieza.ponAcabado('sgx_metal', p.color);
      pieza.ponLineas(true, p.color);
      this.basura.push(pieza.suelta);
      const a = (-62 + i * 24.8) * (Math.PI / 180);
      const g = new THREE.Group();
      g.add(pieza.objeto);
      pieza.objeto.position.y = -(pieza.centro.y - pieza.medio.y);
      g.position.set(Math.sin(a) * 31, PISO + 3.4, -Math.cos(a) * 31 + 4);
      g.rotation.y = -a;
      g.scale.setScalar(0.92);
      this.grupo.add(g);
    }
  }

  /** Entra cuando llega. Primero baja la pieza que se va a pintar: esa es la que importa. */
  private async vecindario(puestos: Puesto[], turno: number): Promise<void> {
    await new Promise((si) => setTimeout(si, 1500));
    const listas = new Map<string, PiezaLista>();
    for (const p of puestos) {
      if (turno !== this.turno) return;
      let pieza = listas.get(p.id);
      if (!pieza) {
        const nueva = await cargaDeAlmacen(p.id).catch(() => null);
        if (!nueva) continue;
        if (turno !== this.turno) return nueva.suelta();
        this.basura.push(nueva.suelta);
        listas.set(p.id, (pieza = nueva));
      }
      const g = new THREE.Group();
      const base = pieza.centro.y - pieza.medio.y;
      pieza.objeto.children.forEach((m) => {
        const { geometry, material } = m as THREE.Mesh;
        const copia = new THREE.Mesh(geometry, material);
        copia.position.y = -base;
        g.add(copia);
      });
      g.position.set(p.x, PISO + (p.y ?? 0), p.z);
      g.rotation.y = p.giro ?? 0;
      g.scale.setScalar(p.escala);
      this.grupo.add(g);
    }
  }

  /** Una loma de la cordillera: el relleno casi negro y el filo prendido. */
  private loma(z: number, alto: number, semilla: number, color: string, ancho: number): void {
    const r = createRng(semilla);
    const f = [r() * 9, r() * 9, r() * 9];
    const n = 90;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * ancho;
      const k = x * 0.05;
      const y = Math.sin(k + f[0]) * 0.45 + Math.sin(k * 2.3 + f[1]) * 0.28 + Math.sin(k * 5.1 + f[2]) * 0.1 + (r() - 0.5) * 0.07;
      pts.push(new THREE.Vector3(x, PISO + alto * (0.62 + y * 0.55), 0));
    }
    const s = new THREE.Shape();
    s.moveTo(pts[0].x, PISO - 3);
    pts.forEach((p) => s.lineTo(p.x, p.y));
    s.lineTo(pts[n].x, PISO - 3);
    const relleno = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#050a13', fog: false }));
    const filo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.065, 4, false), new THREE.MeshBasicMaterial({ color, fog: false }));
    relleno.position.z = filo.position.z = z;
    this.grupo.add(relleno, filo);
    this.basura.push(() => [relleno, filo].forEach((m) => (m.geometry.dispose(), (m.material as THREE.Material).dispose())));
  }

  private limpia(): void {
    this.turno++;
    this.grupo.clear();
    this.basura.forEach((f) => f());
    this.basura = [];
    this.lugar = null;
  }

  suelta(): void {
    this.limpia();
    this.piso.geometry.dispose();
    (this.piso.material as THREE.Material).dispose();
  }
}

/** Estrellas, resplandor en el horizonte y una luna de cobre cortada en franjas. */
function materialCielo(L: LugarDef): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uBajo: { value: new THREE.Color(L.bajo) },
      uAlto: { value: new THREE.Color(L.alto) },
      uEstrellas: { value: L.estrellas ?? 1 },
      uTibio: { value: new THREE.Color(L.tibio ?? '#000000') },
      uLuna: { value: L.luna ? 1 : 0 },
      uDir: { value: new THREE.Vector3(...(L.luna ?? [0, 0, -1])).normalize() },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uBajo, uAlto, uTibio, uDir; uniform float uLuna, uEstrellas;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.0);
        vec3 c = mix(uBajo, uAlto, smoothstep(0.0, 0.42, y));
        c += uTibio * exp(-y * 13.0) * 0.55 * uLuna;
        vec3 g = d * 190.0, id = floor(g); float s = step(0.9975, h(id)) * smoothstep(0.45, 0.05, length(fract(g) - 0.5)) * smoothstep(0.05, 0.3, d.y);
        c += vec3(0.75, 0.88, 1.0) * s * uEstrellas * (0.5 + h(id + 3.0));
        float a = acos(clamp(dot(d, uDir), -1.0, 1.0)), disco = 1.0 - smoothstep(0.148, 0.151, a), alto = (d.y - uDir.y) / 0.15;
        float raya = alto > 0.15 ? 1.0 : smoothstep(0.0, 0.08, abs(fract(alto * 5.0) - 0.5) - 0.5 * (0.15 - alto) * 0.55);
        c = mix(c, mix(vec3(0.72, 0.24, 0.0), vec3(0.98, 0.56, 0.02), smoothstep(-0.9, 0.7, alto)), disco * raya * uLuna);
        c += vec3(0.5, 0.3, 0.02) * exp(-max(a - 0.15, 0.0) * 9.0) * 0.22 * uLuna;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** El batey: hexágonos hasta donde da la vista y dos aros de luz en el centro. */
function materialBatey(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uT: { value: 0 },
      uPiso: { value: new THREE.Color(AZUL) },
      uRaya: { value: new THREE.Color(RAYA) },
      uOlas: { value: [0, 1, 2].map(() => new THREE.Vector2(-99, 0)) },
      uColores: { value: [0, 1, 2].map(() => new THREE.Color()) },
    },
    vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uT; uniform vec3 uPiso, uRaya, uColores[3]; uniform vec2 uOlas[3];
      float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(0.8660254, 0.5)), p.y); }
      float aro(float d, float r, float g){ return smoothstep(g, 0.0, abs(d - r)); }
      void main(){
        vec2 s = vec2(1.0, 1.7320508) * 1.8, p = vP, a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5, q = dot(a, a) < dot(b, b) ? a : b;
        float borde = smoothstep(0.05, 0.0, abs(max(dot(abs(q), vec2(0.5, 0.8660254)), abs(q.x)) - 0.9)), lejos = exp(-dot(p, p) * 0.0018), d = hex(p);
        vec3 c = uPiso * 6.0 / (6.0 + 0.02 * dot(p, p)) + (uRaya - uPiso) * borde * lejos;
        for (int i = 0; i < 3; i++) { float e = uT - uOlas[i].x, o = exp(-pow((d - 9.0 - e * 26.0) * 0.55, 2.0)) * exp(-e * 1.9) * step(0.0, e); c += uColores[i] * o * (0.12 + borde * 0.9); }
        c += vec3(0.99, 0.58, 0.004) * (aro(d, 9.6, 0.1) * 0.95 + aro(d, 9.6, 1.2) * 0.1);
        c += vec3(0.0, 0.72, 1.0) * (aro(d, 8.6, 0.06) * 0.8 + aro(d, 8.6, 0.8) * 0.07);
        gl_FragColor = vec4(c, smoothstep(88.0, 28.0, length(p)));
        #include <colorspace_fragment>
      }`,
  });
}

/* ================ lo que se arma en cada lugar ================ */
const luz = (color: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
const metal = (color: string, roughness = 0.45, metalness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function bota(o: THREE.Object3D): void {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    [m.material].flat().forEach((mat) => mat.dispose());
  });
}

/** Un marco de hexágono, acostado o de pie. */
function hexagono(radio: number, grueso: number, hondo: number): THREE.ExtrudeGeometry {
  const punto = (r: number, i: number): [number, number] => [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r];
  const f = new THREE.Shape();
  const h = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    f[i ? 'lineTo' : 'moveTo'](...punto(radio, i));
    h[i ? 'lineTo' : 'moveTo'](...punto(radio - grueso, i));
  }
  f.closePath();
  h.closePath();
  f.holes.push(h);
  return new THREE.ExtrudeGeometry(f, { depth: hondo, bevelEnabled: false });
}

function guildHall(g: THREE.Group): void {
  const oscuro = metal('#131c29', 0.4, 0.85);
  SGX_PILLARS.forEach((p, i) => {
    const a = (-62 + i * 24.8) * (Math.PI / 180);
    const x = Math.sin(a) * 31;
    const z = -Math.cos(a) * 31 + 4;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 3, 6), oscuro);
    base.position.set(x, PISO + 1.5, z);
    const aro = new THREE.Mesh(hexagono(4.7, 0.16, 0.16), luz(p.color));
    aro.rotation.x = -Math.PI / 2;
    aro.position.set(x, PISO + 3, z);
    g.add(base, aro);
  });
  // La corona: dos hexágonos de luz colgados sobre el batey.
  [[17, '#fdcc0d', 13.5], [14.4, '#00ddff', 14.6]].forEach(([r, c, y]) => {
    const aro = new THREE.Mesh(hexagono(r as number, 0.3, 0.3), luz(c as string));
    aro.rotation.x = -Math.PI / 2;
    aro.position.set(0, y as number, -4);
    g.add(aro);
  });
}

function galeria(g: THREE.Group): void {
  const pared = new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.95, side: THREE.DoubleSide });
  // Paneles sueltos, como sala de museo, con su luz por detrás.
  [[-27, -14, 0.75, '#fdcc0d'], [27, -14, -0.75, '#00ddff'], [0, -32, 0, '#fdcc0d']].forEach(([x, z, r, c]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(r ? 17 : 44, 17, 0.8), pared);
    p.position.set(x as number, PISO + 8.5, z as number);
    p.rotation.y = r as number;
    const f = new THREE.Mesh(new THREE.BoxGeometry(r ? 17 : 44, 0.14, 0.9), luz(c as string));
    f.position.set(x as number, PISO + 0.3, z as number);
    f.rotation.y = r as number;
    g.add(p, f);
  });
  const riel = metal('#20262f');
  [-9, 9].forEach((x) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 40), riel);
    t.position.set(x, 13, -8);
    g.add(t);
  });
}

function tunel(g: THREE.Group): void {
  const costilla = metal('#28323f', 0.5, 0.75);
  const concha = new THREE.Mesh(new THREE.CylinderGeometry(25, 25, 150, 6, 1, true), new THREE.MeshStandardMaterial({ color: '#0f151e', roughness: 0.8, metalness: 0.3, side: THREE.BackSide, flatShading: true }));
  concha.rotation.set(Math.PI / 2, 0, 0, 'XYZ');
  concha.position.set(0, 3, -30);
  g.add(concha);
  for (let i = 0; i < 12; i++) {
    const z = 22 - i * 10;
    const c = new THREE.Mesh(hexagono(24.5, 1.5, 1.4), costilla);
    c.position.set(0, 3, z);
    c.rotation.z = Math.PI / 6;
    const l = new THREE.Mesh(hexagono(23, 0.16, 0.3), luz(i % 3 === 0 ? '#fdcc0d' : '#00a8c8', Math.max(0.25, 1 - i * 0.07)));
    l.position.set(0, 3, z + 0.6);
    l.rotation.z = Math.PI / 6;
    g.add(c, l);
  }
  // Las vías del tren y su franja amarilla.
  const via = metal('#6b7787', 0.3, 0.9);
  [-13.5, -11, 11, 13.5].forEach((x) => {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 140), via);
    v.position.set(x, PISO + 0.2, -30);
    g.add(v);
  });
}

function azotea(g: THREE.Group): void {
  const r = createRng(77);
  // Una sola textura de ventanas para toda la ciudad.
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 16; j++) {
      if (r() > 0.42) continue;
      x.fillStyle = ['#ffcf6b', '#ffb03a', '#7fdcff', '#5a4630'][Math.floor(r() * 4)];
      x.fillRect(i * 8 + 2, j * 8 + 2, 4, 4);
    }
  const ventanas = new THREE.CanvasTexture(c);
  ventanas.colorSpace = THREE.SRGBColorSpace;
  ventanas.magFilter = THREE.NearestFilter;
  ventanas.wrapS = ventanas.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ color: '#0d1322', roughness: 0.9, emissive: '#ffffff', emissiveMap: ventanas, emissiveIntensity: 0.75, fog: false });
  mat.addEventListener('dispose', () => ventanas.dispose());
  const caja = new THREE.BoxGeometry(1, 1, 1);
  const N = 84;
  const ciudad = new THREE.InstancedMesh(caja, mat, N);
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const a = (i / N - 0.5) * 3.4 + (r() - 0.5) * 0.05;
    const d = 56 + r() * 62;
    const alto = 9 + r() * r() * 34;
    m.makeScale(6 + r() * 6, alto, 6 + r() * 5).setPosition(Math.sin(a) * d, PISO - 5 + alto / 2, -Math.cos(a) * d);
    ciudad.setMatrixAt(i, m);
  }
  ciudad.frustumCulled = false;
  g.add(ciudad);

  // El techo: antepecho, cisternas azules como las de casa, y la antena.
  const cemento = new THREE.MeshStandardMaterial({ color: '#4a5160', roughness: 0.95 });
  [[0, -21, 74, 0], [-32, 2, 46, Math.PI / 2], [32, 2, 46, Math.PI / 2]].forEach(([px, pz, l, giro]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(l, 2.4, 1), cemento);
    p.position.set(px, PISO + 1.2, pz);
    p.rotation.y = giro;
    g.add(p);
  });
  const azul = new THREE.MeshStandardMaterial({ color: '#1f62b8', roughness: 0.45 });
  const tapa = new THREE.MeshStandardMaterial({ color: '#15407a', roughness: 0.5 });
  [[-24, -13], [-18.6, -15]].forEach(([px, pz]) => {
    const pata = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 4.6), cemento);
    pata.position.set(px, PISO + 1.1, pz);
    const cis = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 5, 28), azul);
    cis.position.set(px, PISO + 4.7, pz);
    const t = new THREE.Mesh(new THREE.SphereGeometry(2.2, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), tapa);
    t.scale.y = 0.35;
    t.position.set(px, PISO + 7.2, pz);
    g.add(pata, cis, t);
    for (let k = 0; k < 4; k++) {
      const aro = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.09, 6, 28), tapa);
      aro.rotation.x = Math.PI / 2;
      aro.position.set(px, PISO + 2.9 + k * 1.2, pz);
      g.add(aro);
    }
  });
}

function hangar(g: THREE.Group): void {
  const titanio = metal('#2b3646', 0.42, 0.85);
  for (let i = 0; i < 6; i++) {
    const z = -14 - i * 13;
    const m = new THREE.Mesh(hexagono(34, 2, 1.8), titanio);
    m.position.set(0, PISO + 12, z);
    const l = new THREE.Mesh(hexagono(31.9, 0.24, 0.4), luz(i % 2 ? '#fdcc0d' : '#00ddff', 1 - i * 0.12));
    l.position.set(0, PISO + 12, z + 1.6);
    g.add(m, l);
  }
  // La pista, con sus luces hasta el fondo.
  const punto = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.16, 1.6), luz('#fdcc0d'), 44);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 22; i++) for (const k of [0, 1]) punto.setMatrixAt(i * 2 + k, m4.makeTranslation(k ? 13 : -13, PISO + 0.1, 14 - i * 5));
  punto.frustumCulled = false;
  g.add(punto);
}
