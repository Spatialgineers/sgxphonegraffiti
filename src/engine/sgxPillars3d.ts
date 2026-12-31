import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export type PillarId = 'story' | 'showcase' | 'spark' | 'stage' | 'system' | 'synthesize';

export interface SgxPillarSpec {
  id: PillarId;
  name: string;
  role: string;
  color: string;     // Official brand color: fills, lights, sculpture
  textColor: string; // Legible on dark backgrounds (#050505 / #05080F)
  fxSecondary: string;
  covers: string;
  glb: string;
}

/**
 * Official Spatialgineers 6 Pillars in strict brand order
 * Source: https://summit.spatialgineers.com/mcp (`sgx-pilares` + `sgx-shaders`)
 * Local GLBs & Draco WASM bundled under /models/sgx/ and /draco/ for zero-CORS, zero-404 loading.
 */
export const SGX_PILLARS: SgxPillarSpec[] = [
  {
    id: 'story',
    name: 'SGX.Story',
    role: 'Storytellers',
    color: '#32527B',
    textColor: '#5F86B4',
    fxSecondary: '#00DDFF',
    covers: 'Narrativa, lore, cultura y patrimonio',
    glb: `${import.meta.env.BASE_URL}models/sgx/story.glb`,
  },
  {
    id: 'showcase',
    name: 'SGX.Showcase',
    role: 'Showcasers',
    color: '#00DDFF',
    textColor: '#00DDFF',
    fxSecondary: '#32527B',
    covers: 'Presentación 3D y XR de productos y lugares',
    glb: `${import.meta.env.BASE_URL}models/sgx/showcase.glb`,
  },
  {
    id: 'spark',
    name: 'SGX.Spark',
    role: 'Sparkers',
    color: '#B87000',
    textColor: '#E0921B',
    fxSecondary: '#FDCC0D',
    covers: 'Interacción, juego y física',
    glb: `${import.meta.env.BASE_URL}models/sgx/spark.glb`,
  },
  {
    id: 'stage',
    name: 'SGX.Stage',
    role: 'Stagers',
    color: '#FDCC0D',
    textColor: '#FDCC0D',
    fxSecondary: '#00DDFF',
    covers: 'Espectáculo en vivo y virtual, híbridos y cobertura',
    glb: `${import.meta.env.BASE_URL}models/sgx/stage.glb`,
  },
  {
    id: 'system',
    name: 'SGX.System',
    role: 'Systematizers',
    color: '#888888',
    textColor: '#A3A3A3',
    fxSecondary: '#00DDFF',
    covers: 'Apps, kioscos, captura, IA y automatización',
    glb: `${import.meta.env.BASE_URL}models/sgx/system.glb`,
  },
  {
    id: 'synthesize',
    name: 'SGX.Synthesize',
    role: 'Synthesizers',
    color: '#FFFFFF',
    textColor: '#FFFFFF',
    fxSecondary: '#FDCC0D',
    covers: 'Donde todo converge: multi-pilar e I+D',
    glb: `${import.meta.env.BASE_URL}models/sgx/synthesize.glb`,
  },
];

export const SGX_BRAND_MODELS = {
  icon: `${import.meta.env.BASE_URL}models/sgx/sgx-icon.glb`,
} as const;

/** Maps any SGX hex color (case-insensitive) to its official PillarSpec, or null if street color. */
export function getPillarByHex(hex: string): SgxPillarSpec | null {
  const norm = hex.trim().toLowerCase();
  return SGX_PILLARS.find((p) => p.color.toLowerCase() === norm) ?? null;
}

/** Returns the GLSL FX color pair [primary, secondary] lifted for dark backgrounds (from `sgx-shaders`). */
export function getPillarFxPair(hex: string): [string, string] {
  const pillar = getPillarByHex(hex);
  if (pillar) {
    return [pillar.id === 'story' || pillar.id === 'system' ? pillar.textColor : pillar.color, pillar.fxSecondary];
  }
  return [hex || '#FDCC0D', '#00DDFF'];
}

/** Light color for 3D Guild Hall finish (Story & System lifted so they read sharply in dark scenes). */
export function getPillarFinishColor(p: SgxPillarSpec): string {
  return p.id === 'story' || p.id === 'system' ? p.textColor : p.color;
}

/**
 * Official Spatialgineers "Guild Hall" 3D finish (`sgx-pilares` skill):
 * Dark gunmetal (#141c28 mixed 12% with pillar accent), metalness 0.92, roughness 0.28,
 * subtle inner emissive glow, and crisp 30° EdgesGeometry lit lines in pillar color × 1.6.
 */
export function applyGuildHallFinish(
  obj: THREE.Object3D,
  accent: THREE.ColorRepresentation,
  glow = 0.3
): {
  bodyMat: THREE.MeshStandardMaterial;
  lineMat: THREE.LineBasicMaterial;
  dispose: () => void;
} {
  const made: { dispose: () => void }[] = [];
  const col = new THREE.Color(accent);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x141c28).lerp(col, 0.12),
    metalness: 0.92,
    roughness: 0.28,
    emissive: col.clone(),
    emissiveIntensity: glow,
  });
  const lineMat = new THREE.LineBasicMaterial({
    color: col.clone().multiplyScalar(1.6),
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  });
  made.push(bodyMat, lineMat);

  const meshes: THREE.Mesh[] = [];
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });

  for (const m of meshes) {
    if (!m.geometry.getAttribute('normal')) {
      m.geometry.computeVertexNormals();
    }
    m.material = bodyMat;
    const eg = new THREE.EdgesGeometry(m.geometry, 30);
    const lines = new THREE.LineSegments(eg, lineMat);
    lines.raycast = () => undefined;
    m.add(lines);
    made.push(eg, m.geometry);
  }

  return {
    bodyMat,
    lineMat,
    dispose: () => made.forEach((x) => x.dispose()),
  };
}

let sharedGltfLoader: GLTFLoader | null = null;

function getSgxGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    sharedGltfLoader = new GLTFLoader();
    sharedGltfLoader.setDRACOLoader(draco);
  }
  return sharedGltfLoader;
}

/** Loads a brand prop GLB (such as the overhead SGX Icon) normalized to `size` meters with Guild Hall finish. */
export async function loadSgxBrandGlb(
  url: string,
  accent: THREE.ColorRepresentation,
  size = 2.0,
  glow = 0.32
): Promise<{
  object: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  lineMat: THREE.LineBasicMaterial;
  dispose: () => void;
}> {
  const gltf = await getSgxGltfLoader().loadAsync(url);
  const obj = gltf.scene;
  const bb = new THREE.Box3().setFromObject(obj);
  const sz = bb.getSize(new THREE.Vector3());
  const c = bb.getCenter(new THREE.Vector3());
  const k = size / Math.max(sz.x, sz.y, sz.z, 1e-3);
  obj.scale.setScalar(k);
  obj.position.set(-c.x * k, -c.y * k, -c.z * k);

  const holder = new THREE.Group();
  holder.add(obj);
  const { bodyMat, lineMat, dispose } = applyGuildHallFinish(obj, accent, glow);
  return { object: holder, bodyMat, lineMat, dispose };
}

/** Builds a sculptural 3D Aerosol Can model for when the user selects `spray_can` (`LATA 3D`) to paint on! */
export function buildProcedural3DSprayCanAsset(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 5.2, 36, 4));
  body.position.y = -0.35;
  g.add(body);

  const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.1, 12, 36));
  bottomRim.rotation.x = Math.PI / 2;
  bottomRim.position.y = -2.95;
  g.add(bottomRim);

  const topRim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.1, 12, 36));
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 2.25;
  g.add(topRim);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.46));
  dome.position.y = 2.15;
  g.add(dome);

  const valveCup = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.3, 24));
  valveCup.position.y = 3.45;
  g.add(valveCup);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.45, 24));
  nozzle.position.y = 3.8;
  g.add(nozzle);

  return g;
}
