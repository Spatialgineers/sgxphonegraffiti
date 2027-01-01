import * as THREE from 'three';
import { armaPieza, cargaDeAlmacen, cargaDeArchivo, cargaDeUrl, type PiezaLista } from '../almacen/carga';
import * as obras from '../almacen/obras';
import { createSprayMaterial } from '../pintura/material';
import { PALETAS } from '../pintura/paletas';
import { Pintura3D, type Canal, type Trazo } from '../pintura/pintura3d';
import { huecoDe } from '../pintura/plantillas';
import { base, norm, radioDe, type Pincel, type Plantilla, type V3 } from '../pintura/spray';
import { esDelAlmacen, PAINTABLE_ASSET_LIST, type PaintableAssetId, type SpraySettings } from '../types/graffiti';
import { buildProcedural3DSprayCanAsset, SGX_BRAND_MODELS, SGX_PILLARS } from './sgxPillars3d';

export type EstadoPieza = 'cargando' | 'lista' | 'error';

/** A dónde apunta una lata: en el espacio de la obra (para pintar) y en el de la escena (para dibujar la mira). */
export interface Mira {
  mira: V3;
  ojo: V3;
  mundo: THREE.Vector3;
  normal: THREE.Vector3;
  toca: boolean;
}

interface Ancla {
  centro: V3;
  /** Hacia dónde miraba quien la puso. */
  f: V3;
}

const AIRE = 'aire';
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _ndc = new THREE.Vector2();
const _rayo = new THREE.Raycaster();
const _plano = new THREE.Plane();

/**
 * Todo lo que se pinta en tres dimensiones: la pieza en su tarima (del Almacén,
 * de la marca o un archivo tuyo) y los trazos en el aire. El muro va aparte, en
 * SprayCanvasEngine.
 */
export class Taller3D {
  readonly tarima = new THREE.Group();
  readonly material = createSprayMaterial();
  readonly pieza: Pintura3D;
  readonly aire: Pintura3D;
  private lista: PiezaLista | null = null;
  private id: PaintableAssetId | null = null;
  private turno = 0;
  private archivo: File | null = null;
  private ajustes!: SpraySettings;
  private distancia: [number, number] = [22, 22];
  private sello: [Plantilla | null, Plantilla | null] = [null, null];
  private ancla: Ancla | null = null;
  private ultima: Mira | null = null;
  private alCentro = false;
  private enDemo = false;

  constructor(
    private readonly camara: THREE.PerspectiveCamera,
    private readonly foco: THREE.Vector3,
    private readonly avisa: { pieza(e: EstadoPieza): void; encuadra(): void; trazo(color: string, n: number): void },
  ) {
    const guarda = (obra: () => string) => ({
      alPoner: (t: Parameters<typeof obras.guarda>[1]) => {
        void obras.guarda(obra(), t);
      },
      alPintar: (t: Trazo) => {
        if (!this.enDemo) this.avisa.trazo(t.color, t.hecho.count);
      },
      alQuitar: (ids: string[]) => void obras.quita(ids),
    });
    this.pieza = new Pintura3D(this.material, guarda(() => this.id ?? 'sin-pieza'));
    this.aire = new Pintura3D(this.material, guarda(() => AIRE));
    this.tarima.add(this.pieza.grupo);
    void obras.obraDe(AIRE).then((t) => t.length && !this.aire.cuantos && this.aire.carga(t));
  }

  get en3D(): boolean {
    return this.ajustes.canvasMode !== 'wall';
  }
  get obra(): Pintura3D {
    return this.ajustes.canvasMode === 'asset3d' ? this.pieza : this.aire;
  }
  /** Lo que hay que encuadrar, en la escena. */
  get bulto(): { centro: THREE.Vector3; medio: THREE.Vector3 } | null {
    if (this.ajustes.canvasMode !== 'asset3d' || !this.lista) return null;
    return { centro: this.lista.centro.clone().add(this.tarima.position), medio: this.lista.medio };
  }

  /** Gira lo que se está pintando, para verlo por detrás sin mover el sitio. */
  gira(rad: number): void {
    if (this.ajustes.canvasMode === 'asset3d') this.tarima.rotation.y += rad;
    else if (this.ajustes.canvasMode === 'spatial3d') this.aire.grupo.rotation.y += rad;
  }
  /** Vuelve al frente, poco a poco. */
  alFrente(k: number): void {
    for (const g of [this.tarima, this.aire.grupo]) g.rotation.y = Math.atan2(Math.sin(g.rotation.y), Math.cos(g.rotation.y)) * (1 - k);
  }
  get sombra(): THREE.BufferGeometry | null {
    return this.ajustes.canvasMode === 'asset3d' ? (this.lista?.geometria ?? null) : null;
  }

  aplica(s: SpraySettings): void {
    const antes = this.ajustes;
    this.ajustes = s;
    this.pieza.grupo.visible = s.canvasMode === 'asset3d';
    this.tarima.visible = s.canvasMode === 'asset3d';
    this.aire.grupo.visible = s.canvasMode === 'spatial3d';
    if (s.canvasMode === 'asset3d' && s.assetId !== this.id) void this.trae(s.assetId);
    else if (this.lista && antes) {
      if (antes.assetFinish !== s.assetFinish) this.lista.ponAcabado(s.assetFinish, this.acento());
      if (antes.assetWireframe !== s.assetWireframe) this.lista.ponLineas(s.assetWireframe, this.acento());
    }
    if (antes && (antes.canvasMode !== s.canvasMode || antes.assetId !== s.assetId)) this.ancla = null;
    if (!s.stencilLocked) this.ancla = null;
    else if (this.en3D && !this.ancla) this.fijaAncla();
  }

  private acento(): string {
    return PAINTABLE_ASSET_LIST.find((a) => a.id === this.id)?.accentHex ?? '#00DDFF';
  }

  async traeArchivo(f: File): Promise<void> {
    const antes = this.archivo;
    this.archivo = f;
    await this.trae('custom_model');
    if (this.lista) return;
    this.archivo = antes;
    throw new Error('No abrió');
  }

  vuelveA(id: PaintableAssetId): void {
    if (this.ajustes.canvasMode === 'asset3d') void this.trae(id);
    else this.id = null;
  }

  /** Vuelve a pedir la pieza, si la anterior no bajó. */
  reintenta(): void {
    if (this.id) void this.trae(this.id);
  }

  private async trae(id: PaintableAssetId): Promise<void> {
    const turno = ++this.turno;
    this.id = id;
    this.pieza.carga([]);
    this.lista?.objeto.removeFromParent();
    this.lista?.suelta();
    this.lista = null;
    this.avisa.pieza('cargando');
    try {
      const pide = (): Promise<PiezaLista> => {
        if (esDelAlmacen(id)) return cargaDeAlmacen(id.slice(2));
        if (id === 'spray_can') return Promise.resolve(armaPieza(buildProcedural3DSprayCanAsset()));
        if (id === 'custom_model') return this.archivo ? cargaDeArchivo(this.archivo) : Promise.reject(new Error('Sin archivo'));
        return cargaDeUrl(id === 'sgx_icon' ? SGX_BRAND_MODELS.icon : SGX_PILLARS.find((p) => p.id === id)!.glb);
      };
      const [lista, trazos] = await Promise.all([pide(), id === 'custom_model' ? [] : obras.obraDe(id)]);
      if (turno !== this.turno) return lista.suelta();
      this.lista = lista;
      lista.ponAcabado(this.ajustes.assetFinish, this.acento());
      if (this.ajustes.assetWireframe) lista.ponLineas(true, this.acento());
      this.tarima.add(lista.objeto);
      this.pieza.carga(trazos);
      this.avisa.pieza('lista');
      this.avisa.encuadra();
    } catch (e) {
      if (turno !== this.turno) return;
      console.error('No bajó la pieza', id, e);
      this.avisa.pieza('error');
    }
  }

  /** Dónde cae el rayo de una lata. `prof` va de −1 (lejos) a 1 (cerca) y solo cuenta en el aire. */
  apunta(canal: Canal, x: number, y: number, prof: number): Mira | null {
    _rayo.setFromCamera(_ndc.set(x, y), this.camara);
    const { origin, direction } = _rayo.ray;
    if (this.ajustes.canvasMode === 'spatial3d') {
      this.camara.getWorldDirection(_d);
      const lejos = this.camara.position.distanceTo(this.foco) * 0.35;
      _p.copy(this.foco).addScaledVector(_d, -prof * lejos);
      if (!_rayo.ray.intersectPlane(_plano.setFromNormalAndCoplanarPoint(_d, _p), _q)) return null;
      // Los trazos del aire también giran: se guardan en su propio espacio.
      this.aire.grupo.updateMatrixWorld();
      _m.copy(this.aire.grupo.matrixWorld).invert();
      const m: Mira = { mira: _p.copy(_q).applyMatrix4(_m).toArray(), ojo: _o.copy(origin).applyMatrix4(_m).toArray(), mundo: _q.clone(), normal: _d.clone().negate(), toca: true };
      if (canal === 0) this.ultima = m;
      return m;
    }
    if (!this.lista) return null;
    // La tarima gira: el ojo y el rayo pasan al espacio de la pieza, y ahí se queda la pintura.
    this.tarima.updateMatrixWorld();
    _m.copy(this.tarima.matrixWorld).invert();
    _o.copy(origin).applyMatrix4(_m);
    _d.copy(direction).transformDirection(_m);
    const h = this.lista.superficie.cast(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z);
    if (h) this.distancia[canal] = h.d;
    _p.copy(_o).addScaledVector(_d, this.distancia[canal]);
    const normal = h ? new THREE.Vector3(h.nx, h.ny, h.nz) : _d.clone().negate();
    const m: Mira = {
      mira: _p.toArray(),
      ojo: _o.toArray(),
      mundo: _p.clone().applyMatrix4(this.tarima.matrixWorld),
      normal: normal.transformDirection(this.tarima.matrixWorld),
      toca: !!h,
    };
    if (canal === 0) this.ultima = m;
    return m;
  }

  /** Un cuadro de pintura. Con `color`, el de la segunda mano. */
  pinta(canal: Canal, m: Mira, fuerza: number, color = this.ajustes.color): void {
    const s = this.ajustes;
    if (!this.obra.pintando(canal)) {
      this.sello[canal] = s.stencil !== 'none' && !this.ancla ? this.plantilla({ centro: m.mira, f: rumbo(m) }) : null;
      this.obra.empieza(canal, this.pincel(color), s.canvasMode === 'asset3d' ? this.lista!.superficie : null);
    }
    const plantilla = this.ancla ? this.plantilla(this.ancla) : this.sello[canal];
    this.obra.tira(canal, s.symmetry, { mira: m.mira, ojo: m.ojo, fuerza, plantilla });
  }

  suelta(canal: Canal): void {
    this.pieza.termina(canal);
    this.aire.termina(canal);
  }

  private pincel(color: string): Pincel {
    const s = this.ajustes;
    return { cap: s.capType, color, radio: radioDe(s.capType, s.size, s.wallDistance), presion: s.pressure, dispersion: s.scatter, goteo: s.dripIntensity };
  }

  get radioDelChorro(): number {
    const s = this.ajustes;
    return radioDe(s.capType, s.size, s.wallDistance) * Math.max(s.scatter, 0.6);
  }

  /* ---- plantillas ---- */
  private get radioPlantilla(): number {
    return 2.1 * (this.ajustes.stencilScale || 1) * (0.65 + this.ajustes.size * 0.45);
  }

  private plantilla(a: Ancla): Plantilla | null {
    const s = this.ajustes;
    if (s.stencil === 'none') return null;
    const [u, v] = base(a.f);
    const g = THREE.MathUtils.degToRad(-s.stencilAngle);
    const c = Math.cos(g);
    const e = Math.sin(g);
    const mezcla = (p: V3, i: number, q: V3, j: number): V3 => [p[0] * i + q[0] * j, p[1] * i + q[1] * j, p[2] * i + q[2] * j];
    return { centro: a.centro, u: mezcla(u, c, v, e), v: mezcla(v, c, u, -e), radio: this.radioPlantilla, deja: huecoDe(s.stencil, s.customTagText) };
  }

  /** La próxima vez que se fije, irá al centro de la vista y no a donde apunta la lata. */
  prefiereCentro(si: boolean): void {
    this.alCentro = si;
  }

  private fijaAncla(): void {
    // Si la lata no le está dando a la pieza, la plantilla va al centro: fuera de ella no sirve.
    const m = this.alCentro || !this.ultima?.toca ? this.enElCentro() : this.ultima;
    if (m) this.ancla = { centro: m.mira, f: rumbo(m) };
  }

  private enElCentro(): Mira | null {
    const b = this.bulto;
    if (!b) return this.apunta(0, 0, 0, 0);
    // Una puerta o un hueco en el medio: se prueba un poco más arriba.
    for (const alza of [0, 0.3, 0.55, -0.4]) {
      const n = this.tarima.localToWorld(new THREE.Vector3(this.lista!.centro.x, this.lista!.centro.y + this.lista!.medio.y * alza, this.lista!.centro.z)).project(this.camara);
      const m = this.apunta(0, n.x, n.y, 0);
      if (m?.toca && _p.fromArray(m.mira).distanceTo(_o.fromArray(m.ojo)) < _o.distanceTo(this.lista!.centro)) return m;
    }
    return this.apunta(0, 0, 0, 0);
  }

  /** Dónde dibujar el cartón de la plantilla: fijo en su sitio o siguiendo la lata. */
  carton(m: Mira | null): { pos: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; radio: number } | null {
    const a = this.ancla ?? (m && { centro: m.mira, f: rumbo(m) });
    const p = a && this.plantilla(a);
    if (!p) return null;
    const M = this.ajustes.canvasMode === 'asset3d' ? this.tarima.matrixWorld : this.aire.grupo.matrixWorld;
    return {
      pos: new THREE.Vector3(...p.centro).addScaledVector(new THREE.Vector3(...a.f), -0.25).applyMatrix4(M),
      u: new THREE.Vector3(...p.u).transformDirection(M),
      v: new THREE.Vector3(...p.v).transformDirection(M),
      radio: p.radio,
    };
  }

  /* ---- demostración: tres bandas alrededor, con los colores de la careta ---- */
  demo(): boolean {
    const s = this.ajustes;
    const enPieza = s.canvasMode === 'asset3d';
    if (enPieza && !this.lista) return false;
    const colores = PALETAS[1].colores;
    const alto = enPieza ? this.lista!.medio.y : 4.5;
    const centro = enPieza ? this.lista!.centro : new THREE.Vector3(0, 0, 0);
    const radio = enPieza ? Math.max(this.lista!.medio.x, this.lista!.medio.z) : 5;
    const N = 260;
    this.enDemo = true;
    [-0.55, 0.05, 0.62].forEach((nivel, k) => {
      const pincel: Pincel = { cap: k === 1 ? 'neon_uv' : 'fat', color: colores[[1, 3, 4][k]][0], radio: 0.52, presion: 0.95, dispersion: 0.9, goteo: 0 };
      this.obra.empieza(0, pincel, enPieza ? this.lista!.superficie : null);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const y = centro.y + alto * (nivel + Math.sin(a * 5 + k) * 0.13);
        const mira: V3 = enPieza ? [centro.x, y, centro.z] : [Math.sin(a) * radio, y, Math.cos(a) * radio];
        const ojo: V3 = [centro.x + Math.sin(a) * radio * 3.2, y, centro.z + Math.cos(a) * radio * 3.2];
        // El chorro se mide en la piel de la pieza, no en su eje.
        if (enPieza) for (let j = 0; j < 3; j++) mira[j] += (ojo[j] - mira[j]) * 0.12 * (radio > 0 ? 1 : 0);
        this.obra.tira(0, 'off', { mira, ojo }, i * 16);
      }
      this.obra.termina(0);
    });
    this.enDemo = false;
    return this.obra.empiezaCine(7);
  }

  destruye(): void {
    this.turno++;
    this.pieza.suelta();
    this.aire.suelta();
    this.lista?.suelta();
    this.material.dispose();
  }
}

const rumbo = (m: Mira): V3 => norm([m.mira[0] - m.ojo[0], m.mira[1] - m.ojo[1], m.mira[2] - m.ojo[2]]);
