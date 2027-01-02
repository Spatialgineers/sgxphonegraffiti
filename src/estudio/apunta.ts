/**
 * A dónde apunta el teléfono (o la tableta) cuando es la lata. Junta dos cosas:
 * lo que se gira y lo que se mueve de sitio. Da igual cómo se aguante (de pie,
 * acostado, casi plano) y hacia dónde mire la persona: todo se mide contra la
 * gravedad y contra hacia dónde apuntaba al centrar. Sin pantalla, para probarlo.
 */
type V = [number, number, number];
const G = Math.PI / 180;
const punto = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Grados que cruzan de la mitad a la orilla. */
const ANCHO = 24 * G;
const ALTO = 17 * G;
/** Metros de mano que cruzan de la mitad a la orilla. */
const MANO_X = 0.3;
const MANO_Y = 0.22;
/** Más que esto es agitar la lata, no moverla. */
const AGITA = 16;

/** Del aparato al mundo, como lo define la norma: z hacia arriba. Filas x, y, z del mundo. */
function matriz(alpha: number, beta: number, gamma: number): [V, V, V] {
  const [a, b, c] = [alpha * G, beta * G, gamma * G];
  const [cA, sA, cB, sB, cC, sC] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [
    [cA * cC - sA * sB * sC, -cB * sA, cC * sA * sB + cA * sC],
    [cC * sA + cA * sB * sC, cA * cB, sA * sC - cA * cC * sB],
    [-cB * sC, sB, cB * cC],
  ];
}

export class Apunta {
  x = 0;
  y = 0;
  private m: [V, V, V] | null = null;
  /** La flecha que sale del aparato hacia la pantalla, medida al centrar. */
  private flecha: V | null = null;
  private frente: V = [0, 1, 0];
  private der: V = [1, 0, 0];
  private giro = [0, 0];
  private mano = [0, 0];
  private vel = [0, 0];
  private quieto = 0;
  private sordo = 0;

  /** Aquí es el centro. */
  centra(): void {
    this.flecha = null;
    this.mano = [0, 0];
    this.vel = [0, 0];
    this.x = this.y = 0;
  }

  /** `pantalla`: cuánto está virada la pantalla, en grados. Solo hace falta si el aparato está casi plano. */
  gira(alpha: number, beta: number, gamma: number, pantalla = 0): void {
    const m = (this.m = matriz(alpha, beta, gamma));
    if (!this.flecha) {
      // De pie, la flecha sale por detrás; plano, por el borde de arriba.
      const s = Math.sin(pantalla * G);
      const c = Math.cos(pantalla * G);
      let h: V = [-m[0][2], -m[1][2], 0];
      if (Math.hypot(h[0], h[1]) < 0.3) h = [m[0][0] * s + m[0][1] * c, m[1][0] * s + m[1][1] * c, 0];
      const l = Math.hypot(h[0], h[1]) || 1;
      this.frente = h = [h[0] / l, h[1] / l, 0];
      this.der = [h[1], -h[0], 0];
      this.flecha = [0, 1, 2].map((i) => m[0][i] * h[0] + m[1][i] * h[1]) as V;
    }
    const f = this.flecha;
    const p: V = [punto(m[0], f), punto(m[1], f), punto(m[2], f)];
    this.giro = [Math.atan2(punto(p, this.der), punto(p, this.frente)) / ANCHO, Math.asin(Math.max(-1, Math.min(1, p[2]))) / ALTO];
    this.suma();
  }

  /** `a`: aceleración sin gravedad. `g`: con gravedad; solo dice el signo, que en iPhone y iPad va al revés. */
  empuja(a: V, g: V | null, dt: number): void {
    const m = this.m;
    if (!m || !this.flecha || !(dt > 0) || dt > 0.2) return;
    if (Math.hypot(...a) > AGITA) {
      this.vel = [0, 0];
      this.sordo = 0.35;
      return;
    }
    if ((this.sordo -= dt) > 0) return;
    const signo = g && punto(m[2], g) < 0 ? -1 : 1;
    const w: V = [punto(m[0], a) * signo, punto(m[1], a) * signo, punto(m[2], a) * signo];
    const va = [punto(w, this.der), w[2]];
    this.quieto = Math.hypot(va[0], va[1]) < 0.18 ? this.quieto + dt : 0;
    // Un sensor nunca marca cero: si lleva un rato sin empuje, la mano está quieta.
    if (this.quieto > 0.22) this.vel = [0, 0];
    else
      for (const i of [0, 1]) {
        const v = (this.vel[i] + va[i] * dt) * Math.exp(-dt / 1.6);
        this.mano[i] += ((this.vel[i] + v) / 2) * dt * (1 / (i ? MANO_Y : MANO_X));
        this.vel[i] = v;
      }
    this.suma();
  }

  /** En la orilla, el centro se corre con la mano: al devolverse, la lata responde enseguida. */
  private suma(): void {
    const q = [0, 1].map((i) => {
      const v = this.giro[i] + this.mano[i];
      const r = Math.max(-1, Math.min(1, v));
      this.mano[i] -= v - r;
      return r;
    });
    [this.x, this.y] = q;
  }
}
