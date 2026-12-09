import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAP_SPECS,
  LightingMood,
  PAINTABLE_ASSET_LIST,
  PaintableAssetId,
  RecordedDab,
  SGX_PALETTE,
  SpraySettings,
  StagePreset,
  WallPreset,
} from '../types/graffiti';
import { SprayCanvasEngine } from './sprayCanvasEngine';
import {
  createSgxEnergyDomeMaterial,
  createSgxFloorMaterial,
  createSgxFresnelShellMaterial,
} from './sgxFloorShader';
import {
  getPillarFxPair,
  loadPaintableBuiltInAsset,
  loadPaintableCustomAssetFromFile,
  loadSgxBrandGlb,
  Paintable3DAssetInstance,
  SGX_BRAND_MODELS,
} from './sgxPillars3d';
import { drawSgxSealBadge, SGX_SEAL_HUD_CYAN } from './sgxSealRenderer';
import { computeNeonColorPalette, raycastPhoneToWall, deviceEulerToQuaternion } from './sprayMath';
import {
  createWallTextureSet,
  loadExternalWallTextureSet,
  renderStencilPreviewCanvas,
  WallTextureSet,
} from './wallTextures';
import type { TrackedHandFrame } from '../hooks/useHandTracker';

export interface SceneTelemetry {
  x: number;
  y: number;
  z: number;
  isSpraying: boolean;
  isReplaying: boolean;
  canPressure: number;
  strokeCount: number;
  recordedCount: number;
  canUndo: boolean;
  canRedo: boolean;
  isSoftwareGl: boolean;
}

export interface GraffitiSceneCallbacks {
  onTelemetry?: (t: SceneTelemetry) => void;
  onSprayAudio?: (active: boolean, settings: SpraySettings, pressureMod: number) => void;
  onReplayComplete?: () => void;
}

// Pre-allocated scratch helpers (zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _euler = new THREE.Euler();
const _mouse = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _wallPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _colorTmp = new THREE.Color();

const WALL_W = 28;
const WALL_H = 14;
const PLUME_COUNT = 260;
const MAX_SPATIAL_PARTICLES = 18000;

interface PlumeParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Spatialgineers SGX 3D Graffiti Studio Engine (MAX Edition)
 * - Custom GLSL SGX Energy Floor Shader with radial spray/shake pulses
 * - Architectural PBR Wall + Dual Albedo & Emissive Neon UV paint layers
 * - Overhead Gallery Light Rig + Grounded SGX Paint Crate Props with contact shadows
 * - Wall-Projected Translucent HUD Stencil Preview (supports rotation & custom text tags!)
 * - Composite 8-Part 3D Spray Can + Live Mist Plume + Dynamic Spray-Point Illumination
 * - Cinematic Timelapse Replay Playback + Starter SGX Showcase Mural
 */
export class GraffitiSceneEngine {
  private container: HTMLElement;
  private callbacks: GraffitiSceneCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;

  private sprayEngine: SprayCanvasEngine;
  private wallGroup: THREE.Group;
  private wallMesh: THREE.Mesh;
  private paintOverlayMesh: THREE.Mesh;
  private paintOverlayMat: THREE.MeshStandardMaterial;
  private neonBloomOverlayMesh: THREE.Mesh;
  private neonBloomMat: THREE.MeshBasicMaterial;
  private wallMaterial: THREE.MeshStandardMaterial;
  private studioFloor: THREE.Mesh;
  private shaderFloorMesh: THREE.Mesh;
  private shaderFloorMat: THREE.ShaderMaterial;
  private energyDomeMesh: THREE.Mesh;
  private energyDomeMat: THREE.ShaderMaterial;
  private fresnelShellMat: THREE.ShaderMaterial;
  private stageGroups: Record<StagePreset, THREE.Group>;
  private guildCoreGroup: THREE.Group | null = null;
  private guildDisposables: (() => void)[] = [];

  // 3D Paintable Asset Turntable Stage (6 SGX Pillars + SGX Icon + Spray Can + Custom GLB/OBJ)
  private assetStageGroup: THREE.Group;
  private assetTurntableGroup: THREE.Group;
  private turntableRingMat: THREE.MeshBasicMaterial;
  private turntableBeamMat: THREE.MeshBasicMaterial;
  private paintableAssets: Partial<Record<PaintableAssetId, Paintable3DAssetInstance>> = {};
  private loadingAssets = new Set<PaintableAssetId>();
  private activeAssetId: PaintableAssetId | null = null;
  private activeAssetHitMeshes: THREE.Mesh[] = [];
  private isHittingAsset = false;
  private targetHitUV = new THREE.Vector2(0.25, 0.5);
  private targetHitNormal = new THREE.Vector3(0, 0, 1);
  private secondaryIsHittingAsset = false;
  private secondaryTargetHitUV = new THREE.Vector2(0.25, 0.5);

  private pulseRingIdx = 0;
  private prefersReducedMotion = false;
  private wallTextures: Partial<Record<WallPreset, WallTextureSet>> = {};
  private requestedExternalWalls = new Set<WallPreset>();

  // Lighting Rig references for Mood switching (Gallery / Night Neon / Summit)
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private warmSpot: THREE.PointLight;
  private sprayPointLight: THREE.PointLight;
  private overheadLedMat: THREE.MeshBasicMaterial;

  // Primary Composite 8-part 3D Spray Can
  private canGroup: THREE.Group;
  private canBodyMat: THREE.MeshStandardMaterial;
  private canNozzleMat: THREE.MeshStandardMaterial;
  private canCapRingMat: THREE.MeshStandardMaterial;
  private canShakeTimer = 0;
  private canPressure = 1.0;

  // Secondary 3D Spray Can (2nd AR Hand simultaneous painting!)
  private secondaryCanGroup: THREE.Group;
  private secondaryCanBodyMat: THREE.MeshStandardMaterial;
  private secondaryCanNozzleMat: THREE.MeshStandardMaterial;
  private secondaryCanCapRingMat: THREE.MeshStandardMaterial;
  private secondaryReticleGroup: THREE.Group;
  private secondaryReticleRingMat: THREE.MeshBasicMaterial;
  private secondaryLaserLine: THREE.Line;
  private secondaryLaserMat: THREE.LineBasicMaterial;
  private secondaryActive = false;
  private secondarySpraying = false;
  private secondaryWasSpraying = false;
  private secondaryPressure = 1.0;
  private secondaryTargetHit = new THREE.Vector3(-4, 0, 0);
  private secondarySmoothHit = new THREE.Vector3(-4, 0, 0);
  private secondaryCanPos = new THREE.Vector3(-4, -1.2, 5.5);
  private secondaryTargetQuat = new THREE.Quaternion();

  // 3D Aim Reticle, Laser Guide & Wall-Projected Stencil Ghost
  private reticleGroup: THREE.Group;
  private reticleRingMat: THREE.MeshBasicMaterial;
  private laserLine: THREE.Line;
  private laserMat: THREE.LineBasicMaterial;
  private stencilPreviewCanvas: HTMLCanvasElement;
  private stencilPreviewTex: THREE.CanvasTexture;
  private stencilPreviewMesh: THREE.Mesh;
  private lastStencilSignature = '';

  // Live 3D Aerosol Mist Plume
  private plumePoints: THREE.Points;
  private plumePositions: Float32Array;
  private plumeParticles: PlumeParticle[] = [];
  private plumeMat: THREE.PointsMaterial;
  private spraySpriteTex: THREE.CanvasTexture;

  // 3D Spatial Free-Floating Strokes
  private spatialGroup: THREE.Group;
  private spatialStrokes: THREE.Points[] = [];
  private spatialRedoStrokes: THREE.Points[] = [];
  private activeSpatialPositions: number[] = [];
  private activeSpatialColors: number[] = [];
  private activeSpatialPoints: THREE.Points | null = null;
  private activeSpatialGeo: THREE.BufferGeometry | null = null;

  // Replay State
  private replayQueue: RecordedDab[] = [];
  private replayIndex = 0;
  private replayActive = false;
  private replayAccumulator = 0;

  // Input & Aim State
  private settings: SpraySettings;
  private orbitMode = false;
  private pointerSpraying = false;
  private externalSpraying = false;
  private externalPressure = 1.0;
  private wasSpraying = false;

  private targetHitPos = new THREE.Vector3(0, 0, 0);
  private smoothHitPos = new THREE.Vector3(0, 0, 0);
  private canPos = new THREE.Vector3(0, -1.2, 5.5);
  private targetCanQuat = new THREE.Quaternion();

  private baseImuQuatInv = new THREE.Quaternion();
  private hasImuCalibration = false;

  private targetCamPos = new THREE.Vector3(0, 0.55, 24.4);
  private targetControlsCenter = new THREE.Vector3(0, -0.1, 0);
  private isTransitioningCam = false;
  private resizeObserver: ResizeObserver | null = null;

  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private disposed = false;
  private lastTelemetryTime = 0;

  constructor(container: HTMLElement, initialSettings: SpraySettings, callbacks: GraffitiSceneCallbacks = {}) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090b0f');
    this.scene.fog = new THREE.FogExp2('#090b0f', 0.015);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.1, 240);
    const initialFrame = this.computeIdealCameraFraming(aspect, initialSettings.canvasMode);
    this.targetCamPos.copy(initialFrame.pos);
    this.targetControlsCenter.copy(initialFrame.target);
    this.camera.position.copy(this.targetCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.targetControlsCenter);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxDistance = 96;
    this.controls.minDistance = 6;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.enabled = false;
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this.isTransitioningCam = false;
    });

    // Warm/Cool Architectural 3-Point Lighting + Dynamic Spray Point Light
    this.hemiLight = new THREE.HemisphereLight('#c8dcff', '#1a1510', 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2dc', 2.05);
    this.keyLight.position.set(10, 14, 18);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.left = -20;
      this.keyLight.shadow.camera.right = 20;
      this.keyLight.shadow.camera.top = 14;
      this.keyLight.shadow.camera.bottom = -14;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#00ddff', 0.85);
    this.rimLight.position.set(-14, 8, -10);
    this.scene.add(this.rimLight);

    this.warmSpot = new THREE.PointLight('#fdcc0d', 1.45, 48, 1.5);
    this.warmSpot.position.set(-8, 9, 10);
    this.scene.add(this.warmSpot);

    // Dynamic point light illuminates the wall with your active spray paint color while spraying!
    this.sprayPointLight = new THREE.PointLight(initialSettings.color, 0, 11, 1.6);
    this.sprayPointLight.position.set(0, 0, 2.5);
    this.scene.add(this.sprayPointLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Dual-Layer Aerosol Surface Engine (Albedo + Emissive UV Glow)
    this.sprayEngine = new SprayCanvasEngine(maxAniso);
    this.wallGroup = new THREE.Group();
    this.scene.add(this.wallGroup);

    const initialTex = this.getOrCreateWallTextures(initialSettings.wallPreset, maxAniso);
    this.wallMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: initialTex.albedo,
      bumpMap: initialTex.bump,
      bumpScale: 0.14,
      roughness: initialTex.roughness,
      metalness: initialTex.metalness,
    });

    this.wallMesh = new THREE.Mesh(new THREE.BoxGeometry(WALL_W, WALL_H, 0.8), this.wallMaterial);
    this.wallMesh.position.set(0, 0, -0.4);
    this.wallMesh.receiveShadow = true;
    this.wallGroup.add(this.wallMesh);

    this.paintOverlayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.sprayEngine.texture,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: this.sprayEngine.emissiveTexture,
      emissiveIntensity: 1.55,
      transparent: true,
      roughness: 0.36,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      depthWrite: false,
    });
    this.paintOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), this.paintOverlayMat);
    this.paintOverlayMesh.position.set(0, 0, 0.02);
    this.paintOverlayMesh.renderOrder = 2;
    this.scene.add(this.paintOverlayMesh);

    // Dedicated Additive HDR Neon Bloom Overlay (adds un-tonemapped neon light onto the wall & 3D objects!)
    this.neonBloomMat = new THREE.MeshBasicMaterial({
      map: this.sprayEngine.emissiveTexture,
      color: new THREE.Color(1.45, 1.45, 1.45),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.neonBloomOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), this.neonBloomMat);
    this.neonBloomOverlayMesh.position.set(0, 0, 0.026);
    this.neonBloomOverlayMesh.renderOrder = 4;
    this.scene.add(this.neonBloomOverlayMesh);

    // Architectural Steel Frame + Overhead Gallery Floodlight Rig
    this.overheadLedMat = new THREE.MeshBasicMaterial({ color: '#fff4dc' });
    const frameAndLights = this.buildWallFrameAndLights();
    this.wallGroup.add(frameAndLights);

    // Grounded Architectural Floor + Official SGX GLSL Energy Grid Shader Floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0c0e13',
      roughness: 0.78,
      metalness: 0.28,
    });
    this.studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
    this.studioFloor.rotation.x = -Math.PI / 2;
    this.studioFloor.position.y = -WALL_H / 2 - 0.14;
    this.studioFloor.receiveShadow = true;
    this.scene.add(this.studioFloor);

    this.shaderFloorMat = createSgxFloorMaterial();
    this.shaderFloorMesh = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), this.shaderFloorMat);
    this.shaderFloorMesh.rotation.x = -Math.PI / 2;
    this.shaderFloorMesh.position.y = -WALL_H / 2 - 0.11; // >=0.02 above floor to avoid Z-fighting
    this.scene.add(this.shaderFloorMesh);

    // Official SGX Energy Dome Shader (`DOME_ENERGY_FRAG` from `sgx-shaders`)
    this.energyDomeMat = createSgxEnergyDomeMaterial();
    this.energyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(56, 24, 16), this.energyDomeMat);
    this.energyDomeMesh.renderOrder = -2;
    this.scene.add(this.energyDomeMesh);

    // Fresnel core shell material for Guild Hall SGX Icon
    this.fresnelShellMat = createSgxFresnelShellMaterial();

    // 5 Switchable 3D Studio Stage Environments (default: Official SGX Guild Hall)
    this.stageGroups = {
      guild_hall: this.buildGuildHallStage(),
      gallery: this.buildGroundedSprayCrate(),
      subway_tunnel: this.buildSubwayTunnelStage(),
      rooftop_skyline: this.buildRooftopSkylineStage(),
      sgx_hangar: this.buildSgxHangarStage(),
    };
    Object.entries(this.stageGroups).forEach(([key, grp]) => {
      grp.visible = key === initialSettings.stagePreset;
      this.scene.add(grp);
    });

    // Center-Stage 3D Asset Turntable Rig for direct 3D Sculpture / Pillar / GLB / OBJ Spray Painting
    const turntableBuild = this.buildAssetTurntableRig();
    this.assetStageGroup = turntableBuild.stageGroup;
    this.assetTurntableGroup = turntableBuild.turntableGroup;
    this.turntableRingMat = turntableBuild.ringMat;
    this.turntableBeamMat = turntableBuild.beamMat;
    this.assetStageGroup.visible = initialSettings.canvasMode === 'asset3d';
    this.scene.add(this.assetStageGroup);

    // Primary Composite 8-Part 3D Spray Can
    const canBuild = this.buildCompositeSprayCan();
    this.canGroup = canBuild.group;
    this.canBodyMat = canBuild.bodyMat;
    this.canNozzleMat = canBuild.nozzleMat;
    this.canCapRingMat = canBuild.capRingMat;
    this.scene.add(this.canGroup);

    // Secondary Composite 8-Part 3D Spray Can (visible when 2nd hand detected in AR)
    const secCan = this.buildCompositeSprayCan();
    this.secondaryCanGroup = secCan.group;
    this.secondaryCanBodyMat = secCan.bodyMat;
    this.secondaryCanNozzleMat = secCan.nozzleMat;
    this.secondaryCanCapRingMat = secCan.capRingMat;
    this.secondaryCanGroup.visible = false;
    this.scene.add(this.secondaryCanGroup);

    // Primary 3D Aim Reticle & Laser Guide
    const retBuild = this.buildAimReticle();
    this.reticleGroup = retBuild.group;
    this.reticleRingMat = retBuild.ringMat;
    this.scene.add(this.reticleGroup);

    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.laserMat = new THREE.LineBasicMaterial({
      color: initialSettings.color,
      transparent: true,
      opacity: 0.36,
    });
    this.laserLine = new THREE.Line(laserGeo, this.laserMat);
    this.scene.add(this.laserLine);

    // Secondary 3D Aim Reticle & Laser Guide (2nd Hand AR)
    const secRet = this.buildAimReticle();
    this.secondaryReticleGroup = secRet.group;
    this.secondaryReticleRingMat = secRet.ringMat;
    this.secondaryReticleGroup.visible = false;
    this.scene.add(this.secondaryReticleGroup);

    const secLaserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.secondaryLaserMat = new THREE.LineBasicMaterial({
      color: initialSettings.secondaryColor,
      transparent: true,
      opacity: 0.42,
    });
    this.secondaryLaserLine = new THREE.Line(secLaserGeo, this.secondaryLaserMat);
    this.secondaryLaserLine.visible = false;
    this.scene.add(this.secondaryLaserLine);

    // Wall-Projected Stencil Ghost HUD Preview
    this.stencilPreviewCanvas = document.createElement('canvas');
    this.stencilPreviewCanvas.width = 512;
    this.stencilPreviewCanvas.height = 384;
    this.stencilPreviewTex = new THREE.CanvasTexture(this.stencilPreviewCanvas);
    this.stencilPreviewTex.colorSpace = THREE.SRGBColorSpace;
    const previewMat = new THREE.MeshBasicMaterial({
      map: this.stencilPreviewTex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: 0.9,
    });
    this.stencilPreviewMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.9), previewMat);
    this.stencilPreviewMesh.position.set(0, 0, 0.06);
    this.stencilPreviewMesh.renderOrder = 8;
    this.stencilPreviewMesh.visible = false;
    this.scene.add(this.stencilPreviewMesh);

    // Pooled 3D Aerosol Mist Plume
    this.spraySpriteTex = this.createSpraySpriteTexture();
    this.plumePositions = new Float32Array(PLUME_COUNT * 3);
    for (let i = 0; i < PLUME_COUNT; i++) {
      this.plumeParticles.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 1,
        maxLife: 0.4,
      });
      this.plumePositions[i * 3 + 1] = -100;
    }
    const plumeGeo = new THREE.BufferGeometry();
    plumeGeo.setAttribute('position', new THREE.BufferAttribute(this.plumePositions, 3));
    this.plumeMat = new THREE.PointsMaterial({
      color: initialSettings.color,
      size: 0.68,
      map: this.spraySpriteTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.plumePoints = new THREE.Points(plumeGeo, this.plumeMat);
    this.plumePoints.frustumCulled = false;
    this.scene.add(this.plumePoints);

    // 3D Spatial Free-Floating Strokes Group
    this.spatialGroup = new THREE.Group();
    this.scene.add(this.spatialGroup);

    this.applySettings(initialSettings);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildWallFrameAndLights(): THREE.Group {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#1b1f26',
      roughness: 0.4,
      metalness: 0.85,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#111318',
      roughness: 0.72,
      metalness: 0.35,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#FDCC0D',
      roughness: 0.32,
      metalness: 0.35,
    });

    const beamT = 0.28;
    const beamD = 1.05;
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(WALL_W + beamT * 2, beamT, beamD), steelMat);
    topBeam.position.set(0, WALL_H / 2 + beamT / 2, -0.35);
    g.add(topBeam);

    const botBeam = new THREE.Mesh(new THREE.BoxGeometry(WALL_W + beamT * 2, beamT, beamD), steelMat);
    botBeam.position.set(0, -WALL_H / 2 - beamT / 2, -0.35);
    g.add(botBeam);

    const leftBeam = new THREE.Mesh(new THREE.BoxGeometry(beamT, WALL_H, beamD), steelMat);
    leftBeam.position.set(-WALL_W / 2 - beamT / 2, 0, -0.35);
    g.add(leftBeam);

    const rightBeam = new THREE.Mesh(new THREE.BoxGeometry(beamT, WALL_H, beamD), steelMat);
    rightBeam.position.set(WALL_W / 2 + beamT / 2, 0, -0.35);
    g.add(rightBeam);

    // Top SGX Yellow engineering trim bar
    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(WALL_W * 0.34, 0.08, 0.14), accentMat);
    accentStrip.position.set(0, WALL_H / 2 + beamT + 0.04, 0.16);
    g.add(accentStrip);

    // Dual Overhead Industrial Gallery Floodlight Rigs (composite 3-part fixtures)
    [-8.5, 0, 8.5].forEach((lx) => {
      const rig = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 2.2), steelMat);
      arm.position.set(0, 0.24, 1.05);
      rig.add(arm);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.62), darkMat);
      hood.position.set(0, 0.14, 2.1);
      hood.rotation.x = 0.42;
      rig.add(hood);

      const tube = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.07, 0.28), this.overheadLedMat);
      tube.position.set(0, 0.04, 2.02);
      tube.rotation.x = 0.42;
      rig.add(tube);

      rig.position.set(lx, WALL_H / 2 + beamT, -0.1);
      g.add(rig);
    });

    // Grounded structural plinth feet
    [-WALL_W * 0.38, WALL_W * 0.38].forEach((px) => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.26, 2.4), steelMat);
      foot.position.set(px, -WALL_H / 2 - 0.14, 0.15);
      g.add(foot);
    });

    return g;
  }

  /**
   * Grounded Studio Prop: Industrial Metal Crate holding 6 SGX Pillar Aerosol Cans + Contact Shadow
   */
  private buildGroundedSprayCrate(): THREE.Group {
    const group = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    const crateMat = new THREE.MeshStandardMaterial({
      color: '#1b1f27',
      roughness: 0.65,
      metalness: 0.55,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#32527B',
      roughness: 0.45,
      metalness: 0.7,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e0',
      roughness: 0.18,
      metalness: 0.92,
    });

    const crateW = 2.6;
    const crateH = 0.85;
    const crateD = 1.6;
    const base = new THREE.Mesh(new THREE.BoxGeometry(crateW, crateH, crateD), crateMat);
    base.position.y = crateH / 2;
    group.add(base);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(crateW + 0.08, 0.1, crateD + 0.08), trimMat);
    rim.position.y = crateH + 0.02;
    group.add(rim);

    // 6 SGX Pillar Spray Cans standing inside the crate
    SGX_PALETTE.forEach((sw, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const can = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 1.15, 16),
        new THREE.MeshStandardMaterial({ color: sw.hex, roughness: 0.35, metalness: 0.2 })
      );
      body.position.y = 0.575;
      can.add(body);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.16, 16), chromeMat);
      cap.position.y = 1.22;
      can.add(cap);

      can.position.set((col - 1) * 0.72, 0.15, (row - 0.5) * 0.62);
      group.add(can);
    });

    // Soft radial contact shadow beneath the crate
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);

    group.position.set(WALL_W / 2 - 2.4, floorY, 2.3);
    group.rotation.y = -0.34;
    return group;
  }

  /**
   * Stage 2: Subway Tunnel — vaulted ribbed concrete arches, yellow/black caution curb & fluorescent ceiling tubes
   */
  private buildSubwayTunnelStage(): THREE.Group {
    const group = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.85,
      metalness: 0.18,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#2c3440',
      roughness: 0.42,
      metalness: 0.82,
    });
    const hazardYellow = new THREE.MeshStandardMaterial({
      color: '#FDCC0D',
      roughness: 0.45,
      metalness: 0.12,
    });
    const tubeMat = new THREE.MeshBasicMaterial({ color: '#cceeff' });

    // Flanking industrial steel tunnel columns right next to the wall edges
    [-14.6, 14.6].forEach((x) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, WALL_H + 3.2, 1.8), steelMat);
      col.position.set(x, 0.8, 1.4);
      group.add(col);
    });

    // Overhead concrete tunnel ribs & cold-white subway fluorescent bars clearly visible above the wall
    [1.8, 7.2].forEach((z) => {
      const topRib = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.75, 1.0), concreteMat);
      topRib.position.set(0, WALL_H / 2 + 1.85, z);
      group.add(topRib);

      const tube = new THREE.Mesh(new THREE.BoxGeometry(16, 0.18, 0.28), tubeMat);
      tube.position.set(0, WALL_H / 2 + 1.38, z);
      group.add(tube);
    });

    // Platform hazard safety curb across the front floor
    const curb = new THREE.Mesh(new THREE.BoxGeometry(32, 0.18, 1.3), concreteMat);
    curb.position.set(0, floorY + 0.09, 2.2);
    group.add(curb);

    for (let i = -7; i <= 7; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.2, 0.55), hazardYellow);
      stripe.position.set(i * 2.0, floorY + 0.11, 2.5);
      group.add(stripe);
    }

    return group;
  }

  /**
   * Stage 3: Rooftop Skyline — silhouetted architectural city towers with glowing cyan/amber windows + roof parapet
   */
  private buildRooftopSkylineStage(): THREE.Group {
    const group = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    const towerMat = new THREE.MeshStandardMaterial({
      color: '#0c1220',
      roughness: 0.68,
      metalness: 0.35,
    });
    const parapetMat = new THREE.MeshStandardMaterial({
      color: '#20242e',
      roughness: 0.85,
      metalness: 0.15,
    });
    const cyanWinMat = new THREE.MeshBasicMaterial({ color: '#00DDFF' });
    const goldWinMat = new THREE.MeshBasicMaterial({ color: '#FDCC0D' });

    // Distant skyline towers flanking and rising prominently above the graffiti wall
    const towers: [number, number, number, number, number][] = [
      [-18.5, 22, -7.5, 4.4, 3.6],
      [-13.0, 20.5, -9.5, 4.2, 3.6],
      [-6.5, 22.5, -10.5, 4.5, 4.0],
      [0.5, 24.0, -11.5, 4.8, 4.2],
      [7.2, 21.2, -10.0, 4.4, 3.8],
      [13.8, 23.0, -8.8, 4.6, 3.8],
      [19.2, 21.0, -7.2, 4.4, 3.6],
    ];

    towers.forEach(([tx, th, tz, tw, td], idx) => {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), towerMat);
      bldg.position.set(tx, floorY + th / 2, tz);
      group.add(bldg);

      const winMat = idx % 2 === 0 ? cyanWinMat : goldWinMat;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.82, 0.24, 0.2), winMat);
      crown.position.set(tx, floorY + th - 0.5, tz + td / 2 + 0.08);
      group.add(crown);

      for (let w = 0; w < 3; w++) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.62, 0.22, 0.12), winMat);
        band.position.set(tx, floorY + th - 1.8 - w * 1.4, tz + td / 2 + 0.08);
        group.add(band);
      }
    });

    // Side rooftop concrete parapets + industrial AC unit prop on left floor
    [-15.1, 15.1].forEach((px) => {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 8), parapetMat);
      parapet.position.set(px, floorY + 1.0, 3.2);
      group.add(parapet);
    });

    const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.8, 2.0), parapetMat);
    hvac.position.set(-WALL_W / 2 + 2.4, floorY + 0.9, 2.3);
    group.add(hvac);

    return group;
  }

  /**
   * Stage 4: SGX Summit Hangar — monumental angled titanium SGX pylons with glowing #00DDFF & #FDCC0D strips
   */
  private buildSgxHangarStage(): THREE.Group {
    const group = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#1b2230',
      roughness: 0.35,
      metalness: 0.86,
    });
    const blueAlloyMat = new THREE.MeshStandardMaterial({
      color: '#32527B',
      roughness: 0.4,
      metalness: 0.72,
    });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: '#00DDFF' });
    const yellowGlow = new THREE.MeshBasicMaterial({ color: '#FDCC0D' });

    // Flanking monumental angled pylons visibly framing left & right of the wall
    [-1, 1].forEach((side) => {
      const pylon = new THREE.Group();
      const mainCol = new THREE.Mesh(new THREE.BoxGeometry(1.3, WALL_H + 2.6, 2.0), titaniumMat);
      mainCol.rotation.z = side * 0.08;
      pylon.add(mainCol);

      const stripCyan = new THREE.Mesh(new THREE.BoxGeometry(0.22, WALL_H + 1.6, 0.28), cyanGlow);
      stripCyan.position.set(-side * 0.68, 0, 0.95);
      stripCyan.rotation.z = side * 0.08;
      pylon.add(stripCyan);

      const trimBar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 2.4), blueAlloyMat);
      trimBar.position.set(0, -WALL_H / 2 - 0.9, 0);
      pylon.add(trimBar);

      pylon.position.set(side * (WALL_W / 2 + 1.25), 0.5, 0.85);
      group.add(pylon);

      // Glowing yellow runway strips leading into the wall on the floor
      const runway = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 10), yellowGlow);
      runway.position.set(side * (WALL_W / 2 - 2.6), floorY + 0.06, 5.2);
      group.add(runway);
    });

    // Overhead SGX gantry truss clearly visible above wall top
    const gantry = new THREE.Mesh(new THREE.BoxGeometry(WALL_W + 4.4, 0.65, 1.5), titaniumMat);
    gantry.position.set(0, WALL_H / 2 + 1.6, 1.1);
    group.add(gantry);

    const gantryLight = new THREE.Mesh(new THREE.BoxGeometry(WALL_W * 0.84, 0.16, 0.25), cyanGlow);
    gantryLight.position.set(0, WALL_H / 2 + 1.22, 1.6);
    group.add(gantryLight);

    return group;
  }

  /**
   * Stage 5 (Signature): Official Spatialgineers SGX Guild Hall
   * - 6 Official Draco GLB Pillar Sculptures with Guild Hall metallic edge-lit finish (`sgx-pilares`)
   * - Overhead Official SGX Icon 3D GLB enclosed in Fresnel holographic plasma shell (`sgx-shaders`)
   * - Patrolling Official Apex Drone 3D GLB + hexagonal pedestal stanchions flanking the mural wall
   */
  private buildGuildHallStage(): THREE.Group {
    const group = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    // Overhead Central SGX Core Rig: Official SGX Icon 3D GLB inside Fresnel Energy Shell
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, WALL_H / 2 + 1.55, 1.15);
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 2), this.fresnelShellMat);
    coreGroup.add(shell);
    group.add(coreGroup);
    this.guildCoreGroup = coreGroup;

    void loadSgxBrandGlb(SGX_BRAND_MODELS.icon, '#FDCC0D', 1.48, 0.38)
      .then((loaded) => {
        if (this.disposed) {
          loaded.dispose();
          return;
        }
        coreGroup.add(loaded.object);
        this.guildDisposables.push(loaded.dispose);
      })
      .catch(() => undefined);

    // Grounded floor energy conduit rails framing the Guild Hall entrance
    const yellowGlow = new THREE.MeshBasicMaterial({ color: '#FDCC0D' });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: '#00DDFF' });
    [-1, 1].forEach((side) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 9.5), side < 0 ? cyanGlow : yellowGlow);
      rail.position.set(side * (WALL_W / 2 - 1.5), floorY + 0.05, 5.1);
      group.add(rail);
    });

    return group;
  }

  /**
   * Builds the Center-Stage 3D Turntable Pedestal for painting 3D Pillars & any 3D Asset (`canvasMode === 'asset3d'`).
   */
  private buildAssetTurntableRig(): {
    stageGroup: THREE.Group;
    turntableGroup: THREE.Group;
    ringMat: THREE.MeshBasicMaterial;
    beamMat: THREE.MeshBasicMaterial;
  } {
    const stageGroup = new THREE.Group();
    const floorY = -WALL_H / 2 - 0.14;

    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#121822',
      roughness: 0.32,
      metalness: 0.88,
    });
    const darkPlinthMat = new THREE.MeshStandardMaterial({
      color: '#0c1017',
      roughness: 0.48,
      metalness: 0.72,
    });

    // Tiered Hexagonal Studio Turntable Plinth at center stage
    const lowerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.5, 0.55, 6), darkPlinthMat);
    lowerPlinth.position.set(0, floorY + 0.28, 0);
    lowerPlinth.receiveShadow = true;
    stageGroup.add(lowerPlinth);

    const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 0.5, 36), gunmetalMat);
    upperPlinth.position.set(0, floorY + 0.8, 0);
    upperPlinth.receiveShadow = true;
    stageGroup.add(upperPlinth);

    const ringMat = new THREE.MeshBasicMaterial({ color: '#FDCC0D' });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.065, 10, 48), ringMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(0, floorY + 1.06, 0);
    stageGroup.add(outerRing);

    const innerCyanRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.04, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#00DDFF' })
    );
    innerCyanRing.rotation.x = Math.PI / 2;
    innerCyanRing.position.set(0, floorY + 1.07, 0);
    stageGroup.add(innerCyanRing);

    const beamMat = new THREE.MeshBasicMaterial({
      color: '#FDCC0D',
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const holoColumn = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.4, 2.2, 6, 1, true), beamMat);
    holoColumn.position.set(0, floorY + 2.1, 0);
    stageGroup.add(holoColumn);

    const turntableGroup = new THREE.Group();
    turntableGroup.position.set(0, -0.35, 0);
    stageGroup.add(turntableGroup);

    return { stageGroup, turntableGroup, ringMat, beamMat };
  }

  private ensurePaintableAssetLoaded(assetId: PaintableAssetId) {
    const spec = PAINTABLE_ASSET_LIST.find((a) => a.id === assetId);
    const accentHex = spec?.accentHex ?? this.settings.color;
    this.turntableRingMat.color.set(accentHex);
    this.turntableBeamMat.color.set(accentHex);

    const existing = this.paintableAssets[assetId];
    if (existing) {
      existing.setFinish(this.settings.assetFinish, accentHex);
      existing.setWireframe(this.settings.assetWireframe);
      if (this.activeAssetId !== assetId) {
        this.attachPaintableAssetToTurntable(assetId, existing);
      }
      return;
    }

    if (assetId === 'custom_model') {
      // If user hasn't uploaded a custom model yet, fall back to stage pillar until upload completes
      if (!this.paintableAssets.custom_model) {
        this.ensurePaintableAssetLoaded('stage');
      }
      return;
    }

    if (this.loadingAssets.has(assetId)) return;
    this.loadingAssets.add(assetId);

    void loadPaintableBuiltInAsset(
      assetId,
      this.paintOverlayMat,
      this.settings.assetFinish,
      this.settings.assetWireframe,
      this.neonBloomMat
    )
      .then((instance) => {
        this.loadingAssets.delete(assetId);
        if (this.disposed) {
          instance.dispose();
          return;
        }
        this.paintableAssets[assetId] = instance;
        if (this.settings.assetId === assetId || this.activeAssetId === null) {
          this.attachPaintableAssetToTurntable(assetId, instance);
        }
      })
      .catch(() => {
        this.loadingAssets.delete(assetId);
      });
  }

  private attachPaintableAssetToTurntable(assetId: PaintableAssetId, instance: Paintable3DAssetInstance) {
    this.assetTurntableGroup.clear();
    this.assetTurntableGroup.add(instance.object);
    this.activeAssetId = assetId;
    this.activeAssetHitMeshes = instance.hitMeshes;
    this.assetTurntableGroup.updateMatrixWorld(true);
  }

  /**
   * Public method allowing the user to upload any `.glb`, `.gltf`, or `.obj` 3D file from disk
   * and immediately spray-paint on its 3D surface on the studio turntable!
   */
  public async loadCustomAssetFile(file: File): Promise<string> {
    const instance = await loadPaintableCustomAssetFromFile(
      file,
      this.paintOverlayMat,
      this.settings.color,
      this.settings.assetFinish,
      this.settings.assetWireframe,
      this.neonBloomMat
    );
    if (this.disposed) {
      instance.dispose();
      return file.name;
    }
    if (this.paintableAssets.custom_model) {
      this.paintableAssets.custom_model.dispose();
    }
    this.paintableAssets.custom_model = instance;
    this.attachPaintableAssetToTurntable('custom_model', instance);
    this.triggerFloorPulse('#00DDFF');
    return file.name;
  }

  private buildCompositeSprayCan() {
    const group = new THREE.Group();

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e0',
      roughness: 0.18,
      metalness: 0.92,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#181a1f',
      roughness: 0.45,
      metalness: 0.65,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.settings.color,
      roughness: 0.34,
      metalness: 0.22,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      color: '#111216',
      roughness: 0.68,
      metalness: 0.08,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#FDCC0D',
      roughness: 0.32,
      metalness: 0.15,
    });
    const nozzleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.55,
      metalness: 0.05,
    });
    const capRingMat = new THREE.MeshStandardMaterial({
      color: '#FF2A4B',
      roughness: 0.4,
      metalness: 0.1,
    });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.85, 24), bodyMat);
    group.add(body);

    const labelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.426, 0.426, 0.72, 24, 1, true), labelMat);
    labelBand.position.y = -0.05;
    group.add(labelBand);

    const sgxStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.429, 0.429, 0.11, 24, 1, true), stripeMat);
    sgxStripe.position.y = 0.24;
    group.add(sgxStripe);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      chromeMat
    );
    dome.position.y = 0.92;
    dome.scale.set(1, 0.58, 1);
    group.add(dome);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.12, 20), chromeMat);
    collar.position.y = 1.18;
    group.add(collar);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12), darkMetalMat);
    stem.position.y = 1.28;
    group.add(stem);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.2, 18), nozzleMat);
    cap.position.y = 1.38;
    group.add(cap);

    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), capRingMat);
    dot.rotation.x = Math.PI / 2;
    dot.position.set(0, 1.39, -0.14);
    group.add(dot);

    const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.03, 10, 24), chromeMat);
    bottomRim.rotation.x = Math.PI / 2;
    bottomRim.position.y = -0.92;
    group.add(bottomRim);

    group.scale.setScalar(0.85);
    return { group, bodyMat, nozzleMat, capRingMat };
  }

  private buildAimReticle() {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.settings.color,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });

    const outer = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.37, 32), ringMat);
    group.add(outer);

    const centerDot = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), ringMat);
    group.add(centerDot);

    const tickMat = new THREE.MeshBasicMaterial({ color: '#FDCC0D', transparent: true, opacity: 0.9, depthTest: false });
    const ticks: [number, number, number, number][] = [
      [0, 0.52, 0.04, 0.22],
      [0, -0.52, 0.04, 0.22],
      [0.52, 0, 0.22, 0.04],
      [-0.52, 0, 0.22, 0.04],
    ];
    ticks.forEach(([x, y, w, h]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tickMat);
      m.position.set(x, y, 0.01);
      group.add(m);
    });

    group.position.set(0, 0, 0.08);
    group.renderOrder = 10;
    return { group, ringMat };
  }

  private createSpraySpriteTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private getOrCreateWallTextures(preset: WallPreset, maxAniso: number): WallTextureSet {
    const key: WallPreset = preset === 'ar_live' ? 'sgx_circuit' : preset;
    if (!this.wallTextures[key]) {
      this.wallTextures[key] = createWallTextureSet(key, maxAniso);
    }

    if (!this.requestedExternalWalls.has(key)) {
      this.requestedExternalWalls.add(key);
      loadExternalWallTextureSet(key, maxAniso, (loaded) => {
        if (this.disposed) return;
        const prev = this.wallTextures[key];
        this.wallTextures[key] = loaded;
        if (this.settings.wallPreset === key) {
          this.applyWallTextureSet(loaded);
        }
        if (prev) {
          prev.albedo.dispose();
          prev.bump?.dispose();
          prev.normal?.dispose();
          prev.roughnessMap?.dispose();
        }
      });
    }

    return this.wallTextures[key]!;
  }

  private applyWallTextureSet(tex: WallTextureSet) {
    this.wallMaterial.color.set(tex.tintHex || '#ffffff');
    this.wallMaterial.map = tex.albedo;
    this.wallMaterial.normalMap = tex.normal;
    this.wallMaterial.normalScale.set(0.85, 0.85);
    this.wallMaterial.bumpMap = tex.normal ? null : tex.bump;
    this.wallMaterial.bumpScale = tex.normal ? 0 : 0.16;
    this.wallMaterial.roughnessMap = tex.roughnessMap;
    this.wallMaterial.roughness = tex.roughness;
    this.wallMaterial.metalness = tex.metalness;
    this.wallMaterial.needsUpdate = true;
  }

  private applyLightingMood(mood: LightingMood, isAR: boolean) {
    const isNeonCap = this.settings.capType === 'neon_uv';
    if (mood === 'night_neon') {
      this.hemiLight.intensity = 0.22;
      this.hemiLight.color.set('#3b4eff');
      this.keyLight.intensity = 0.35;
      this.keyLight.color.set('#7a8cff');
      this.rimLight.intensity = 1.5;
      this.rimLight.color.set('#00ddff');
      this.warmSpot.intensity = 0.35;
      this.overheadLedMat.color.set('#5a3dff');
      this.paintOverlayMat.emissiveIntensity = 2.65;
      this.neonBloomMat.color.setScalar(2.15);
      this.shaderFloorMat.uniforms.uNightFactor.value = 1.0;
      if (!isAR) {
        const bg = '#04050a';
        this.scene.background = new THREE.Color(bg);
        this.scene.fog = new THREE.FogExp2(bg, 0.018);
        this.renderer.setClearColor(bg, 1);
      }
    } else if (mood === 'summit') {
      this.hemiLight.intensity = isNeonCap ? 0.44 : 0.55;
      this.hemiLight.color.set('#9ec5ff');
      this.keyLight.intensity = isNeonCap ? 1.02 : 1.35;
      this.keyLight.color.set('#ffe49e');
      this.rimLight.intensity = 1.35;
      this.rimLight.color.set('#00ddff');
      this.warmSpot.intensity = isNeonCap ? 1.65 : 2.2;
      this.overheadLedMat.color.set(isNeonCap ? '#00DDFF' : '#FDCC0D');
      this.paintOverlayMat.emissiveIntensity = 1.95;
      this.neonBloomMat.color.setScalar(1.65);
      this.shaderFloorMat.uniforms.uNightFactor.value = isNeonCap ? 0.65 : 0.45;
      if (!isAR) {
        const bg = '#05080f';
        this.scene.background = new THREE.Color(bg);
        this.scene.fog = new THREE.FogExp2(bg, 0.015);
        this.renderer.setClearColor(bg, 1);
      }
    } else {
      // Gallery daylight (subtly dims floodlights when NEÓN UV cap is active so the neon bloom pops immediately!)
      this.hemiLight.intensity = isNeonCap ? 0.56 : 0.78;
      this.hemiLight.color.set(isNeonCap ? '#8fb8ff' : '#c8dcff');
      this.keyLight.intensity = isNeonCap ? 1.38 : 2.05;
      this.keyLight.color.set('#fff2dc');
      this.rimLight.intensity = isNeonCap ? 1.15 : 0.85;
      this.rimLight.color.set('#00ddff');
      this.warmSpot.intensity = isNeonCap ? 0.95 : 1.45;
      this.overheadLedMat.color.set(isNeonCap ? '#00DDFF' : '#fff4dc');
      this.paintOverlayMat.emissiveIntensity = isNeonCap ? 1.95 : 1.55;
      this.neonBloomMat.color.setScalar(isNeonCap ? 1.72 : 1.42);
      this.shaderFloorMat.uniforms.uNightFactor.value = isNeonCap ? 0.42 : 0.0;
      if (!isAR) {
        const isDarkStage =
          this.settings.stagePreset === 'guild_hall' ||
          this.settings.stagePreset === 'rooftop_skyline' ||
          this.settings.stagePreset === 'sgx_hangar' ||
          this.settings.wallPreset === 'sgx_circuit' ||
          this.settings.wallPreset === 'sgx_holodeck' ||
          this.settings.wallPreset === 'sgx_energy_net';
        const bg = isDarkStage ? '#05080f' : '#090b0f';
        this.scene.background = new THREE.Color(bg);
        this.scene.fog = new THREE.FogExp2(bg, 0.014);
        this.renderer.setClearColor(bg, 1);
      }
    }
  }

  // ==========================================
  // PUBLIC API FOR REACT CONTROLS & DEVICES
  // ==========================================

  public getCurrentWallUV(): { u: number; v: number } {
    if (this.settings.canvasMode === 'asset3d') {
      if (this.isHittingAsset) {
        return {
          u: THREE.MathUtils.clamp(this.targetHitUV.x, 0.03, 0.97),
          v: THREE.MathUtils.clamp(this.targetHitUV.y, 0.05, 0.95),
        };
      }
      return this.getDefaultStencilCenterUV();
    }
    return {
      u: THREE.MathUtils.clamp((this.smoothHitPos.x + WALL_W / 2) / WALL_W, 0.05, 0.95),
      v: THREE.MathUtils.clamp((this.smoothHitPos.y + WALL_H / 2) / WALL_H, 0.05, 0.95),
    };
  }

  public getDefaultStencilCenterUV(): { u: number; v: number } {
    if (this.settings.canvasMode === 'asset3d') {
      const isFront = Math.cos(THREE.MathUtils.degToRad(this.settings.assetRotationY)) >= 0;
      return { u: isFront ? 0.25 : 0.75, v: 0.5 };
    }
    return { u: 0.5, v: 0.5 };
  }

  public applySettings(next: SpraySettings) {
    const wallChanged = next.wallPreset !== this.settings.wallPreset;
    const stageChanged = next.stagePreset !== this.settings.stagePreset;
    const moodChanged = next.lightingMood !== this.settings.lightingMood;
    const modeChanged = next.canvasMode !== this.settings.canvasMode;
    const capChanged = next.capType !== this.settings.capType;
    this.settings = { ...next };

    this.canBodyMat.color.set(next.color);
    const spec = CAP_SPECS[next.capType];
    this.canNozzleMat.color.set(spec.nozzleColor);
    this.canCapRingMat.color.set(spec.ringColor);

    const secColor = next.dualHandDifferentColor ? next.secondaryColor : next.color;
    this.secondaryCanBodyMat.color.set(secColor);
    this.secondaryCanNozzleMat.color.set(spec.nozzleColor);
    this.secondaryCanCapRingMat.color.set(spec.ringColor);
    this.secondaryReticleRingMat.color.set(secColor);
    this.secondaryLaserMat.color.set(secColor);

    this.reticleRingMat.color.set(next.color);
    this.laserMat.color.set(next.color);
    this.plumeMat.color.set(next.color);
    this.sprayPointLight.color.set(next.color);

    // Sync SGX Energy Dome & Fresnel Core Shell to active pillar color
    const [fxA, fxB] = getPillarFxPair(next.color);
    this.energyDomeMat.uniforms.uColorA.value.set(fxA);
    this.energyDomeMat.uniforms.uColorB.value.set(fxB);
    this.fresnelShellMat.uniforms.uColorA.value.set(fxA);
    this.fresnelShellMat.uniforms.uColorB.value.set(fxB);
    this.shaderFloorMat.uniforms.uAccentColor.value.set(fxA);

    // Sync 3D Paintable Asset Turntable state
    const isAsset3d = next.canvasMode === 'asset3d';
    this.assetStageGroup.visible = isAsset3d;
    if (isAsset3d) {
      this.ensurePaintableAssetLoaded(next.assetId);
      if (!next.assetAutoRotate) {
        this.assetTurntableGroup.rotation.y = THREE.MathUtils.degToRad(next.assetRotationY);
      }
    }

    // Update Wall/Asset-Projected Stencil Ghost Preview (shows locked yellow frame when pinned!)
    const stencilSig = `${next.stencil}|${next.customTagText}|${next.stencilLocked ? '1' : '0'}`;
    if (stencilSig !== this.lastStencilSignature) {
      this.lastStencilSignature = stencilSig;
      renderStencilPreviewCanvas(
        this.stencilPreviewCanvas,
        next.stencil,
        next.customTagText,
        next.stencilLocked
      );
      this.stencilPreviewTex.needsUpdate = true;
    }
    this.stencilPreviewMesh.visible =
      next.stencil !== 'none' && (next.canvasMode === 'wall' || next.canvasMode === 'asset3d');
    const previewScale = (next.stencilScale || 1.0) * (0.65 + next.size * 0.45) * (isAsset3d ? 0.72 : 1.0);
    this.stencilPreviewMesh.scale.setScalar(previewScale);
    this.stencilPreviewMesh.rotation.z = -(next.stencilAngle * Math.PI) / 180;
    if (next.stencilLocked) {
      if (isAsset3d) {
        const localU = next.stencilAnchorU < 0.5 ? next.stencilAnchorU - 0.25 : 0.75 - next.stencilAnchorU;
        this.stencilPreviewMesh.position.set(
          (localU / 0.42) * 8.2,
          (next.stencilAnchorV - 0.5) * 8.2 - 0.35,
          1.45
        );
      } else {
        this.stencilPreviewMesh.position.set(
          (next.stencilAnchorU - 0.5) * WALL_W,
          (next.stencilAnchorV - 0.5) * WALL_H,
          0.06
        );
      }
    }

    const isAR = next.wallPreset === 'ar_live';
    this.energyDomeMesh.visible = !isAR;
    this.energyDomeMat.uniforms.uIntensity.value =
      next.stagePreset === 'guild_hall'
        ? next.lightingMood === 'night_neon'
          ? 0.65
          : 0.46
        : next.lightingMood === 'night_neon'
        ? 0.42
        : 0.24;

    if (stageChanged || wallChanged || modeChanged || isAR) {
      Object.entries(this.stageGroups).forEach(([key, grp]) => {
        grp.visible = !isAR && key === next.stagePreset;
      });
    }

    this.wallGroup.visible = !isAR && !isAsset3d;
    this.paintOverlayMesh.visible = !isAsset3d;
    this.neonBloomOverlayMesh.visible = !isAsset3d;
    this.studioFloor.visible = !isAR;
    this.shaderFloorMesh.visible = !isAR;

    if (wallChanged || modeChanged || isAR) {
      if (isAR) {
        this.scene.background = null;
        this.scene.fog = null;
        this.renderer.setClearColor(0x000000, 0);
      } else {
        const tex = this.getOrCreateWallTextures(next.wallPreset, this.renderer.capabilities.getMaxAnisotropy());
        this.applyWallTextureSet(tex);
      }
    }

    if (wallChanged || stageChanged || moodChanged || modeChanged || capChanged) {
      this.applyLightingMood(next.lightingMood, isAR);
    }

    if (modeChanged && !this.orbitMode) {
      this.syncCameraToViewport(false);
    }
  }

  private computeIdealCameraFraming(
    aspect: number,
    canvasMode: SpraySettings['canvasMode']
  ): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const safeAspect = Math.max(0.38, aspect || 1.6);
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad((this.camera?.fov ?? 44) * 0.5));
    const isPortrait = safeAspect < 0.9;

    if (canvasMode === 'asset3d') {
      const zV = isPortrait ? 22.0 : 20.5;
      const zH = 7.2 / (tanHalfV * safeAspect);
      const z = THREE.MathUtils.clamp(Math.max(zV, zH), 19.0, 44.0);
      const y = isPortrait ? 0.3 : 0.45;
      const targetY = isPortrait ? -1.1 : -0.35;
      return {
        pos: new THREE.Vector3(0, y, z),
        target: new THREE.Vector3(0, targetY, 0),
      };
    }

    // Flat wall (28m x 14m) + spatial3d: fit full width cleanly across desktop, tablet, and mobile
    const zV = 24.4;
    const zH = (WALL_W * 0.5 + 1.2) / (tanHalfV * safeAspect);
    const z = THREE.MathUtils.clamp(Math.max(zV, zH), 24.4, 84.0);
    const y = isPortrait ? 0.2 : 0.55;
    const targetY = isPortrait ? -1.35 : -0.1;
    return {
      pos: new THREE.Vector3(0, y, z),
      target: new THREE.Vector3(0, targetY, 0),
    };
  }

  private syncCameraToViewport(immediate: boolean) {
    const frame = this.computeIdealCameraFraming(this.camera.aspect, this.settings.canvasMode);
    this.targetCamPos.copy(frame.pos);
    this.targetControlsCenter.copy(frame.target);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = Math.min(0.015, 0.36 / Math.max(24, frame.pos.z));
    }
    if (immediate) {
      this.camera.position.copy(frame.pos);
      this.controls.target.copy(frame.target);
      this.controls.update();
      this.isTransitioningCam = false;
    } else {
      this.isTransitioningCam = true;
    }
  }

  public setOrbitMode(enabled: boolean) {
    this.orbitMode = enabled;
    this.controls.enabled = enabled;
    if (!enabled) {
      this.syncCameraToViewport(false);
    }
  }

  public resetCamera() {
    this.syncCameraToViewport(false);
  }

  public triggerShakeEffect() {
    this.canShakeTimer = 0.55;
    this.canPressure = 1.0;
    this.triggerFloorPulse('#FDCC0D');
    this.emitTelemetry(true);
  }

  public triggerFloorPulse(hexColor: string) {
    const times = this.shaderFloorMat.uniforms.uPulseTimes.value as number[];
    const colors = this.shaderFloorMat.uniforms.uPulseColors.value as THREE.Color[];
    const idx = this.pulseRingIdx % 4;
    times[idx] = this.elapsedTime;
    colors[idx].set(hexColor);
    this.pulseRingIdx = (this.pulseRingIdx + 1) % 4;
  }

  public calibrateImu(alpha: number, beta: number, gamma: number) {
    this.baseImuQuatInv.copy(deviceEulerToQuaternion(alpha, beta, gamma)).invert();
    this.hasImuCalibration = true;
    this.triggerFloorPulse('#00DDFF');
  }

  public updateFromPhoneImu(
    alpha: number,
    beta: number,
    gamma: number,
    isSpraying: boolean,
    pressureMod = 1.0
  ) {
    if (!this.hasImuCalibration) {
      this.baseImuQuatInv.copy(deviceEulerToQuaternion(alpha, beta, gamma)).invert();
      this.hasImuCalibration = true;
    }

    const res = raycastPhoneToWall(
      alpha,
      beta,
      gamma,
      this.baseImuQuatInv,
      this.settings.wallDistance,
      WALL_W,
      WALL_H
    );

    if (res) {
      this.targetCanQuat.copy(res.quaternion);
      const z =
        this.settings.canvasMode === 'spatial3d'
          ? THREE.MathUtils.mapLinear(this.settings.wallDistance, 8, 42, 4.5, -2.5)
          : 0;
      this.targetHitPos.set(res.x, res.y, z);
    }

    this.externalSpraying = isSpraying;
    this.externalPressure = pressureMod;
  }

  public updateFromHands(hands: TrackedHandFrame[]) {
    const h0 = hands[0];
    const h1 = hands[1];

    if (h0 && h0.detected) {
      const wx = (h0.nx - 0.5) * WALL_W;
      const wy = (0.5 - h0.ny) * WALL_H;
      const wz =
        this.settings.canvasMode === 'spatial3d'
          ? THREE.MathUtils.mapLinear(h0.nz, 0.05, 0.35, -1.5, 5.0)
          : 0;
      this.targetHitPos.set(
        THREE.MathUtils.clamp(wx, -WALL_W / 2 + 0.2, WALL_W / 2 - 0.2),
        THREE.MathUtils.clamp(wy, -WALL_H / 2 + 0.2, WALL_H / 2 - 0.2),
        THREE.MathUtils.clamp(wz, -3.5, 6.0)
      );
      _euler.set((0.5 - h0.ny) * 0.45, (0.5 - h0.nx) * 0.65, 0, 'YXZ');
      this.targetCanQuat.setFromEuler(_euler);
      this.externalSpraying = h0.isPinching;
      this.externalPressure = h0.pressure;
    } else {
      this.externalSpraying = false;
    }

    // Second hand for Two-Handed AR Painting!
    if (h1 && h1.detected && this.settings.twoHandMode === 'dual_spray') {
      const wx2 = (h1.nx - 0.5) * WALL_W;
      const wy2 = (0.5 - h1.ny) * WALL_H;
      const wz2 =
        this.settings.canvasMode === 'spatial3d'
          ? THREE.MathUtils.mapLinear(h1.nz, 0.05, 0.35, -1.5, 5.0)
          : 0;
      this.secondaryTargetHit.set(
        THREE.MathUtils.clamp(wx2, -WALL_W / 2 + 0.2, WALL_W / 2 - 0.2),
        THREE.MathUtils.clamp(wy2, -WALL_H / 2 + 0.2, WALL_H / 2 - 0.2),
        THREE.MathUtils.clamp(wz2, -3.5, 6.0)
      );
      _euler.set((0.5 - h1.ny) * 0.45, (0.5 - h1.nx) * 0.65, 0, 'YXZ');
      this.secondaryTargetQuat.setFromEuler(_euler);
      this.secondaryActive = true;
      this.secondarySpraying = h1.isPinching;
      this.secondaryPressure = h1.pressure;
    } else {
      this.secondaryActive = false;
      this.secondarySpraying = false;
    }
  }

  public stopExternalSpray() {
    this.externalSpraying = false;
    this.secondaryActive = false;
    this.secondarySpraying = false;
  }

  /**
   * Starts cinematic Timelapse Replay of all recorded wall strokes (animates 3D can + mist!)
   */
  public startReplay(): boolean {
    const dabs = this.sprayEngine.getRecordedDabs();
    if (dabs.length === 0) return false;
    this.replayQueue = dabs.slice();
    this.replayIndex = 0;
    this.replayAccumulator = 0;
    this.replayActive = true;
    this.sprayEngine.clear(true);
    this.triggerFloorPulse('#00DDFF');
    this.emitTelemetry(true);
    return true;
  }

  public stopReplay() {
    this.replayActive = false;
    this.replayQueue = [];
    this.sprayEngine.endStroke();
    this.callbacks.onSprayAudio?.(false, this.settings, 0);
    this.emitTelemetry(true);
  }

  /**
   * Loads a multi-layered Spatialgineers SGX Street Mural (or 360° 3D Sculpture Coat in asset3d mode) via animated timelapse replay!
   */
  public loadDemoMural() {
    this.stopReplay();
    const rawDabs = this.sprayEngine.buildSgxDemoSequence();
    this.sprayEngine.clear(false);
    if (this.settings.canvasMode === 'asset3d') {
      // Map the SGX demo mural onto both Front (0.04..0.46) and Back (0.54..0.96) hemispheres of the 3D sculpture!
      const frontDabs: RecordedDab[] = rawDabs.map((d) => ({
        ...d,
        u: 0.05 + d.u * 0.4,
        settings: {
          ...d.settings,
          stencilAnchorU: 0.05 + d.settings.stencilAnchorU * 0.4,
        },
      }));
      const backDabs: RecordedDab[] = rawDabs.map((d, i) => ({
        ...d,
        newStroke: i === 0 ? true : d.newStroke,
        u: 0.55 + d.u * 0.4,
        settings: {
          ...d.settings,
          stencilAnchorU: 0.55 + d.settings.stencilAnchorU * 0.4,
        },
      }));
      this.replayQueue = [...frontDabs, ...backDabs];
    } else {
      this.replayQueue = rawDabs;
    }
    this.replayIndex = 0;
    this.replayAccumulator = 0;
    this.replayActive = true;
    this.triggerFloorPulse('#FDCC0D');
    this.emitTelemetry(true);
  }

  public undo(): boolean {
    this.stopReplay();
    if (this.settings.canvasMode === 'spatial3d' && this.spatialStrokes.length > 0) {
      const last = this.spatialStrokes.pop()!;
      this.spatialGroup.remove(last);
      this.spatialRedoStrokes.push(last);
      this.emitTelemetry(true);
      return true;
    }
    const ok = this.sprayEngine.undo();
    this.emitTelemetry(true);
    return ok;
  }

  public redo(): boolean {
    this.stopReplay();
    if (this.settings.canvasMode === 'spatial3d' && this.spatialRedoStrokes.length > 0) {
      const next = this.spatialRedoStrokes.pop()!;
      this.spatialGroup.add(next);
      this.spatialStrokes.push(next);
      this.emitTelemetry(true);
      return true;
    }
    const ok = this.sprayEngine.redo();
    this.emitTelemetry(true);
    return ok;
  }

  public clearAll() {
    this.stopReplay();
    this.sprayEngine.clear(false);
    this.spatialStrokes.forEach((p) => {
      this.spatialGroup.remove(p);
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    });
    this.spatialRedoStrokes.forEach((p) => {
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    });
    this.spatialStrokes = [];
    this.spatialRedoStrokes = [];
    this.emitTelemetry(true);
  }

  public exportPng(videoBg?: HTMLVideoElement | null): string {
    // Hide stencil ghost and laser reticle for clean gallery export
    const prevStencilVis = this.stencilPreviewMesh.visible;
    this.stencilPreviewMesh.visible = false;
    this.reticleGroup.visible = false;
    this.laserLine.visible = false;

    this.renderer.render(this.scene, this.camera);

    const out = document.createElement('canvas');
    out.width = this.renderer.domElement.width;
    out.height = this.renderer.domElement.height;
    const ctx = out.getContext('2d')!;

    if (videoBg && this.settings.wallPreset === 'ar_live' && videoBg.videoWidth > 0) {
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(videoBg, -out.width, 0, out.width, out.height);
      ctx.restore();
    }
    ctx.drawImage(this.renderer.domElement, 0, 0);

    // Optional SGX Icon badge on PNG export
    if (this.settings.exportSeal) {
      const iconRadius = Math.max(36, Math.min(64, Math.round(out.width * 0.038)));
      const marginX = Math.round(iconRadius * 1.45);
      const marginY = Math.round(iconRadius * 1.65);
      drawSgxSealBadge(
        ctx,
        out.width - marginX,
        out.height - marginY,
        iconRadius,
        SGX_SEAL_HUD_CYAN,
        'SGX-Rffiti'
      );
    }

    const dataUrl = out.toDataURL('image/png');

    this.stencilPreviewMesh.visible = prevStencilVis;
    this.reticleGroup.visible = true;
    this.laserLine.visible = true;
    return dataUrl;
  }

  // ==========================================
  // INTERNAL PLUME & 3D SPATIAL HELPERS
  // ==========================================

  private emitPlumeParticles(origin: THREE.Vector3, target: THREE.Vector3, dt: number, colorHex?: string) {
    if (colorHex) this.plumeMat.color.set(colorHex);
    const spec = CAP_SPECS[this.settings.capType];
    const spawnCount = Math.min(28, Math.ceil(16 * this.settings.pressure * (dt * 60)));
    _dir.subVectors(target, origin).normalize();

    let spawned = 0;
    for (let i = 0; i < PLUME_COUNT && spawned < spawnCount; i++) {
      const p = this.plumeParticles[i];
      if (p.life >= p.maxLife) {
        p.pos.copy(origin);
        const cone = 0.08 * spec.spreadMultiplier * this.settings.scatter;
        p.vel
          .copy(_dir)
          .addScaledVector(_v2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), cone * 2.2)
          .multiplyScalar(14 + Math.random() * 8);
        p.life = 0;
        p.maxLife = 0.16 + Math.random() * 0.18;
        spawned++;
      }
    }
  }

  private updatePlume(dt: number) {
    for (let i = 0; i < PLUME_COUNT; i++) {
      const p = this.plumeParticles[i];
      if (p.life < p.maxLife) {
        p.life += dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.z < 0.06 && this.settings.canvasMode === 'wall') {
          p.pos.z = 0.06;
          p.vel.z *= -0.15;
          p.vel.x *= 0.88;
          p.vel.y *= 0.88;
        }
        this.plumePositions[i * 3] = p.pos.x;
        this.plumePositions[i * 3 + 1] = p.pos.y;
        this.plumePositions[i * 3 + 2] = p.pos.z;
      } else {
        this.plumePositions[i * 3 + 1] = -200;
      }
    }
    this.plumePoints.geometry.attributes.position.needsUpdate = true;
  }

  private appendSpatialParticles(center: THREE.Vector3) {
    const isNeon = this.settings.capType === 'neon_uv';
    if (!this.activeSpatialGeo) {
      this.activeSpatialPositions = [];
      this.activeSpatialColors = [];
      this.activeSpatialGeo = new THREE.BufferGeometry();
      const mat = new THREE.PointsMaterial({
        size: (isNeon ? 0.54 : 0.36) * this.settings.size,
        vertexColors: true,
        map: this.spraySpriteTex,
        transparent: true,
        opacity: isNeon ? 0.98 : Math.min(0.95, 0.48 + this.settings.pressure * 0.5),
        blending: isNeon ? THREE.AdditiveBlending : THREE.NormalBlending,
        toneMapped: !isNeon,
        depthWrite: false,
      });
      this.activeSpatialPoints = new THREE.Points(this.activeSpatialGeo, mat);
      this.activeSpatialPoints.frustumCulled = false;
      this.spatialGroup.add(this.activeSpatialPoints);
      this.spatialRedoStrokes = [];
    }

    const spec = CAP_SPECS[this.settings.capType];
    const spread = 0.42 * this.settings.size * spec.spreadMultiplier * this.settings.scatter;
    const count = Math.floor((isNeon ? 26 : 18) * spec.densityMultiplier * this.settings.pressure);
    const neonPal = isNeon ? computeNeonColorPalette(this.settings.color) : null;
    _colorTmp.set(neonPal ? neonPal.neonHex : this.settings.color);

    for (let i = 0; i < count; i++) {
      if (this.activeSpatialPositions.length / 3 >= MAX_SPATIAL_PARTICLES) break;
      const rNorm = Math.pow(Math.random(), isNeon ? 0.55 : 0.7);
      const r = rNorm * spread;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      this.activeSpatialPositions.push(
        center.x + r * Math.sin(phi) * Math.cos(theta),
        center.y + r * Math.sin(phi) * Math.sin(theta),
        center.z + r * Math.cos(phi)
      );
      if (isNeon && rNorm < 0.32) {
        // Hot incandescent white-tinted core particles inside 3D neon air strokes!
        this.activeSpatialColors.push(
          Math.min(1.6, _colorTmp.r * 0.6 + 0.95),
          Math.min(1.6, _colorTmp.g * 0.6 + 0.95),
          Math.min(1.6, _colorTmp.b * 0.6 + 0.95)
        );
      } else {
        const shade = isNeon ? 1.25 + Math.random() * 0.35 : 0.85 + Math.random() * 0.25;
        this.activeSpatialColors.push(_colorTmp.r * shade, _colorTmp.g * shade, _colorTmp.b * shade);
      }
    }

    this.activeSpatialGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(this.activeSpatialPositions, 3)
    );
    this.activeSpatialGeo.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(this.activeSpatialColors, 3)
    );
  }

  private finalizeSpatialStroke() {
    if (this.activeSpatialPoints) {
      this.spatialStrokes.push(this.activeSpatialPoints);
      this.activeSpatialPoints = null;
      this.activeSpatialGeo = null;
      this.activeSpatialPositions = [];
      this.activeSpatialColors = [];
    }
  }

  // ==========================================
  // POINTER / RESIZE / CONTEXT EVENTS
  // ==========================================

  private onPointerDown = (e: PointerEvent) => {
    if (this.orbitMode || e.button === 2) return;
    if (e.target !== this.renderer.domElement) return;
    if (this.replayActive) this.stopReplay();
    this.pointerSpraying = true;
    this.updatePointerHit(e);
    this.smoothHitPos.copy(this.targetHitPos);
    this.renderer.domElement.setPointerCapture(e.pointerId);

    // Deposit initial stroke dab immediately so rapid taps/swipes never miss a stroke
    if (this.settings.canvasMode === 'asset3d' && !this.isHittingAsset) {
      return;
    }
    const { u, v } = this.resolvePrimaryPaintUV();
    if (!this.wasSpraying) {
      if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
        this.sprayEngine.beginStroke(u, v, this.settings.stencil, true, 0);
      }
      this.triggerFloorPulse(this.settings.color);
      this.wasSpraying = true;
    }
    if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
      this.sprayEngine.spraySegment(u, v, this.settings, 1.0, this.canPressure, true, true, 0);
    } else {
      this.appendSpatialParticles(this.targetHitPos);
    }
    this.emitTelemetry(true);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.orbitMode || this.replayActive) return;
    this.updatePointerHit(e);
    if (this.pointerSpraying) {
      this.smoothHitPos.lerp(this.targetHitPos, 0.65);
      if (this.settings.canvasMode === 'asset3d' && !this.isHittingAsset) {
        return;
      }
      const { u, v } = this.resolvePrimaryPaintUV();
      if (!this.wasSpraying) {
        if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
          this.sprayEngine.beginStroke(u, v, this.settings.stencil, true, 0);
        }
        this.wasSpraying = true;
      }
      if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
        this.sprayEngine.spraySegment(u, v, this.settings, 1.0, this.canPressure, true, false, 0);
      } else {
        this.appendSpatialParticles(this.targetHitPos);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointerSpraying = false;
    if (this.wasSpraying && !this.externalSpraying) {
      this.wasSpraying = false;
      if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
        this.sprayEngine.endStroke(0);
      } else {
        this.finalizeSpatialStroke();
      }
      this.emitTelemetry(true);
    }
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if not captured
    }
  };

  private resolvePrimaryPaintUV(): { u: number; v: number } {
    if (this.settings.canvasMode === 'asset3d') {
      return {
        u: THREE.MathUtils.clamp(this.targetHitUV.x, 0, 1),
        v: THREE.MathUtils.clamp(this.targetHitUV.y, 0, 1),
      };
    }
    return {
      u: THREE.MathUtils.clamp((this.targetHitPos.x + WALL_W / 2) / WALL_W, 0, 1),
      v: THREE.MathUtils.clamp((this.targetHitPos.y + WALL_H / 2) / WALL_H, 0, 1),
    };
  }

  private raycastAssetAtNdc(
    ndcX: number,
    ndcY: number,
    allowConeFallback: boolean
  ): { point: THREE.Vector3; uv: THREE.Vector2; normal: THREE.Vector3 } | null {
    if (this.activeAssetHitMeshes.length === 0) return null;
    this.assetTurntableGroup.updateMatrixWorld(true);

    const offsets: [number, number][] = allowConeFallback
      ? [
          [0, 0],
          [0.026, 0],
          [-0.026, 0],
          [0, 0.026],
          [0, -0.026],
          [0.048, 0.048],
          [-0.048, -0.048],
        ]
      : [[0, 0]];

    for (const [ox, oy] of offsets) {
      _mouse.set(ndcX + ox, ndcY + oy);
      _raycaster.setFromCamera(_mouse, this.camera);
      const hits = _raycaster.intersectObjects(this.activeAssetHitMeshes, false);
      if (hits.length > 0 && hits[0].uv) {
        const h = hits[0];
        const normal = h.face
          ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize()
          : new THREE.Vector3(0, 0, 1);
        return {
          point: h.point.clone(),
          uv: h.uv.clone(),
          normal,
        };
      }
    }
    return null;
  }

  private updatePointerHit(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.settings.canvasMode === 'asset3d') {
      const hitAsset = this.raycastAssetAtNdc(ndcX, ndcY, this.pointerSpraying);
      if (hitAsset) {
        this.isHittingAsset = true;
        this.targetHitPos.copy(hitAsset.point);
        this.targetHitUV.copy(hitAsset.uv);
        this.targetHitNormal.copy(hitAsset.normal);
        _euler.set((hitAsset.point.y / WALL_H) * 0.4, (-hitAsset.point.x / WALL_W) * 0.55, 0, 'YXZ');
        this.targetCanQuat.setFromEuler(_euler);
        return;
      }
      this.isHittingAsset = false;
    }

    _mouse.set(ndcX, ndcY);
    _raycaster.setFromCamera(_mouse, this.camera);

    const zPlaneDist =
      this.settings.canvasMode === 'spatial3d'
        ? -THREE.MathUtils.mapLinear(this.settings.wallDistance, 8, 42, 4.5, -2.5)
        : 0;
    _wallPlane.constant = zPlaneDist;

    if (_raycaster.ray.intersectPlane(_wallPlane, _hit)) {
      _hit.x = THREE.MathUtils.clamp(_hit.x, -WALL_W / 2 + 0.15, WALL_W / 2 - 0.15);
      _hit.y = THREE.MathUtils.clamp(_hit.y, -WALL_H / 2 + 0.15, WALL_H / 2 - 0.15);
      this.targetHitPos.copy(_hit);

      _euler.set((_hit.y / WALL_H) * 0.4, (-_hit.x / WALL_W) * 0.55, 0, 'YXZ');
      this.targetCanQuat.setFromEuler(_euler);
    }
  }

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.orbitMode) {
      this.syncCameraToViewport(true);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private emitTelemetry(force = false) {
    const now = performance.now();
    if (!force && now - this.lastTelemetryTime < 110) return;
    this.lastTelemetryTime = now;
    this.callbacks.onTelemetry?.({
      x: this.smoothHitPos.x,
      y: this.smoothHitPos.y,
      z: this.smoothHitPos.z,
      isSpraying: this.pointerSpraying || this.externalSpraying || this.replayActive,
      isReplaying: this.replayActive,
      canPressure: this.canPressure,
      strokeCount: this.sprayEngine.getStrokeCount() + this.spatialStrokes.length,
      recordedCount: this.sprayEngine.getRecordedDabs().length,
      canUndo: this.sprayEngine.canUndo() || this.spatialStrokes.length > 0,
      canRedo: this.sprayEngine.canRedo() || this.spatialRedoStrokes.length > 0,
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  // ==========================================
  // RENDER LOOP (GPU rAF + Software-WebGL afterDraw)
  // ==========================================

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepTimelapseReplay(rawDt: number) {
    if (!this.replayActive) return;

    this.replayAccumulator += Math.min(rawDt, 0.35) * 95; // ~2s full mural pace across GPU & software WebGL
    const count = Math.max(1, Math.min(24, Math.floor(this.replayAccumulator)));
    this.replayAccumulator -= count;

    let lastDab: RecordedDab | null = null;
    for (let i = 0; i < count && this.replayIndex < this.replayQueue.length; i++) {
      const dab = this.replayQueue[this.replayIndex++];
      lastDab = dab;
      const merged: SpraySettings = {
        ...this.settings,
        symmetry: 'off',
        stencil: 'none',
        ...dab.settings,
      };
      if (dab.newStroke) {
        this.sprayEngine.beginStroke(dab.u, dab.v, merged.stencil, this.replayIndex === 1);
      }
      this.sprayEngine.spraySegment(
        dab.u,
        dab.v,
        merged,
        dab.pressureMod,
        1.0,
        this.sprayEngine.getRecordedDabs().length < this.replayQueue.length,
        dab.newStroke
      );
      this.canBodyMat.color.set(merged.color);
      this.sprayPointLight.color.set(merged.color);
      this.targetHitPos.set((dab.u - 0.5) * WALL_W, (dab.v - 0.5) * WALL_H, 0);
    }

    if (lastDab) {
      const nozzleWorld = _v1.set(0, 1.39, -0.14).applyMatrix4(this.canGroup.matrixWorld);
      this.emitPlumeParticles(nozzleWorld, this.smoothHitPos, Math.min(rawDt, 0.08), lastDab.settings.color);
      this.callbacks.onSprayAudio?.(true, { ...this.settings, ...lastDab.settings }, 0.75);
    }

    if (this.replayIndex >= this.replayQueue.length) {
      this.replayActive = false;
      this.sprayEngine.endStroke();
      this.canBodyMat.color.set(this.settings.color);
      this.sprayPointLight.color.set(this.settings.color);
      this.callbacks.onSprayAudio?.(false, this.settings, 0);
      this.callbacks.onReplayComplete?.();
      this.emitTelemetry(true);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    this.elapsedTime += dt;
    this.shaderFloorMat.uniforms.uTime.value = this.elapsedTime;
    if (!this.prefersReducedMotion) {
      this.energyDomeMat.uniforms.uTime.value = this.elapsedTime;
      this.fresnelShellMat.uniforms.uTime.value = this.elapsedTime;
      if (this.stageGroups.guild_hall.visible && this.guildCoreGroup) {
        this.guildCoreGroup.rotation.y = this.elapsedTime * 0.35;
      }
      if (this.settings.canvasMode === 'asset3d' && this.settings.assetAutoRotate) {
        this.assetTurntableGroup.rotation.y += dt * 0.55;
      }
    }

    const alpha = 1 - Math.exp(-18 * dt);

    // Handle active Timelapse Replay
    if (this.replayActive) {
      this.stepTimelapseReplay(rawDt);
    }

    // 1. Smoothly damp hit cursor, stencil projection & 3D spray can
    this.smoothHitPos.lerp(this.targetHitPos, alpha);
    this.reticleGroup.position.set(this.smoothHitPos.x, this.smoothHitPos.y, this.smoothHitPos.z + 0.12);
    if (this.stencilPreviewMesh.visible) {
      if (this.settings.stencilLocked) {
        if (this.settings.canvasMode === 'asset3d') {
          const localU =
            this.settings.stencilAnchorU < 0.5
              ? this.settings.stencilAnchorU - 0.25
              : 0.75 - this.settings.stencilAnchorU;
          this.stencilPreviewMesh.position.set(
            (localU / 0.42) * 8.2,
            (this.settings.stencilAnchorV - 0.5) * 8.2 - 0.35,
            1.45
          );
        } else {
          this.stencilPreviewMesh.position.set(
            (this.settings.stencilAnchorU - 0.5) * WALL_W,
            (this.settings.stencilAnchorV - 0.5) * WALL_H,
            0.06
          );
        }
      } else {
        this.stencilPreviewMesh.position.set(
          this.smoothHitPos.x,
          this.smoothHitPos.y,
          this.settings.canvasMode === 'asset3d' ? Math.max(1.2, this.smoothHitPos.z + 0.25) : 0.06
        );
      }
    }

    const spec = CAP_SPECS[this.settings.capType];
    const retScale = THREE.MathUtils.clamp(
      0.55 * this.settings.size * spec.spreadMultiplier * (0.7 + this.settings.wallDistance / 36),
      0.35,
      3.0
    );
    this.reticleGroup.scale.setScalar(retScale);

    const canOffsetZ = THREE.MathUtils.clamp(this.settings.wallDistance * 0.22, 2.2, 6.2);
    _v3.set(this.smoothHitPos.x + 0.4, this.smoothHitPos.y - 1.15, this.smoothHitPos.z + canOffsetZ);
    this.canPos.lerp(_v3, 1 - Math.exp(-12 * dt));
    this.canGroup.position.copy(this.canPos);

    if (this.canShakeTimer > 0) {
      this.canShakeTimer = Math.max(0, this.canShakeTimer - dt);
      const shakeWave = Math.sin(this.canShakeTimer * 55) * (this.canShakeTimer / 0.55);
      this.canGroup.position.y += shakeWave * 0.55;
      this.canGroup.rotation.z = shakeWave * 0.35;
    } else {
      this.canGroup.quaternion.slerp(this.targetCanQuat, 1 - Math.exp(-14 * dt));
    }

    // Update Primary Laser Guide Line
    const nozzleWorld = _v1.set(0, 1.39, -0.14).applyMatrix4(this.canGroup.matrixWorld);
    const laserPosAttr = this.laserLine.geometry.attributes.position as THREE.BufferAttribute;
    laserPosAttr.setXYZ(0, nozzleWorld.x, nozzleWorld.y, nozzleWorld.z);
    laserPosAttr.setXYZ(1, this.smoothHitPos.x, this.smoothHitPos.y, this.smoothHitPos.z + 0.05);
    laserPosAttr.needsUpdate = true;

    // Update Secondary 3D Spray Can (Two-Handed AR Mode)
    const showSecondary = this.secondaryActive && !this.replayActive && !this.orbitMode;
    this.secondaryCanGroup.visible = showSecondary;
    this.secondaryReticleGroup.visible = showSecondary;
    this.secondaryLaserLine.visible = showSecondary;

    if (showSecondary) {
      this.secondarySmoothHit.lerp(this.secondaryTargetHit, alpha);
      this.secondaryReticleGroup.position.set(
        this.secondarySmoothHit.x,
        this.secondarySmoothHit.y,
        this.secondarySmoothHit.z + 0.12
      );
      this.secondaryReticleGroup.scale.setScalar(retScale);
      _v3.set(
        this.secondarySmoothHit.x - 0.4,
        this.secondarySmoothHit.y - 1.15,
        this.secondarySmoothHit.z + canOffsetZ
      );
      this.secondaryCanPos.lerp(_v3, 1 - Math.exp(-12 * dt));
      this.secondaryCanGroup.position.copy(this.secondaryCanPos);
      this.secondaryCanGroup.quaternion.slerp(this.secondaryTargetQuat, 1 - Math.exp(-14 * dt));

      const nozzle2 = _v2.set(0, 1.39, -0.14).applyMatrix4(this.secondaryCanGroup.matrixWorld);
      const secLaserAttr = this.secondaryLaserLine.geometry.attributes.position as THREE.BufferAttribute;
      secLaserAttr.setXYZ(0, nozzle2.x, nozzle2.y, nozzle2.z);
      secLaserAttr.setXYZ(
        1,
        this.secondarySmoothHit.x,
        this.secondarySmoothHit.y,
        this.secondarySmoothHit.z + 0.05
      );
      secLaserAttr.needsUpdate = true;
    }

    // 2. Interactive Spray Execution (Hand 1 / Mouse / Phone IMU)
    const isSpraying = !this.replayActive && (this.pointerSpraying || this.externalSpraying) && !this.orbitMode;
    const pressureMod = this.externalSpraying ? this.externalPressure : 1.0;

    if (isSpraying) {
      // If external input (AR hand / Phone IMU) is active in asset3d mode, raycast from smoothHitPos toward the 3D asset!
      if (this.externalSpraying && this.settings.canvasMode === 'asset3d') {
        const ndcX = THREE.MathUtils.clamp(this.targetHitPos.x / (WALL_W * 0.42), -1, 1);
        const ndcY = THREE.MathUtils.clamp(this.targetHitPos.y / (WALL_H * 0.55), -1, 1);
        const hitAsset = this.raycastAssetAtNdc(ndcX, ndcY, true);
        if (hitAsset) {
          this.isHittingAsset = true;
          this.targetHitPos.copy(hitAsset.point);
          this.targetHitUV.copy(hitAsset.uv);
        } else {
          this.isHittingAsset = false;
        }
      }

      const canPaintSurface =
        this.settings.canvasMode !== 'asset3d' || this.isHittingAsset;

      if (canPaintSurface) {
        const { u, v } = this.resolvePrimaryPaintUV();
        const isFirstInStroke = !this.wasSpraying;
        if (isFirstInStroke) {
          if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
            this.sprayEngine.beginStroke(u, v, this.settings.stencil, true, 0);
          }
          this.triggerFloorPulse(this.settings.color);
        }

        if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
          this.sprayEngine.spraySegment(
            u,
            v,
            this.settings,
            pressureMod,
            this.canPressure,
            true,
            isFirstInStroke,
            0
          );
        } else {
          this.appendSpatialParticles(this.smoothHitPos);
        }
      }

      this.canPressure = Math.max(0.35, this.canPressure - dt * 0.045);
      this.emitPlumeParticles(nozzleWorld, this.smoothHitPos, dt, this.settings.color);
    } else if (this.wasSpraying) {
      if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
        this.sprayEngine.endStroke(0);
      } else {
        this.finalizeSpatialStroke();
      }
      this.emitTelemetry(true);
    }

    // 2B. Simultaneous 2nd-Hand AR Spray Execution (Channel 1)
    const isSpraying2 = showSecondary && this.secondarySpraying;
    if (isSpraying2) {
      let u2 = THREE.MathUtils.clamp((this.secondarySmoothHit.x + WALL_W / 2) / WALL_W, 0, 1);
      let v2 = THREE.MathUtils.clamp((this.secondarySmoothHit.y + WALL_H / 2) / WALL_H, 0, 1);
      let canPaint2 = true;

      if (this.settings.canvasMode === 'asset3d') {
        const ndcX2 = THREE.MathUtils.clamp(this.secondaryTargetHit.x / (WALL_W * 0.42), -1, 1);
        const ndcY2 = THREE.MathUtils.clamp(this.secondaryTargetHit.y / (WALL_H * 0.55), -1, 1);
        const hitAsset2 = this.raycastAssetAtNdc(ndcX2, ndcY2, true);
        if (hitAsset2) {
          this.secondaryIsHittingAsset = true;
          this.secondaryTargetHit.copy(hitAsset2.point);
          this.secondaryTargetHitUV.copy(hitAsset2.uv);
          u2 = hitAsset2.uv.x;
          v2 = hitAsset2.uv.y;
        } else {
          this.secondaryIsHittingAsset = false;
          canPaint2 = false;
        }
      }

      const secColor = this.settings.dualHandDifferentColor
        ? this.settings.secondaryColor
        : this.settings.color;
      const secSettings: SpraySettings = { ...this.settings, color: secColor };
      const isFirst2 = !this.secondaryWasSpraying;
      if (canPaint2) {
        if (isFirst2) {
          if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
            this.sprayEngine.beginStroke(u2, v2, this.settings.stencil, !isSpraying, 1);
          }
          this.triggerFloorPulse(secColor);
        }
        if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
          this.sprayEngine.spraySegment(
            u2,
            v2,
            secSettings,
            this.secondaryPressure,
            this.canPressure,
            true,
            isFirst2,
            1
          );
        } else {
          this.appendSpatialParticles(this.secondarySmoothHit);
        }
      }
      const nozzle2 = _v2.set(0, 1.39, -0.14).applyMatrix4(this.secondaryCanGroup.matrixWorld);
      this.emitPlumeParticles(nozzle2, this.secondarySmoothHit, dt, secColor);
    } else if (this.secondaryWasSpraying) {
      if (this.settings.canvasMode === 'wall' || this.settings.canvasMode === 'asset3d') {
        this.sprayEngine.endStroke(1);
      }
      this.emitTelemetry(true);
    }
    this.secondaryWasSpraying = isSpraying2;

    if (!isSpraying && !isSpraying2 && !this.replayActive) {
      this.canPressure = Math.min(1.0, this.canPressure + dt * 0.03);
    }

    const anySpraying = isSpraying || isSpraying2;
    if (!this.replayActive) {
      this.callbacks.onSprayAudio?.(anySpraying, this.settings, Math.max(pressureMod, isSpraying2 ? this.secondaryPressure : 0));
    }
    this.wasSpraying = isSpraying;

    // Dynamic Spray-Point Colored Light illuminates the wall/sculpture while spraying or replaying
    const lightTarget = anySpraying || this.replayActive ? (this.settings.lightingMood === 'night_neon' ? 3.8 : 1.6) : 0;
    this.sprayPointLight.intensity = THREE.MathUtils.lerp(this.sprayPointLight.intensity, lightTarget, 1 - Math.exp(-14 * dt));
    this.sprayPointLight.position.set(this.smoothHitPos.x, this.smoothHitPos.y, this.smoothHitPos.z + 2.4);

    // 3. Simulate live paint drips & 3D mist plume
    this.sprayEngine.updateDrips(dt);
    this.sprayEngine.flushTexture();
    this.updatePlume(dt);

    // 4. Smooth Camera Transitions
    if (this.isTransitioningCam) {
      const camAlpha = 1 - Math.exp(-7 * dt);
      this.camera.position.lerp(this.targetCamPos, camAlpha);
      this.controls.target.lerp(this.targetControlsCenter, camAlpha);
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.05) {
        this.isTransitioningCam = false;
      }
    }
    this.controls.update();

    // 5. Render Frame
    this.renderer.render(this.scene, this.camera);
    this.emitTelemetry(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.controls.dispose();
    this.sprayEngine.dispose();
    this.paintOverlayMat.dispose();
    this.neonBloomMat.dispose();
    this.spraySpriteTex.dispose();
    this.stencilPreviewTex.dispose();
    this.shaderFloorMat.dispose();
    this.energyDomeMat.dispose();
    this.fresnelShellMat.dispose();
    this.guildDisposables.forEach((fn) => fn());
    this.guildDisposables = [];
    Object.values(this.paintableAssets).forEach((inst) => inst?.dispose());
    this.paintableAssets = {};
    this.activeAssetHitMeshes = [];
    Object.values(this.wallTextures).forEach((t) => {
      t?.albedo.dispose();
      t?.bump?.dispose();
      t?.normal?.dispose();
      t?.roughnessMap?.dispose();
    });
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
