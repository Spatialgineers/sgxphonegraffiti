import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { guardaMuro, traeMuro } from '../almacen/obras';
import { esFondo, Fondo } from '../escena/fondo';
import { Lugares, PISO } from '../escena/lugares';
import { KEY_LIGHT } from '../pintura/material';
import {
  CAP_SPECS,
  LightingMood,
  PaintableAssetId,
  RecordedDab,
  SpraySettings,
  WallPreset,
} from '../types/graffiti';
import { SprayCanvasEngine } from './sprayCanvasEngine';
import { raycastPhoneToWall, deviceEulerToQuaternion } from './sprayMath';
import { Taller3D, type EstadoPieza, type Mira } from './taller3d';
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
  onPieza?: (estado: EstadoPieza) => void;
  /** Qué lugar se está viendo ya. */
  onSitio?: (id: string) => void;
  /** Terminó un trazo: su color, cuánta pintura cayó y con qué se pintó. */
  onTrazo?: (t: { color: string; pintura: number; con: 'pointer' | 'externo'; dosManos: boolean }) => void;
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
const _z = new THREE.Vector3(0, 0, 1);
const _qr = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

const WALL_W = 28;
const WALL_H = 14;
const PLUME_COUNT = 260;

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
  private lugares = new Lugares();
  private fondo!: Fondo;
  /** Los reflejos de siempre, para cuando el sitio no trae los suyos. */
  private estudio!: THREE.Texture;
  private pasoFondo: RenderPass | null = null;
  private pasoEscena: RenderPass | null = null;
  private volviendo = false;
  private pasoBrillo: EffectPass | null = null;
  private pasoSimple: EffectPass | null = null;
  private taller!: Taller3D;
  private composer: EffectComposer | null = null;
  private bloom: BloomEffect | null = null;
  private guildCoreGroup: THREE.Group | null = null;
  private guildDisposables: (() => void)[] = [];

  // 3D Paintable Asset Turntable Stage (6 SGX Pillars + SGX Icon + Spray Can + Custom GLB/OBJ)
  private readonly assetTurntableGroup = new THREE.Group();
  /** Dónde mira cada lata en las obras 3D, en coordenadas de la vista. */
  private ndc: [THREE.Vector2, THREE.Vector2] = [new THREE.Vector2(), new THREE.Vector2()];
  private prof: [number, number] = [0, 0];
  private miras: [Mira | null, Mira | null] = [null, null];
  private pintoDosManos = false;
  private pintoExterno = false;
  /** La persona movió la cámara: un cambio de tamaño ya no la devuelve a su sitio. */
  private camaraLibre = false;
  /** Lo que tapan los paneles, en píxeles. */
  private margen = { arriba: 0, derecha: 0, abajo: 0, izquierda: 0 };
  private giro = 0;
  private enCine = false;
  private lentos = 0;
  private calidad: 'auto' | 'alta' | 'ligera' = 'auto';
  private guardaMuroEn = 0;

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
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090b0f');
    this.scene.fog = new THREE.FogExp2('#090b0f', 0.015);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.estudio = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.estudio;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 460);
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
    this.controls.maxPolarAngle = Math.PI * 0.6;
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this.isTransitioningCam = false;
      this.camaraLibre = true;
    });
    this.setOrbitMode(false);

    // Warm/Cool Architectural 3-Point Lighting + Dynamic Spray Point Light
    this.hemiLight = new THREE.HemisphereLight('#c8dcff', '#1a1510', 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2dc', 2.05);
    this.keyLight.position.copy(KEY_LIGHT).multiplyScalar(26);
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

    this.scene.add(this.lugares.grupo);
    this.fondo = new Fondo(
      PISO,
      matchMedia('(pointer:coarse)').matches,
      this.renderer,
      () => this.ponAmbiente(),
      () => {
        // Sin conexión con el Almacén: el batey de siempre, que sale de código.
        this.lugares.pon();
        this.ponAmbiente();
      },
    );
    this.scene.add(this.fondo.luces);

    // Center-Stage 3D Asset Turntable Rig for direct 3D Sculpture / Pillar / GLB / OBJ Spray Painting
    this.assetTurntableGroup.position.y = PISO;
    this.scene.add(this.assetTurntableGroup);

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

    // Todo lo que se pinta en 3D: la pieza en su tarima y los trazos en el aire
    this.taller = new Taller3D(this.camera, this.controls.target, {
      pieza: (e) => {
        this.callbacks.onPieza?.(e);
        if (e === 'lista') this.emitTelemetry(true);
      },
      encuadra: () => {
        this.camaraLibre = false;
        this.syncCameraToViewport(false);
        this.triggerFloorPulse('#00DDFF');
      },
      trazo: (color, pintura) => this.avisaTrazo(color, pintura),
    });
    this.assetTurntableGroup.add(this.taller.tarima);
    this.scene.add(this.taller.aire.grupo);
    this.armaComposer();
    void traeMuro().then(async (m) => {
      if (!m || this.disposed) return;
      await this.sprayEngine.restaura(m);
      this.emitTelemetry(true);
    });

    this.applySettings(initialSettings);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  /** Brillo, viñeta y tono en una sola pasada. En AR se dibuja directo: la cámara va por detrás del canvas. */
  private armaComposer() {
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, intensity: 0.8, radius: 0.7 });
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: this.isSoftwareGl ? 0 : 4 });
    this.pasoFondo = new RenderPass(this.fondo.escena, this.fondo.camara);
    this.pasoEscena = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.pasoFondo);
    this.composer.addPass(this.pasoEscena);
    const final = () => [new VignetteEffect({ offset: 0.22, darkness: 0.62 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })];
    this.pasoBrillo = new EffectPass(this.camera, this.bloom, ...final());
    // Sin brillo, para un equipo que no da.
    this.pasoSimple = new EffectPass(this.camera, ...final());
    this.pasoSimple.enabled = false;
    this.composer.addPass(this.pasoSimple);
    // El último es el que sale a la pantalla.
    this.composer.addPass(this.pasoBrillo);
  }

  private dibuja() {
    if (this.composer && this.settings.wallPreset !== 'ar_live') this.composer.render();
    else {
      // El compositor apaga el borrado automático del renderer: aquí hay que pedirlo.
      this.renderer.clear();
      if (this.conFondo) this.renderer.render(this.fondo.escena, this.fondo.camara);
      this.renderer.autoClear = false;
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** El sitio está listo y se ve: ni en AR ni mientras baja. */
  private get conFondo(): boolean {
    return !!this.fondo?.activo && esFondo(this.settings.stagePreset) && this.settings.wallPreset !== 'ar_live';
  }

  /** Quién alumbra y qué se dibuja detrás: un escenario del Almacén con sus luces, o un lugar SGX con las nuestras. */
  private ponAmbiente() {
    const si = this.conFondo;
    this.callbacks.onSitio?.(si ? this.fondo.id : (this.lugares.puesto ?? ''));
    const isAR = this.settings.wallPreset === 'ar_live';
    this.fondo.luces.visible = si;
    for (const l of [this.hemiLight, this.keyLight, this.rimLight, this.warmSpot]) l.visible = !si;
    if (si) this.lugares.quita();
    this.lugares.grupo.visible = !isAR && !si && this.lugares.puesto !== null;
    if (this.pasoFondo && this.pasoEscena) {
      this.pasoFondo.enabled = si;
      this.pasoEscena.clear = !si;
    }
    this.applyLightingMood(this.settings.lightingMood, isAR);
    const pintura = this.taller.material.uniforms;
    pintura.uKey.value = KEY_LIGHT;
    this.scene.environment = (si && this.fondo.actual!.entorno) || this.estudio;
    this.scene.environmentIntensity = si ? (this.fondo.actual!.entorno ? 0.8 : 0.35) : 0.55;
    const b = this.bloom!;
    if (si) {
      this.fondo.alumbra(this.settings.lightingMood);
      const p = this.fondo.paraLaPintura;
      pintura.uKey.value = p.hacia;
      pintura.uLuz.value = p.luz;
      this.scene.background = null;
      this.scene.fog = null;
      const s = this.fondo.actual!;
      b.luminanceMaterial.threshold = s.umbral;
      b.intensity = s.brillo * (this.settings.lightingMood === 'night_neon' ? 1.6 : 1);
    } else {
      b.luminanceMaterial.threshold = 1.05;
      b.intensity = this.settings.lightingMood === 'night_neon' ? 1.5 : this.settings.lightingMood === 'summit' ? 0.85 : 0.5;
    }
    this.controls.minPolarAngle = si ? Math.PI * 0.32 : 0;
    this.controls.maxPolarAngle = Math.PI * (si ? 0.515 : 0.6);
    this.controls.maxDistance = si ? 72 : 96;
  }

  /**
   * Los escenarios se ven de frente. Cuando la vista llega al borde, el sitio se
   * queda y sigue girando la obra: así se pinta por detrás sin salirse del cuadro.
   */
  private aguantaLaVista() {
    if (!this.conFondo) return;
    // De muy lejos, a las orillas de una 360 se les nota el doblez. En una pantalla de pie no salen en el cuadro.
    if (this.fondo.actual!.entorno) this.controls.maxDistance = Math.min(72, 34 * Math.max(1, 1 / this.camera.aspect));
    _v1.subVectors(this.camera.position, this.controls.target);
    const az = Math.atan2(_v1.x, _v1.z);
    const lente = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect);
    const tope = THREE.MathUtils.clamp(0.82 - lente, 0.16, 0.5);
    const pasa = az - THREE.MathUtils.clamp(az, -tope, tope);
    if (Math.abs(pasa) < 1e-5) return;
    _v1.applyAxisAngle(_v2.set(0, 1, 0), -pasa);
    this.camera.position.copy(this.controls.target).add(_v1);
    this.camera.lookAt(this.controls.target);
    this.taller.gira(-pasa);
  }

  private avisaTrazo(color: string, pintura: number) {
    this.callbacks.onTrazo?.({ color, pintura, con: this.pintoExterno ? 'externo' : 'pointer', dosManos: this.pintoDosManos });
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
  /** Abre un `.glb`, `.gltf` u `.obj` del equipo de la persona y lo pone en la tarima. */
  public async loadCustomAssetFile(file: File): Promise<string> {
    await this.taller.traeArchivo(file);
    return file.name;
  }

  /** Los colores que ya lleva la obra 3D que se está viendo. */
  public coloresDeLaObra(): Set<string> {
    return new Set(this.taller.obra.lista.map((t) => t.color.toLowerCase()));
  }

  /** Un archivo no abrió: vuelve la pieza que estaba. */
  public vuelveA(id: PaintableAssetId) {
    this.taller.vuelveA(id);
  }

  public reintentaPieza() {
    this.taller.reintenta();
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
    }
    this.taller.material.uniforms.uLuz.value = mood === 'night_neon' ? 0.42 : mood === 'summit' ? 0.92 : 1.08;
    if (isAR) return;
    const bruma = new THREE.Color(this.lugares.bruma);
    this.scene.background = bruma;
    this.scene.fog = new THREE.FogExp2(bruma.getHex(), 0.011);
    this.renderer.setClearColor(bruma, 1);
  }

  // ==========================================
  // PUBLIC API FOR REACT CONTROLS & DEVICES
  // ==========================================

  public getCurrentWallUV(): { u: number; v: number } {
    this.taller.prefiereCentro(false);
    if (this.taller.en3D) return { u: 0.5, v: 0.5 };
    return {
      u: THREE.MathUtils.clamp((this.smoothHitPos.x + WALL_W / 2) / WALL_W, 0.05, 0.95),
      v: THREE.MathUtils.clamp((this.smoothHitPos.y + WALL_H / 2) / WALL_H, 0.05, 0.95),
    };
  }

  public getDefaultStencilCenterUV(): { u: number; v: number } {
    this.taller.prefiereCentro(true);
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
    // La tarima y su pieza
    const isAsset3d = next.canvasMode === 'asset3d';
    this.taller.aplica(next);
    if (isAsset3d && !next.assetAutoRotate) {
      // Por el camino más corto
      const falta = THREE.MathUtils.degToRad(next.assetRotationY) - this.assetTurntableGroup.rotation.y;
      this.giro = Math.atan2(Math.sin(falta), Math.cos(falta));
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
    this.stencilPreviewMesh.visible = next.stencil !== 'none';
    if (!this.taller.en3D) {
      this.stencilPreviewMesh.scale.setScalar((next.stencilScale || 1.0) * (0.65 + next.size * 0.45));
      this.stencilPreviewMesh.rotation.set(0, 0, -(next.stencilAngle * Math.PI) / 180);
      if (next.stencilLocked) {
        this.stencilPreviewMesh.position.set((next.stencilAnchorU - 0.5) * WALL_W, (next.stencilAnchorV - 0.5) * WALL_H, 0.06);
      }
    }

    const isAR = next.wallPreset === 'ar_live';
    if (esFondo(next.stagePreset)) void this.fondo.pon(next.stagePreset);
    const enMuro = next.canvasMode === 'wall';
    this.wallGroup.visible = !isAR && enMuro;
    this.paintOverlayMesh.visible = enMuro;
    this.neonBloomOverlayMesh.visible = enMuro;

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
      this.ponAmbiente();
    }

    if (modeChanged) {
      this.camaraLibre = false;
      this.miras = [null, null];
      this.syncCameraToViewport(false);
    }
  }

  /** Encuadra el muro, la pieza o el aire en lo que dejan libre los paneles. */
  private computeIdealCameraFraming(aspect: number, canvasMode: SpraySettings['canvasMode']): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const m = this.margen;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const tanV = tan * Math.max(0.25, (h - m.arriba - m.abajo) / h);
    const tanH = tan * aspect * Math.max(0.25, (w - m.izquierda - m.derecha) / w);

    if (canvasMode === 'asset3d') {
      const b = this.taller?.bulto;
      const { x, y, z } = b?.medio ?? new THREE.Vector3(4.5, 5, 4.5);
      const centro = b?.centro.clone().add(this.assetTurntableGroup.position) ?? new THREE.Vector3(0, -1.6, 0);
      const d = Math.max((y * 1.18) / tanV, (Math.hypot(x, z * 0.45) * 1.16) / tanH) + z * 0.8;
      const lado = this.conFondo ? 0.08 : 0.28;
      return { pos: new THREE.Vector3(centro.x + d * lado, centro.y + d * 0.13, centro.z + d * 0.95), target: centro };
    }
    const d = Math.max((WALL_H / 2 + 0.7) / tanV, (WALL_W / 2 + 0.7) / tanH) * (canvasMode === 'wall' ? 1 : 0.8);
    return { pos: new THREE.Vector3(0, 0.6, THREE.MathUtils.clamp(d, 16, 92)), target: new THREE.Vector3(0, 0, 0) };
  }

  /** Los paneles avisan cuánto tapan; la vista se corre para que la obra quede al centro de lo que sí se ve. */
  public ponMargen(m: { arriba: number; derecha: number; abajo: number; izquierda: number }) {
    const igual = (Object.keys(m) as (keyof typeof m)[]).every((k) => Math.abs(m[k] - this.margen[k]) < 1);
    if (igual) return;
    this.margen = m;
    this.correVista();
    if (!this.camaraLibre) this.syncCameraToViewport(false);
  }

  private correVista() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const m = this.margen;
    this.camera.setViewOffset(w, h, (m.derecha - m.izquierda) / 2, (m.abajo - m.arriba) / 2, w, h);
  }

  private syncCameraToViewport(immediate: boolean) {
    const frame = this.computeIdealCameraFraming(this.camera.aspect, this.settings.canvasMode);
    this.targetCamPos.copy(frame.pos);
    this.targetControlsCenter.copy(frame.target);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = Math.min(0.011, 0.3 / Math.max(24, frame.pos.z));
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

  /**
   * Mover: el botón izquierdo o un dedo giran la vista. Pintando, eso pinta, y la
   * vista se gira con el botón derecho o con dos dedos. Al salir, la cámara se
   * queda donde está, para pintar por detrás.
   */
  public setOrbitMode(enabled: boolean) {
    this.orbitMode = enabled;
    const { MOUSE, TOUCH } = THREE;
    this.controls.mouseButtons = { LEFT: enabled ? MOUSE.ROTATE : null, MIDDLE: MOUSE.DOLLY, RIGHT: enabled ? MOUSE.PAN : MOUSE.ROTATE };
    this.controls.touches = { ONE: enabled ? TOUCH.ROTATE : null, TWO: enabled ? TOUCH.DOLLY_PAN : TOUCH.DOLLY_ROTATE };
  }

  public resetCamera() {
    this.volviendo = true;
    this.camaraLibre = false;
    this.syncCameraToViewport(false);
  }

  public triggerShakeEffect() {
    this.canShakeTimer = 0.55;
    this.canPressure = 1.0;
    this.triggerFloorPulse('#FDCC0D');
    this.emitTelemetry(true);
  }

  public triggerFloorPulse(hexColor: string) {
    this.lugares.pulsa(hexColor);
    this.fondo.pulsa();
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
      this.apuntaExterno(0, res.x, res.y, THREE.MathUtils.mapLinear(this.settings.wallDistance, 8, 42, 1, -1));
      if (!this.taller.en3D) this.targetHitPos.set(res.x, res.y, 0);
    }

    this.externalSpraying = isSpraying;
    this.externalPressure = pressureMod;
  }

  /** El dedo en el teléfono: `x` y `y` de −1 a 1 en lo que se ve de la obra. */
  public updateFromPad(x: number, y: number, isSpraying: boolean) {
    const px = THREE.MathUtils.clamp(x, -1, 1);
    const py = THREE.MathUtils.clamp(y, -1, 1);
    this.apuntaExterno(0, px * WALL_W * 0.44, py * WALL_H * 0.46, THREE.MathUtils.mapLinear(this.settings.wallDistance, 8, 42, 1, -1));
    if (!this.taller.en3D) this.targetHitPos.set(px * (WALL_W / 2 - 0.2), py * (WALL_H / 2 - 0.2), 0);
    this.targetCanQuat.identity();
    this.externalSpraying = isSpraying;
    this.externalPressure = 1;
  }

  /** El teléfono y las manos apuntan en metros de muro; las obras 3D lo quieren en la parte libre de la vista. */
  private apuntaExterno(canal: 0 | 1, x: number, y: number, prof: number) {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const m = this.margen;
    const nx = THREE.MathUtils.clamp(x / (WALL_W * 0.44), -1, 1);
    const ny = THREE.MathUtils.clamp(y / (WALL_H * 0.46), -1, 1);
    this.ndc[canal].set(((m.izquierda - m.derecha) + nx * (w - m.izquierda - m.derecha)) / w, ((m.abajo - m.arriba) + ny * (h - m.arriba - m.abajo)) / h);
    this.prof[canal] = THREE.MathUtils.clamp(prof, -1, 1);
  }

  public updateFromHands(hands: TrackedHandFrame[]) {
    const h0 = hands.find((h) => h.slot === 0);
    const h1 = hands.find((h) => h.slot === 1);

    if (h0 && h0.detected) {
      const wx = (h0.nx - 0.5) * WALL_W;
      const wy = (0.5 - h0.ny) * WALL_H;
      this.apuntaExterno(0, wx, wy, THREE.MathUtils.mapLinear(h0.nz, 0.08, 0.32, -1, 1));
      if (!this.taller.en3D) {
        this.targetHitPos.set(THREE.MathUtils.clamp(wx, -WALL_W / 2 + 0.2, WALL_W / 2 - 0.2), THREE.MathUtils.clamp(wy, -WALL_H / 2 + 0.2, WALL_H / 2 - 0.2), 0);
      }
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
      this.apuntaExterno(1, wx2, wy2, THREE.MathUtils.mapLinear(h1.nz, 0.08, 0.32, -1, 1));
      if (!this.taller.en3D) {
        this.secondaryTargetHit.set(THREE.MathUtils.clamp(wx2, -WALL_W / 2 + 0.2, WALL_W / 2 - 0.2), THREE.MathUtils.clamp(wy2, -WALL_H / 2 + 0.2, WALL_H / 2 - 0.2), 0);
      }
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
    if (this.taller.en3D) {
      const ok = this.taller.obra.empiezaCine();
      if (ok) this.triggerFloorPulse('#00DDFF');
      this.emitTelemetry(true);
      return ok;
    }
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
    this.taller.pieza.paraCine();
    this.taller.aire.paraCine();
    if (!this.replayActive) return;
    this.replayActive = false;
    this.replayQueue = [];
    this.sprayEngine.endStroke();
    this.callbacks.onSprayAudio?.(false, this.settings, 0);
    this.emitTelemetry(true);
  }

  /**
   * Loads a multi-layered Spatialgineers SGX Street Mural (or 360° 3D Sculpture Coat in asset3d mode) via animated timelapse replay!
   */
  public loadDemoMural(): boolean {
    this.stopReplay();
    this.triggerFloorPulse('#FDCC0D');
    if (this.taller.en3D) {
      const ok = this.taller.demo();
      this.emitTelemetry(true);
      return ok;
    }
    const rawDabs = this.sprayEngine.buildSgxDemoSequence();
    this.sprayEngine.clear(false);
    this.replayQueue = rawDabs;
    this.replayIndex = 0;
    this.replayAccumulator = 0;
    this.replayActive = true;
    this.emitTelemetry(true);
    return true;
  }

  public undo(): boolean {
    this.stopReplay();
    const ok = this.taller.en3D ? this.taller.obra.deshace() : this.sprayEngine.undo();
    if (!this.taller.en3D) this.apuntaMuro();
    this.emitTelemetry(true);
    return ok;
  }

  public redo(): boolean {
    this.stopReplay();
    const ok = this.taller.en3D ? this.taller.obra.rehace() : this.sprayEngine.redo();
    if (!this.taller.en3D) this.apuntaMuro();
    this.emitTelemetry(true);
    return ok;
  }

  /** Limpia la obra que se está viendo. Se puede deshacer. */
  public clearAll() {
    this.stopReplay();
    if (this.taller.en3D) this.taller.obra.limpia();
    else {
      this.sprayEngine.clear(false);
      this.apuntaMuro();
    }
    this.emitTelemetry(true);
  }

  /** Todo en blanco y sin historia: el turno que sigue no puede deshacer hasta la obra del anterior. */
  public enBlanco() {
    this.stopReplay();
    this.stopExternalSpray();
    this.taller.pieza.carga([]);
    this.taller.aire.carga([]);
    this.sprayEngine.olvida();
    this.emitTelemetry(true);
  }

  /** Guarda el muro cuando la persona descansa un momento, no en cada trazo. */
  private apuntaMuro() {
    window.clearTimeout(this.guardaMuroEn);
    this.guardaMuroEn = window.setTimeout(() => {
      if (this.disposed) return;
      if (this.replayActive) return this.apuntaMuro();
      if (!this.sprayEngine.getStrokeCount()) void guardaMuro(null);
      else void this.sprayEngine.retrata().then((m) => m && guardaMuro(m));
    }, 1200);
  }

  /** La foto: la escena centrada, sin latas ni guías. El marco lo pone la interfaz. */
  public retrata(videoBg?: HTMLVideoElement | null): HTMLCanvasElement {
    const guias = [this.stencilPreviewMesh, this.reticleGroup, this.laserLine, this.canGroup, this.secondaryCanGroup, this.secondaryReticleGroup, this.secondaryLaserLine, this.plumePoints];
    const antes = guias.map((g) => g.visible);
    guias.forEach((g) => (g.visible = false));
    this.camera.clearViewOffset();
    this.dibuja();

    const out = document.createElement('canvas');
    out.width = this.renderer.domElement.width;
    out.height = this.renderer.domElement.height;
    const ctx = out.getContext('2d')!;
    if (videoBg && this.settings.wallPreset === 'ar_live' && videoBg.videoWidth > 0) {
      const k = Math.max(out.width / videoBg.videoWidth, out.height / videoBg.videoHeight);
      const w = videoBg.videoWidth * k;
      const h = videoBg.videoHeight * k;
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(videoBg, -out.width / 2 - w / 2, (out.height - h) / 2, w, h);
      ctx.restore();
    }
    ctx.drawImage(this.renderer.domElement, 0, 0);

    guias.forEach((g, i) => (g.visible = antes[i]));
    this.correVista();
    return out;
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
        if (p.pos.z < 0.06 && !this.taller.en3D) {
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

  // ==========================================
  // POINTER / RESIZE / CONTEXT EVENTS
  // ==========================================

  private onPointerDown = (e: PointerEvent) => {
    if (e.target !== this.renderer.domElement) return;
    // El segundo dedo es para girar la vista: el primero deja de pintar.
    if (!e.isPrimary) return this.sueltaPuntero();
    if (this.orbitMode || e.button !== 0) return;
    this.stopReplay();
    this.isTransitioningCam = false;
    this.pointerSpraying = true;
    this.updatePointerHit(e);
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.triggerFloorPulse(this.settings.color);
    if (this.taller.en3D) {
      // Un toque rápido también deja su punto, aunque el próximo cuadro tarde.
      this.pinta3D(0, 1);
      this.smoothHitPos.copy(this.targetHitPos);
    } else {
      this.smoothHitPos.copy(this.targetHitPos);
      const { u, v } = this.resolvePrimaryPaintUV();
      if (!this.wasSpraying) this.sprayEngine.beginStroke(u, v, this.settings.stencil, true, 0);
      this.sprayEngine.spraySegment(u, v, this.settings, 1.0, this.canPressure, true, true, 0);
    }
    this.wasSpraying = true;
    this.emitTelemetry(true);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.orbitMode || this.replayActive || !e.isPrimary) return;
    this.updatePointerHit(e);
    if (this.pointerSpraying && !this.taller.en3D) {
      this.smoothHitPos.lerp(this.targetHitPos, 0.65);
      const { u, v } = this.resolvePrimaryPaintUV();
      this.sprayEngine.spraySegment(u, v, this.settings, 1.0, this.canPressure, true, false, 0);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    this.sueltaPuntero();
    if (this.renderer.domElement.hasPointerCapture(e.pointerId)) this.renderer.domElement.releasePointerCapture(e.pointerId);
  };

  private sueltaPuntero() {
    if (!this.pointerSpraying) return;
    this.pointerSpraying = false;
    if (this.wasSpraying && !this.externalSpraying) {
      this.wasSpraying = false;
      this.cierraTrazo(0);
    }
  }

  private cierraTrazo(canal: 0 | 1) {
    if (this.taller.en3D) this.taller.suelta(canal);
    else {
      this.sprayEngine.endStroke(canal);
      this.apuntaMuro();
      this.avisaTrazo(this.settings.color, 1000);
    }
    this.emitTelemetry(true);
  }

  /** Apunta y pinta un cuadro en la obra 3D. Devuelve si la lata le da a algo. */
  private pinta3D(canal: 0 | 1, fuerza: number): boolean {
    const m = this.apunta3D(canal);
    if (!m) return false;
    this.pintoExterno = !this.pointerSpraying;
    const segunda = canal === 1 && this.settings.dualHandDifferentColor;
    this.taller.pinta(canal, m, fuerza * (0.55 + this.canPressure * 0.45), segunda ? this.settings.secondaryColor : this.settings.color);
    return m.toca;
  }

  private apunta3D(canal: 0 | 1): Mira | null {
    const m = this.taller.apunta(canal, this.ndc[canal].x, this.ndc[canal].y, this.prof[canal]);
    this.miras[canal] = m;
    if (m) (canal === 0 ? this.targetHitPos : this.secondaryTargetHit).copy(m.mundo);
    return m;
  }

  private resolvePrimaryPaintUV(): { u: number; v: number } {
    return {
      u: THREE.MathUtils.clamp((this.targetHitPos.x + WALL_W / 2) / WALL_W, 0, 1),
      v: THREE.MathUtils.clamp((this.targetHitPos.y + WALL_H / 2) / WALL_H, 0, 1),
    };
  }

  private updatePointerHit(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.taller.en3D) {
      this.ndc[0].set(ndcX, ndcY);
      this.prof[0] = THREE.MathUtils.mapLinear(this.settings.wallDistance, 8, 42, 1, -1);
      return;
    }

    _mouse.set(ndcX, ndcY);
    _raycaster.setFromCamera(_mouse, this.camera);
    _wallPlane.constant = 0;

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
    this.composer?.setSize(w, h);
    this.correVista();
    if (!this.camaraLibre) this.syncCameraToViewport(true);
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
      isReplaying: this.replayActive || this.taller.obra.enCine,
      canPressure: this.canPressure,
      strokeCount: this.taller.en3D ? this.taller.obra.cuantos : this.sprayEngine.getStrokeCount(),
      recordedCount: this.sprayEngine.getRecordedDabs().length,
      canUndo: this.taller.en3D ? this.taller.obra.puedeDeshacer : this.sprayEngine.canUndo(),
      canRedo: this.taller.en3D ? this.taller.obra.puedeRehacer : this.sprayEngine.canRedo(),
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

    // Una obra corta va a paso de mano; una larga se aprieta para caber en diez segundos.
    this.replayAccumulator += Math.min(rawDt, 0.35) * Math.max(95, this.replayQueue.length / 10);
    const count = Math.max(1, Math.min(120, Math.floor(this.replayAccumulator)));
    this.replayAccumulator -= count;

    let lastDab: RecordedDab | null = null;
    for (let i = 0; i < count && this.replayIndex < this.replayQueue.length; i++) {
      const dab = this.replayQueue[this.replayIndex++];
      lastDab = dab;
      const merged: SpraySettings = {
        ...this.settings,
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
    this.lugares.avanza(this.elapsedTime);
    if (this.settings.canvasMode === 'asset3d' && this.settings.assetAutoRotate) this.assetTurntableGroup.rotation.y += dt * 0.55;
    if (Math.abs(this.giro) > 0.0005) {
      const paso = this.giro * (1 - Math.exp(-8 * dt));
      this.giro -= paso;
      this.assetTurntableGroup.rotation.y += paso;
    }
    const en3D = this.taller.en3D;
    if (en3D && !this.replayActive) {
      this.apunta3D(0);
      if (this.secondaryActive) this.apunta3D(1);
    }
    const cine = this.taller.obra.avanza(dt);
    if (cine) {
      this.targetHitPos.copy(this.settings.canvasMode === 'asset3d' ? cine.punto.applyMatrix4(this.taller.tarima.matrixWorld) : cine.punto);
      this.canBodyMat.color.set(cine.color);
    } else if (this.enCine) {
      this.canBodyMat.color.set(this.settings.color);
      this.callbacks.onReplayComplete?.();
      this.emitTelemetry(true);
    }
    this.enCine = !!cine;

    const alpha = 1 - Math.exp(-18 * dt);

    // Handle active Timelapse Replay
    if (this.replayActive) {
      this.stepTimelapseReplay(rawDt);
    }

    // 1. Smoothly damp hit cursor, stencil projection & 3D spray can
    this.smoothHitPos.lerp(this.targetHitPos, alpha);
    this.reticleGroup.position.set(this.smoothHitPos.x, this.smoothHitPos.y, this.smoothHitPos.z + 0.12);
    this.poseReticula(this.reticleGroup, this.miras[0]);
    if (this.stencilPreviewMesh.visible) {
      if (en3D) {
        const c = this.taller.carton(this.miras[0]);
        this.stencilPreviewMesh.scale.setScalar(c ? c.radio / 2 : 0.0001);
        if (c) {
          this.stencilPreviewMesh.position.copy(c.pos);
          this.stencilPreviewMesh.quaternion.setFromRotationMatrix(_mat.makeBasis(c.u, c.v, _v3.crossVectors(c.u, c.v)));
        }
      } else if (!this.settings.stencilLocked) {
        this.stencilPreviewMesh.position.set(this.smoothHitPos.x, this.smoothHitPos.y, 0.06);
      }
    }

    const spec = CAP_SPECS[this.settings.capType];
    const retScale = THREE.MathUtils.clamp(
      0.55 * this.settings.size * spec.spreadMultiplier * (0.7 + this.settings.wallDistance / 36),
      0.35,
      3.0
    );
    const escalaMira = en3D ? this.taller.radioDelChorro / 0.35 : retScale;
    this.reticleGroup.scale.setScalar(escalaMira);

    const canOffsetZ = THREE.MathUtils.clamp(this.settings.wallDistance * 0.22, 2.2, 6.2);
    if (en3D) this.sitioDeLata(this.smoothHitPos, 1, _v3);
    else _v3.set(this.smoothHitPos.x + 0.4, this.smoothHitPos.y - 1.15, this.smoothHitPos.z + canOffsetZ);
    this.canPos.lerp(_v3, 1 - Math.exp(-(en3D ? 22 : 12) * dt));
    if (en3D) this.targetCanQuat.copy(this.camera.quaternion);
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
      this.poseReticula(this.secondaryReticleGroup, this.miras[1]);
      this.secondaryReticleGroup.scale.setScalar(escalaMira);
      if (en3D) {
        this.sitioDeLata(this.secondarySmoothHit, -1, _v3);
        this.secondaryTargetQuat.copy(this.camera.quaternion);
      } else _v3.set(this.secondarySmoothHit.x - 0.4, this.secondarySmoothHit.y - 1.15, this.secondarySmoothHit.z + canOffsetZ);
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
    if (isSpraying || this.secondarySpraying) this.pintoDosManos = this.secondarySpraying && this.externalSpraying;

    if (isSpraying) {
      if (!this.wasSpraying) this.triggerFloorPulse(this.settings.color);
      if (en3D) this.pinta3D(0, pressureMod);
      else {
        const { u, v } = this.resolvePrimaryPaintUV();
        if (!this.wasSpraying) this.sprayEngine.beginStroke(u, v, this.settings.stencil, true, 0);
        this.sprayEngine.spraySegment(u, v, this.settings, pressureMod, this.canPressure, true, !this.wasSpraying, 0);
      }

      this.canPressure = Math.max(0.35, this.canPressure - dt * 0.045);
      this.emitPlumeParticles(nozzleWorld, this.smoothHitPos, dt, this.settings.color);
    } else if (this.wasSpraying) {
      this.cierraTrazo(0);
    }

    // 2B. Simultaneous 2nd-Hand AR Spray Execution (Channel 1)
    const isSpraying2 = showSecondary && this.secondarySpraying;
    if (isSpraying2) {
      const secColor = this.settings.dualHandDifferentColor ? this.settings.secondaryColor : this.settings.color;
      const isFirst2 = !this.secondaryWasSpraying;
      if (isFirst2) this.triggerFloorPulse(secColor);
      if (en3D) this.pinta3D(1, this.secondaryPressure);
      else {
        const u2 = THREE.MathUtils.clamp((this.secondarySmoothHit.x + WALL_W / 2) / WALL_W, 0, 1);
        const v2 = THREE.MathUtils.clamp((this.secondarySmoothHit.y + WALL_H / 2) / WALL_H, 0, 1);
        if (isFirst2) this.sprayEngine.beginStroke(u2, v2, this.settings.stencil, !isSpraying, 1);
        this.sprayEngine.spraySegment(u2, v2, { ...this.settings, color: secColor }, this.secondaryPressure, this.canPressure, true, isFirst2, 1);
      }
      const nozzle2 = _v2.set(0, 1.39, -0.14).applyMatrix4(this.secondaryCanGroup.matrixWorld);
      this.emitPlumeParticles(nozzle2, this.secondarySmoothHit, dt, secColor);
    } else if (this.secondaryWasSpraying) {
      this.cierraTrazo(1);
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
    this.sprayPointLight.position.copy(this.smoothHitPos).addScaledVector(en3D && this.miras[0] ? this.miras[0].normal : _z, 2.4);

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
    this.aguantaLaVista();
    if (this.volviendo) {
      this.taller.alFrente(1 - Math.exp(-7 * dt));
      this.volviendo = this.isTransitioningCam;
    }
    if (this.conFondo) {
      this.camera.updateMatrixWorld();
      this.taller.tarima.updateWorldMatrix(true, false);
      const enMuro = this.settings.canvasMode === 'wall';
      this.fondo.ponBulto(enMuro ? this.wallMesh.geometry : this.taller.sombra);
      this.fondo.mueve(dt, this.camera, enMuro ? this.wallMesh.matrixWorld : this.taller.tarima.matrixWorld);
    }

    // 5. Render Frame
    this.taller.material.uniforms.uScale.value = this.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.dibuja();
    this.emitTelemetry(false);
    this.cuidaElRitmo(rawDt);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  /** Si el equipo no da, baja de a un escalón: primero los píxeles, después el brillo. */
  private cuidaElRitmo(dt: number) {
    if (this.calidad !== 'auto' || this.isSoftwareGl || document.hidden || dt > 0.5) return;
    this.lentos = dt > 0.034 ? this.lentos + dt : Math.max(0, this.lentos - dt * 2);
    if (this.lentos < 2.5) return;
    this.lentos = 0;
    if (this.renderer.getPixelRatio() > 1) this.renderer.setPixelRatio(1);
    else this.ponBrillo(false);
    this.onResize();
  }

  private ponBrillo(si: boolean) {
    if (!this.composer || !this.pasoBrillo || !this.pasoSimple || this.pasoBrillo.enabled === si) return;
    if (si) this.composer.addPass(this.pasoBrillo);
    else this.composer.removePass(this.pasoBrillo);
    this.pasoBrillo.enabled = si;
    this.pasoBrillo.renderToScreen = si;
    this.pasoSimple.enabled = !si;
    this.pasoSimple.renderToScreen = !si;
  }

  /** Lo que escogió la persona en Ajustes. En auto, baja solo si el equipo no da. */
  public ponCalidad(c: 'auto' | 'alta' | 'ligera') {
    if (this.calidad === c) return;
    this.calidad = c;
    this.lentos = 0;
    if (!this.isSoftwareGl) this.renderer.setPixelRatio(c === 'ligera' ? 1 : Math.min(window.devicePixelRatio, c === 'alta' ? 2 : 1.75));
    this.ponBrillo(c !== 'ligera');
    this.onResize();
  }

  /** En las obras 3D la mira se acuesta en la superficie. */
  private poseReticula(g: THREE.Group, m: Mira | null) {
    if (!this.taller.en3D || !m) return void g.quaternion.identity();
    g.position.copy(g === this.reticleGroup ? this.smoothHitPos : this.secondarySmoothHit).addScaledVector(m.normal, 0.05);
    g.quaternion.slerp(_qr.setFromUnitVectors(_z, m.normal), 0.4);
    g.visible = !this.orbitMode && !this.enCine;
  }

  /** La lata va entre el ojo y la pared, abajo y a un lado, para no tapar lo que se pinta. */
  private sitioDeLata(hit: THREE.Vector3, lado: 1 | -1, sale: THREE.Vector3) {
    const k = THREE.MathUtils.clamp(this.camera.position.distanceTo(hit) / 24, 0.45, 1.3);
    sale.set(1.35 * lado * k, -1.9 * k, 0).applyQuaternion(this.camera.quaternion).add(hit);
    sale.addScaledVector(_dir.subVectors(this.camera.position, hit).normalize(), 3.4 * k);
  }

  public dispose() {
    this.disposed = true;
    window.clearTimeout(this.guardaMuroEn);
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
    this.taller.destruye();
    this.lugares.suelta();
    this.fondo.suelta();
    this.composer?.dispose();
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
