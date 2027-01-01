/* Lo que se ve detrás de la obra: un escenario del Almacén o uno de nuestros mundos en 360. */
import * as THREE from 'three';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { creaEscenarios } from '../almacen/escenarios/escenario.mjs';
import { CASA } from '../almacen/indice';
import { insiste } from '../insiste';
import type { LightingMood } from '../types/graffiti';

/** Los escenarios del Almacén: cuántas unidades nuestras hay en un metro, y dónde se para la obra. */
const ESCENARIOS = {
  'viejo-san-juan': { k: 3, z: -1 },
  'la-muralla': { k: 3, z: -1 },
  'el-batey': { k: 3, z: -1 },
  'la-playa': { k: 3, z: -1 },
  'el-barrio': { k: 3, z: -1 },
  yucayeque: { k: 3, z: -1 },
  canaveral: { k: 3, z: -1 },
  montana: { k: 3, z: -1 },
} as const;

/**
 * Los mundos nuestros que se caminan por dentro, en una foto 360 tomada con su
 * propio motor (herramientas/foto-360.mjs). `alto`: a qué altura se tomó; `lejos`: hasta dónde
 * llega el piso; `atras`: a cuántos metros de la obra; `gira`: hacia dónde se mira;
 * `luz`: cuánto se aclara la foto, menos lo que ya brilla.
 */
const MUNDOS = {
  guild_hall: { k: 3, alto: 2.4, lejos: 17, atras: 10, gira: Math.PI, sol: [-0.35, 0.8, 0.45], color: [1.35, 1.42, 1.55], luz: 1.9, umbral: 1.3, brillo: 0.5 },
  la_plaza: { k: 3, alto: 2.6, lejos: 17.5, atras: 10, gira: 0, sol: [0.45, 0.62, 0.6], color: [1.25, 1.02, 0.94], luz: 1, umbral: 1.25, brillo: 0.5 },
} as const;
/** El valor de verdad de un punto de la foto es `v² × TOPE`. */
const TOPE = 5;

export type EscenarioId = keyof typeof ESCENARIOS;
export type MundoId = keyof typeof MUNDOS;
export type FondoId = EscenarioId | MundoId;
const esEscenario = (id: string): id is EscenarioId => id in ESCENARIOS;
export const esFondo = (id: string): id is FondoId => id in ESCENARIOS || id in MUNDOS;

/** Lo que cualquiera de los dos le cuenta al motor. */
interface Sitio {
  id: FondoId;
  k: number;
  z: number;
  grupo: THREE.Object3D;
  niebla: THREE.Color;
  /** Hacia dónde va la luz principal, su color, lo que llega de los seis lados, el frente y el borde. */
  va: THREE.Vector3;
  sol: THREE.Vector3;
  amb: THREE.Vector3[];
  frente: THREE.Vector3;
  borde: THREE.Vector3;
  umbral: number;
  brillo: number;
  /** Reflejos para el metal, si los trae. */
  entorno: THREE.Texture | null;
  pon(luz: number, neon: number): void;
  mueve(dt: number, cam: THREE.Camera): void;
  suelta(): void;
}

/** Cuánto alumbra el sitio y cuánto su neón, según la luz que se escoja. */
const LUZ: Record<LightingMood, { luz: number; neon: number }> = { summit: { luz: 1, neon: 1 }, gallery: { luz: 1.35, neon: 0.8 }, night_neon: { luz: 0.42, neon: 1.7 } };

const luma = (v: THREE.Vector3) => v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722;

/** Un punto inválido en un sombreado se riega con el brillo y apaga la pantalla entera: aquí se queda en negro él solo. */
function sana(g: THREE.Object3D): void {
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (!m?.isShaderMaterial) return;
    const f = m.fragmentShader;
    const fin = f.lastIndexOf('}');
    m.fragmentShader = `${f.slice(0, fin)} if (!(o.r + o.g + o.b < 6e4)) o.rgb = vec3(0.); }`;
  });
}

const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

async function traeEscenario(id: EscenarioId, de: ReturnType<typeof creaEscenarios>): Promise<Sitio> {
  const e = await de.trae(id);
  // Sin sus plataformas de pelea: ahí va la obra.
  const p = e.ficha.pisos[0];
  await e.monta({ lugar: id, enredo: 1, semilla: 0, codigo: '', nombre: '', modulos: [], p: [[p.x0, p.x1, p.y, p.y - 1, false]], viste: [{ t: 'piso' }], mueve: [] });
  sana(e.grupo);
  const { u } = e;
  const base = { luz: u.uLuzT.value, mata: u.uMata.value, cielo: u.uCieloT.value, neon: u.uNeon.value };
  const m = e.ficha.mirada;
  const n = u.uNiebla.value;
  return {
    id,
    ...ESCENARIOS[id],
    grupo: e.grupo,
    niebla: new THREE.Color().setRGB(n.x, n.y, n.z, THREE.LinearSRGBColorSpace),
    va: u.uSol.value,
    sol: u.uSolC.value,
    amb: u.uAmb.value,
    frente: v3(m.frente),
    borde: v3(m.borde),
    umbral: m.umbral,
    brillo: 0.25 + m.brillo * 9,
    entorno: null,
    pon(luz, neon) {
      u.uLuzT.value = base.luz * luz;
      u.uMata.value = base.mata * luz;
      u.uCieloT.value = base.cielo * luz;
      u.uNeon.value = base.neon * neon;
    },
    mueve: (dt, cam) => e.mueve(dt, cam),
    suelta: () => e.suelta(),
  };
}

async function traeMundo(id: MundoId, re: THREE.WebGLRenderer, chico: boolean): Promise<Sitio> {
  const M = MUNDOS[id];
  const foto = await new THREE.ImageBitmapLoader().setOptions({ colorSpaceConversion: 'none', imageOrientation: 'flipY' }).loadAsync(`${import.meta.env.BASE_URL}lugares/${id}${chico ? '-2k' : ''}.webp`);
  const mapa = new THREE.Texture(foto);
  mapa.flipY = false;
  mapa.wrapS = THREE.RepeatWrapping;
  mapa.minFilter = THREE.LinearFilter;
  mapa.generateMipmaps = false;
  mapa.needsUpdate = true;
  // La malla de three que acuesta la parte de abajo de una 360 en el piso.
  const hecha = new GroundedSkybox(mapa, M.alto, M.lejos, 96);
  (hecha.material as THREE.Material).dispose();
  const u = { uFoto: { value: mapa }, uLuz: { value: M.luz as number }, uNeon: { value: 1 } };
  const tela = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Lo que brilla (neón, letreros) sigue prendido aunque se baje la luz.
    fragmentShader: `uniform sampler2D uFoto; uniform float uLuz, uNeon; varying vec2 vU;
      void main(){ vec3 c = texture2D(uFoto, vU).rgb; c = c * c * ${TOPE.toFixed(1)}; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * mix(uLuz, uNeon, smoothstep(0.8, 1.6, m)), 1.0); }`,
  });
  const domo = new THREE.Mesh(hecha.geometry, tela);
  domo.position.set(0, M.alto, M.atras);
  domo.rotation.y = M.gira;
  domo.renderOrder = -5;
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
  piso.position.y = 0.01;
  piso.receiveShadow = true;
  const luz = new THREE.DirectionalLight('#ffffff', 1);
  luz.position.copy(v3(M.sol)).multiplyScalar(30);
  luz.castShadow = true;
  luz.shadow.mapSize.setScalar(chico ? 512 : 1024);
  Object.assign(luz.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 60 });
  luz.shadow.radius = 5;
  const grupo = new THREE.Group();
  grupo.add(domo, piso, luz, luz.target);

  // La luz que llega de cada lado sale de la misma foto.
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(foto, 0, 0, 64, 32);
  const q = g.getImageData(0, 0, 64, 32).data;
  const lados = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v3);
  const amb = lados.map(() => new THREE.Vector3());
  const pesos = lados.map(() => 0);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 64; x++) {
      const b = ((y + 0.5) / 32 - 0.5) * Math.PI; // la foto entró volteada
      const a = ((x + 0.5) / 64 - 0.5) * Math.PI * 2 - M.gira;
      const d = new THREE.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
      const i = (y * 64 + x) * 4;
      lados.forEach((l, n) => {
        const w = Math.max(0, d.dot(l)) * Math.cos(b);
        pesos[n] += w;
        amb[n].add(new THREE.Vector3((q[i] / 255) ** 2, (q[i + 1] / 255) ** 2, (q[i + 2] / 255) ** 2).multiplyScalar(w * TOPE * M.luz));
      });
    }
  amb.forEach((v, n) => v.divideScalar(pesos[n]));

  const pm = new THREE.PMREMGenerator(re);
  const aparte = new THREE.Scene();
  const copia = new THREE.Mesh(domo.geometry, tela);
  copia.rotation.y = M.gira;
  aparte.add(copia);
  const entorno = pm.fromScene(aparte, 0.02, 0.1, 200);
  pm.dispose();
  return {
    id,
    k: M.k,
    z: 0,
    grupo,
    niebla: new THREE.Color('#05080f'),
    va: v3(M.sol).normalize().negate(),
    sol: v3(M.color),
    amb,
    frente: new THREE.Vector3(0.35, 0.36, 0.4),
    borde: new THREE.Vector3(0.4, 0.7, 0.9),
    umbral: M.umbral,
    brillo: M.brillo,
    entorno: entorno.texture,
    pon(l, neon) {
      u.uLuz.value = l * M.luz;
      u.uNeon.value = neon;
    },
    mueve: () => undefined,
    suelta() {
      grupo.removeFromParent();
      entorno.dispose();
      mapa.dispose();
      foto.close();
      domo.geometry.dispose();
      tela.dispose();
      piso.geometry.dispose();
      piso.material.dispose();
      luz.dispose();
    },
  };
}

/**
 * El sitio que se ve detrás de la obra: un escenario del Almacén, o uno de
 * nuestros mundos en 360, en metros y sin escalar. La obra vive en otra escala, así que el
 * sitio se dibuja aparte con una cámara gemela: mismo ángulo y misma lente, con
 * las distancias divididas entre `k`. La profundidad sale igual en las dos, y
 * por eso unas cosas tapan a las otras como si fueran una sola escena.
 */
export class Fondo {
  readonly escena = new THREE.Scene();
  readonly camara = new THREE.PerspectiveCamera();
  /** Las luces del sitio, para alumbrar la obra. */
  readonly luces = new THREE.Group();
  private readonly sol = new THREE.DirectionalLight();
  private readonly borde = new THREE.DirectionalLight();
  private readonly frente = new THREE.DirectionalLight();
  private readonly sonda = new THREE.LightProbe();
  private readonly bulto = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  private escenarios: ReturnType<typeof creaEscenarios> | null = null;
  private puesto: Sitio | null = null;
  private pedido: FondoId | null = null;
  private golpe = 0;
  private animo: LightingMood = 'summit';

  constructor(
    private readonly piso: number,
    private readonly chico: boolean,
    private readonly re: THREE.WebGLRenderer,
    private readonly alCambiar: () => void,
    private readonly alFallar: () => void,
  ) {
    this.camara.matrixAutoUpdate = true;
    this.luces.add(this.sol, this.sol.target, this.borde, this.frente, this.sonda);
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.setScalar(chico ? 512 : 1024);
    this.sol.shadow.bias = -0.0005;
    this.sol.shadow.normalBias = 0.03;
    Object.assign(this.sol.shadow.camera, { left: -18, right: 18, top: 16, bottom: -16, near: 1, far: 120 });
    this.bulto.castShadow = true;
    this.bulto.frustumCulled = false;
    this.bulto.matrixAutoUpdate = false;
    this.escena.add(this.bulto);
  }

  get activo(): boolean {
    return this.puesto !== null;
  }
  get id(): FondoId | '' {
    return this.puesto?.id ?? '';
  }
  get actual(): Sitio | null {
    return this.puesto;
  }

  async pon(id: FondoId | null): Promise<void> {
    if (id === this.pedido) return;
    this.pedido = id;
    if (!id) return this.quita();
    try {
      this.escenarios ??= creaEscenarios({ base: `${CASA}/escenarios/`, mat: `${CASA}/mat/`, px: 512, chico: this.chico });
      const s = await insiste(() => (esEscenario(id) ? traeEscenario(id, this.escenarios!) : traeMundo(id, this.re, this.chico)));
      if (this.pedido !== id) return s.suelta();
      this.quita();
      this.puesto = s;
      this.escena.add(s.grupo);
      this.escena.background = s.niebla;
      this.alumbra(this.animo);
      this.alCambiar();
    } catch (err) {
      console.error('No llegó el lugar', id, err);
      if (this.pedido !== id) return;
      this.pedido = null;
      this.quita();
      this.alFallar();
    }
  }

  private quita(): void {
    this.puesto?.suelta();
    this.puesto = null;
  }

  /** La luz del sitio pasa a la obra: el sol o la luna, lo que rebota, el frente y el borde. */
  alumbra(animo: LightingMood): void {
    this.animo = animo;
    const s = this.puesto;
    if (!s) return;
    const { luz, neon } = LUZ[animo];
    s.pon(luz, neon);
    const pinta = (l: THREE.DirectionalLight, c: THREE.Vector3, k: number) => {
      const t = Math.max(c.x, c.y, c.z, 1e-3);
      l.color.setRGB(c.x / t, c.y / t, c.z / t, THREE.LinearSRGBColorSpace);
      l.intensity = t * k;
    };
    pinta(this.sol, s.sol, Math.PI * luz);
    this.sol.position.copy(s.va).multiplyScalar(-50);
    pinta(this.borde, s.borde, 2);
    this.borde.position.set(6, 9, -14);
    pinta(this.frente, s.frente, Math.PI * 0.55);
    this.frente.position.set(-7, 9, 16);
    this.sonda.sh.zero();
    const B: number[] = [];
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((d, i) => {
      THREE.SphericalHarmonics3.getBasisAt(v3(d), B);
      for (let j = 0; j < 9; j++) this.sonda.sh.coefficients[j].addScaledVector(s.amb[i], ((B[j] * 4 * Math.PI) / 6) * (j < 4 ? 1 : 0.6) * luz);
    });
  }

  /** Hacia dónde queda la luz y cuánta hay, para que la pintura se vea del sitio. */
  get paraLaPintura(): { hacia: THREE.Vector3; luz: number } {
    const s = this.puesto!;
    const total = luma(s.sol) * 0.8 + s.amb.reduce((t, a) => t + luma(a), 0) / 6 + luma(s.frente) * 0.5;
    return { hacia: s.va.clone().negate().lerp(new THREE.Vector3(-0.36, 0.46, 0.81), 0.45).normalize(), luz: THREE.MathUtils.clamp(total * LUZ[this.animo].luz, 0.5, 1.15) };
  }

  /** Lo que se pinta deja su sombra en el piso del sitio. */
  ponBulto(g: THREE.BufferGeometry | null): void {
    this.bulto.visible = !!g;
    if (g) this.bulto.geometry = g;
  }

  /** Las luces del sitio dan un golpe cuando empieza un trazo. */
  pulsa(): void {
    this.golpe = 1;
  }

  /** En cada cuadro, con la cámara de la obra ya puesta. `obra` es la matriz de lo que hace sombra. */
  mueve(dt: number, cam: THREE.PerspectiveCamera, obra: THREE.Matrix4): void {
    const s = this.puesto;
    if (!s) return;
    const { k, z } = s;
    const c = this.camara;
    c.position.set(cam.position.x / k, (cam.position.y - this.piso) / k, cam.position.z / k + z);
    c.quaternion.copy(cam.quaternion);
    c.projectionMatrix.copy(cam.projectionMatrix);
    c.projectionMatrix.elements[14] /= k;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.updateMatrixWorld();
    this.bulto.matrix.makeScale(1 / k, 1 / k, 1 / k).setPosition(0, -this.piso / k, z).multiply(obra);
    this.golpe *= Math.exp(-dt * 3.2);
    const { luz, neon } = LUZ[this.animo];
    s.pon(luz, neon * (1 + this.golpe * 0.9));
    s.mueve(dt, c);
  }

  suelta(): void {
    this.pedido = null;
    this.quita();
    (this.bulto.material as THREE.Material).dispose();
    this.sol.dispose();
  }
}
