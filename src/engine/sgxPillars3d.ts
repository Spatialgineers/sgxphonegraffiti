import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { AssetSurfaceFinish, PaintableAssetId } from '../types/graffiti';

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
    glb: '/models/sgx/story.glb',
  },
  {
    id: 'showcase',
    name: 'SGX.Showcase',
    role: 'Showcasers',
    color: '#00DDFF',
    textColor: '#00DDFF',
    fxSecondary: '#32527B',
    covers: 'Presentación 3D y XR de productos y lugares',
    glb: '/models/sgx/showcase.glb',
  },
  {
    id: 'spark',
    name: 'SGX.Spark',
    role: 'Sparkers',
    color: '#B87000',
    textColor: '#E0921B',
    fxSecondary: '#FDCC0D',
    covers: 'Interacción, juego y física',
    glb: '/models/sgx/spark.glb',
  },
  {
    id: 'stage',
    name: 'SGX.Stage',
    role: 'Stagers',
    color: '#FDCC0D',
    textColor: '#FDCC0D',
    fxSecondary: '#00DDFF',
    covers: 'Espectáculo en vivo y virtual, híbridos y cobertura',
    glb: '/models/sgx/stage.glb',
  },
  {
    id: 'system',
    name: 'SGX.System',
    role: 'Systematizers',
    color: '#888888',
    textColor: '#A3A3A3',
    fxSecondary: '#00DDFF',
    covers: 'Apps, kioscos, captura, IA y automatización',
    glb: '/models/sgx/system.glb',
  },
  {
    id: 'synthesize',
    name: 'SGX.Synthesize',
    role: 'Synthesizers',
    color: '#FFFFFF',
    textColor: '#FFFFFF',
    fxSecondary: '#FDCC0D',
    covers: 'Donde todo converge: multi-pilar e I+D',
    glb: '/models/sgx/synthesize.glb',
  },
];

export const SGX_BRAND_MODELS = {
  icon: '/models/sgx/sgx-icon.glb',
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
let sharedObjLoader: OBJLoader | null = null;

function getSgxGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/');
    sharedGltfLoader = new GLTFLoader();
    sharedGltfLoader.setDRACOLoader(draco);
  }
  return sharedGltfLoader;
}

function getSgxObjLoader(): OBJLoader {
  if (!sharedObjLoader) {
    sharedObjLoader = new OBJLoader();
  }
  return sharedObjLoader;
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

export interface Paintable3DAssetInstance {
  object: THREE.Group;
  hitMeshes: THREE.Mesh[];
  bodyMat: THREE.MeshStandardMaterial;
  lineMat: THREE.LineBasicMaterial;
  lineSegments: THREE.LineSegments[];
  setFinish: (finish: AssetSurfaceFinish, accentHex: string) => void;
  setWireframe: (visible: boolean) => void;
  dispose: () => void;
}

function configureSurfaceFinishMaterial(
  bodyMat: THREE.MeshStandardMaterial,
  lineMat: THREE.LineBasicMaterial,
  finish: AssetSurfaceFinish,
  accentHex: string
) {
  const col = new THREE.Color(accentHex || '#FDCC0D');
  lineMat.color.copy(col).multiplyScalar(1.55);

  if (finish === 'clay_primer') {
    bodyMat.color.set('#5a6270');
    bodyMat.roughness = 0.68;
    bodyMat.metalness = 0.14;
    bodyMat.emissive.copy(col);
    bodyMat.emissiveIntensity = 0.06;
  } else if (finish === 'chrome') {
    bodyMat.color.set('#dce4ef').lerp(col, 0.15);
    bodyMat.roughness = 0.14;
    bodyMat.metalness = 0.96;
    bodyMat.emissive.copy(col);
    bodyMat.emissiveIntensity = 0.12;
  } else {
    // Official SGX Guild Hall gunmetal finish
    bodyMat.color.set(0x141c28).lerp(col, 0.14);
    bodyMat.roughness = 0.28;
    bodyMat.metalness = 0.92;
    bodyMat.emissive.copy(col);
    bodyMat.emissiveIntensity = 0.24;
  }
  bodyMat.needsUpdate = true;
}

/**
 * Normalizes any arbitrary 3D object (GLB, GLTF, OBJ, or procedural geometry) to `targetSize` meters,
 * generates distortion-free 1:1 Front/Back Hemispherical Relief UVs so every face (including 90° bevels/sides)
 * is directly paintable with `SprayCanvasEngine`, and attaches a live aerosol + emissive paint overlay mesh.
 */
export function preparePaintable3DAsset(
  rawRoot: THREE.Object3D,
  paintOverlayMat: THREE.Material,
  accentHex: string,
  finish: AssetSurfaceFinish,
  wireframe: boolean,
  targetSize = 9.2,
  neonBloomMat?: THREE.Material
): Paintable3DAssetInstance {
  rawRoot.updateMatrixWorld(true);
  const rawBB = new THREE.Box3().setFromObject(rawRoot);
  const rawSize = rawBB.getSize(new THREE.Vector3());
  const rawCenter = rawBB.getCenter(new THREE.Vector3());
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 1e-3);
  const scale = targetSize / maxDim;

  const bodyMat = new THREE.MeshStandardMaterial();
  const lineMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(accentHex || '#FDCC0D').multiplyScalar(1.55),
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  });
  configureSurfaceFinishMaterial(bodyMat, lineMat, finish, accentHex);

  const holder = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const lineSegments: THREE.LineSegments[] = [];
  const disposables: { dispose: () => void }[] = [bodyMat, lineMat];

  const sourceMeshes: THREE.Mesh[] = [];
  rawRoot.traverse((node) => {
    if ((node as THREE.Mesh).isMesh && (node as THREE.Mesh).geometry) {
      sourceMeshes.push(node as THREE.Mesh);
    }
  });

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (const src of sourceMeshes) {
    const geo = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry.clone();
    geo.applyMatrix4(src.matrixWorld);
    geo.translate(-rawCenter.x, -rawCenter.y, -rawCenter.z);
    geo.scale(scale, scale, scale);
    geo.computeVertexNormals();

    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const vertCount = posAttr.count;
    const uvs = new Float32Array(vertCount * 2);

    for (let i = 0; i < vertCount; i += 3) {
      v0.fromBufferAttribute(posAttr, i);
      v1.fromBufferAttribute(posAttr, i + 1);
      v2.fromBufferAttribute(posAttr, i + 2);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      fn.crossVectors(e1, e2).normalize();

      const isFront = fn.z >= -0.05;
      const sideWeight = Math.max(0, (0.45 - Math.abs(fn.z)) / 0.45);
      const sx = (fn.x >= 0 ? 1 : -1) * 0.34 * sideWeight;
      const sy = (fn.y >= 0 ? 1 : -1) * 0.34 * sideWeight;

      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        const nx = posAttr.getX(idx) / targetSize;
        const ny = posAttr.getY(idx) / targetSize;
        const nz = posAttr.getZ(idx) / targetSize;

        const rx = nx + nz * sx;
        const ry = ny + nz * sy;

        const u = isFront
          ? THREE.MathUtils.clamp(0.25 + rx * 0.42, 0.02, 0.48)
          : THREE.MathUtils.clamp(0.75 - rx * 0.42, 0.52, 0.98);
        const v = THREE.MathUtils.clamp(0.5 + ry * 0.84, 0.04, 0.96);

        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }

    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const baseMesh = new THREE.Mesh(geo, bodyMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;

    const paintMesh = new THREE.Mesh(geo, paintOverlayMat);
    paintMesh.renderOrder = 3;
    paintMesh.raycast = () => undefined;
    baseMesh.add(paintMesh);

    if (neonBloomMat) {
      const neonMesh = new THREE.Mesh(geo, neonBloomMat);
      neonMesh.renderOrder = 4;
      neonMesh.raycast = () => undefined;
      baseMesh.add(neonMesh);
    }

    const eg = new THREE.EdgesGeometry(geo, 28);
    const lines = new THREE.LineSegments(eg, lineMat);
    lines.visible = wireframe;
    lines.raycast = () => undefined;
    baseMesh.add(lines);

    holder.add(baseMesh);
    hitMeshes.push(baseMesh);
    lineSegments.push(lines);
    disposables.push(geo, eg);
  }

  return {
    object: holder,
    hitMeshes,
    bodyMat,
    lineMat,
    lineSegments,
    setFinish: (nextFinish, nextAccentHex) => {
      configureSurfaceFinishMaterial(bodyMat, lineMat, nextFinish, nextAccentHex);
    },
    setWireframe: (visible) => {
      lineSegments.forEach((l) => {
        l.visible = visible;
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Builds a sculptural 3D Aerosol Can model for when the user selects `spray_can` (`LATA 3D`) to paint on! */
function buildProcedural3DSprayCanAsset(): THREE.Group {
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

/** Loads any built-in SGX 3D Pillar or Brand 3D model and prepares it for direct 3D aerosol surface painting. */
export async function loadPaintableBuiltInAsset(
  assetId: Exclude<PaintableAssetId, 'custom_model'>,
  paintOverlayMat: THREE.Material,
  finish: AssetSurfaceFinish,
  wireframe: boolean,
  neonBloomMat?: THREE.Material
): Promise<Paintable3DAssetInstance> {
  if (assetId === 'spray_can') {
    const procCan = buildProcedural3DSprayCanAsset();
    return preparePaintable3DAsset(procCan, paintOverlayMat, '#FDCC0D', finish, wireframe, 9.0, neonBloomMat);
  }

  let url: string;
  let accentHex = '#FDCC0D';
  let targetSize = 9.2;

  if (assetId === 'sgx_icon') {
    url = SGX_BRAND_MODELS.icon;
    accentHex = '#FDCC0D';
    targetSize = 9.0;
  } else {
    const pillar = SGX_PILLARS.find((p) => p.id === assetId) ?? SGX_PILLARS[3];
    url = pillar.glb;
    accentHex = getPillarFinishColor(pillar);
    targetSize = 9.2;
  }

  const gltf = await getSgxGltfLoader().loadAsync(url);
  return preparePaintable3DAsset(gltf.scene, paintOverlayMat, accentHex, finish, wireframe, targetSize, neonBloomMat);
}

/** Parses a user-uploaded `.glb`, `.gltf`, or `.obj` File and prepares it for direct 3D aerosol surface painting. */
export async function loadPaintableCustomAssetFromFile(
  file: File,
  paintOverlayMat: THREE.Material,
  accentHex: string,
  finish: AssetSurfaceFinish,
  wireframe: boolean,
  neonBloomMat?: THREE.Material
): Promise<Paintable3DAssetInstance> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.obj')) {
    const text = await file.text();
    const objRoot = getSgxObjLoader().parse(text);
    return preparePaintable3DAsset(objRoot, paintOverlayMat, accentHex, finish, wireframe, 9.2, neonBloomMat);
  }

  const buffer = await file.arrayBuffer();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    getSgxGltfLoader().parse(buffer, '', (res) => resolve(res), (err) => reject(err));
  });
  return preparePaintable3DAsset(gltf.scene, paintOverlayMat, accentHex, finish, wireframe, 9.2, neonBloomMat);
}
