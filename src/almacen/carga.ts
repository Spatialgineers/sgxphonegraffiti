import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import type { Hit, Superficie } from '../pintura/spray';
import type { AssetSurfaceFinish } from '../types/graffiti';
import { hazAzar, leeAzar } from './azar';
import { CASA, modeloDe } from './indice';

/** Toda pieza cabe en este cubo, sea un coquí de 4 cm o un faro. */
const ALTO = 10.4;
const ANCHO = 13;

export interface PiezaLista {
  objeto: THREE.Group;
  superficie: Superficie;
  /** Todas sus mallas en una, para la sombra. */
  geometria: THREE.BufferGeometry;
  /** Centro y media medida, en el espacio de la tarima. */
  centro: THREE.Vector3;
  medio: THREE.Vector3;
  ponAcabado(acabado: AssetSurfaceFinish, acento: string): void;
  ponLineas(si: boolean, acento: string): void;
  suelta(): void;
}

let gltf: GLTFLoader | null = null;
function lector(): GLTFLoader {
  if (!gltf) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    gltf = new GLTFLoader().setDRACOLoader(draco);
  }
  return gltf;
}

export async function cargaDeAlmacen(id: string): Promise<PiezaLista> {
  const g = leeAzar(id) ? await lector().parseAsync(await hazAzar(id, `${CASA}/moldes/`, lector()), '') : await lector().loadAsync(modeloDe(id));
  return armaPieza(g.scene, g.animations);
}

export async function cargaDeUrl(url: string): Promise<PiezaLista> {
  const g = await lector().loadAsync(url);
  return armaPieza(g.scene, g.animations);
}

export async function cargaDeArchivo(f: File): Promise<PiezaLista> {
  if (/\.obj$/i.test(f.name)) return armaPieza(new OBJLoader().parse(await f.text()));
  const g = await lector().parseAsync(await f.arrayBuffer(), '');
  return armaPieza(g.scene, g.animations);
}

/** Pone cualquier modelo en su sitio: quieto, a escala, parado en la tarima y listo para recibir pintura. */
export function armaPieza(raiz: THREE.Object3D, clips: THREE.AnimationClip[] = []): PiezaLista {
  // La gente trae esqueleto: se queda en una pose y se vuelve estatua, para que la pintura no se despegue.
  if (clips.length) {
    const clip = clips.find((a) => /quiet|idle|parad|espera|repos/i.test(a.name)) ?? clips[0];
    const mixer = new THREE.AnimationMixer(raiz);
    mixer.clipAction(clip).play();
    mixer.update(Math.min(0.4, clip.duration / 2));
  }
  raiz.updateMatrixWorld(true);

  const objeto = new THREE.Group();
  const mallas: THREE.Mesh[] = [];
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const nueva = new THREE.Mesh(estatua(m), m.material);
    nueva.castShadow = nueva.receiveShadow = true;
    mallas.push(nueva);
    objeto.add(nueva);
  });
  if (!mallas.length) throw new Error('El modelo no trae mallas');

  const caja = new THREE.Box3().setFromObject(objeto);
  const t = caja.getSize(new THREE.Vector3());
  const k = Math.min(ALTO / Math.max(t.y, 1e-6), ANCHO / Math.max(t.x, t.z, 1e-6));
  const c = caja.getCenter(new THREE.Vector3());
  // Lo bajito se levanta un poco, para que quede a la altura de los ojos.
  const alza = Math.max(0, (ALTO - t.y * k) * 0.3);
  const m4 = new THREE.Matrix4().makeTranslation(0, alza, 0).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -caja.min.y, -c.z));
  mallas.forEach((m) => m.geometry.applyMatrix4(m4));
  caja.setFromObject(objeto);

  const { superficie, geometria } = armaSuperficie(mallas);
  const originales = mallas.map((m) => m.material);
  let capa: THREE.MeshStandardMaterial | null = null;
  let lineas: THREE.LineSegments[] = [];
  const sueltaLineas = () => {
    lineas.forEach((l) => {
      l.removeFromParent();
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    });
    lineas = [];
  };

  return {
    objeto,
    superficie,
    geometria,
    centro: caja.getCenter(new THREE.Vector3()),
    medio: caja.getSize(new THREE.Vector3()).multiplyScalar(0.5),
    ponAcabado(acabado, acento) {
      capa?.dispose();
      capa = capaDe(acabado, acento);
      mallas.forEach((m, i) => (m.material = capa ?? originales[i]));
    },
    ponLineas(si, acento) {
      sueltaLineas();
      if (!si) return;
      const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(acento).multiplyScalar(1.5), transparent: true, opacity: 0.8 });
      lineas = mallas.map((m) => new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), mat));
      objeto.add(...lineas);
    },
    suelta() {
      sueltaLineas();
      geometria.dispose();
      capa?.dispose();
      mallas.forEach((m) => m.geometry.dispose());
      for (const mat of originales.flat()) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    },
  };
}

/** Una capa sobre la pieza para pintar en limpio. Con «original», sus propios colores. */
function capaDe(acabado: AssetSurfaceFinish, acento: string): THREE.MeshStandardMaterial | null {
  const m = (color: string, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  if (acabado === 'encalado') return m('#cdc8ba', 0.9, 0);
  if (acabado === 'clay_primer') return m('#5a6270', 0.7, 0.1);
  if (acabado === 'chrome') return m('#ccd6e4', 0.16, 1);
  if (acabado === 'sgx_metal') {
    const metal = m('#3a4a62', 0.36, 0.55);
    metal.color.lerp(new THREE.Color(acento), 0.38);
    metal.emissive.set(acento);
    metal.emissiveIntensity = 0.04;
    return metal;
  }
  return null;
}

/** La geometría de una malla en el espacio de la escena, con sus huesos y formas ya aplicados. */
function estatua(m: THREE.Mesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const pos = g.getAttribute('position');
  const p = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(p, i * 3);
  const conHuesos = (m as THREE.SkinnedMesh).isSkinnedMesh || !!m.morphTargetInfluences?.length;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const n = g.getAttribute('normal');
  if (conHuesos || !n) g.computeVertexNormals();
  else {
    const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const nn = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nn, i * 3);
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  }
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  g.morphAttributes = {};
  return g;
}

/** Une todo en una malla de choque con su árbol, para tirar miles de rayos por cuadro. */
function armaSuperficie(mallas: THREE.Mesh[]): { superficie: Superficie; geometria: THREE.BufferGeometry } {
  let nv = 0;
  let ni = 0;
  for (const { geometry: g } of mallas) {
    nv += g.getAttribute('position').count;
    ni += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const P = new Float32Array(nv * 3);
  const I = new Uint32Array(ni);
  let v = 0;
  let k = 0;
  for (const { geometry: g } of mallas) {
    const pos = g.getAttribute('position');
    P.set(pos.array as Float32Array, v * 3);
    if (g.index) for (let i = 0; i < g.index.count; i++) I[k++] = g.index.getX(i) + v;
    else for (let i = 0; i < pos.count; i++) I[k++] = i + v;
    v += pos.count;
  }
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geometria.setIndex(new THREE.BufferAttribute(I, 1));
  return { superficie: superficieDe(geometria), geometria };
}

export function superficieDe(geometria: THREE.BufferGeometry): Superficie {
  const arbol = new MeshBVH(geometria);
  const rayo = new THREE.Ray();
  const hit: Hit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, d: 0 };
  return {
    cast(ox, oy, oz, dx, dy, dz, far = Infinity) {
      rayo.origin.set(ox, oy, oz);
      rayo.direction.set(dx, dy, dz);
      const h = arbol.raycastFirst(rayo, THREE.DoubleSide);
      if (!h || h.distance > far || !h.face) return null;
      const n = h.face.normal;
      // La normal siempre mira a quien pinta: una hoja o una tela se pinta por los dos lados.
      const s = n.x * dx + n.y * dy + n.z * dz > 0 ? -1 : 1;
      hit.x = h.point.x;
      hit.y = h.point.y;
      hit.z = h.point.z;
      hit.nx = n.x * s;
      hit.ny = n.y * s;
      hit.nz = n.z * s;
      hit.d = h.distance;
      return hit;
    },
  };
}
