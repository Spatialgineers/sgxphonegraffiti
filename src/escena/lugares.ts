import * as THREE from 'three';

export const PISO = -7.14;
const AZUL = '#010510';
const RAYA = '#305090';

/** Un batey de hexágonos que sale de código: lo que se ve mientras llega el lugar, o si el Almacén no contesta. */
export class Lugares {
  readonly grupo = new THREE.Group();
  readonly bruma = '#05080f';
  puesto: 'batey' | null = 'batey';
  private readonly piso = new THREE.Mesh(new THREE.CircleGeometry(92, 64), materialBatey());
  private ola = 0;

  constructor() {
    this.piso.rotation.x = -Math.PI / 2;
    this.piso.position.y = PISO + 0.02;
    this.piso.renderOrder = -5;
    this.grupo.add(this.piso);
  }

  pon(): void {
    this.puesto = 'batey';
  }
  quita(): void {
    this.puesto = null;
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

  suelta(): void {
    this.piso.geometry.dispose();
    this.piso.material.dispose();
  }
}

/** Hexágonos hasta donde da la vista y dos aros de luz en el centro. */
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
