// Cómo se tomaron La Plaza y el Guild Hall de public/lugares: se abre cada mundo con su propio motor, sin gente ni datos de nadie,
// y se retrata desde un punto. Hall: (0, 2.4, 6). La Plaza: (-1.6, 2.6, 13.6). Cubo de 2048 y salida de 4096 × 2048 (y una de 2048 × 1024 para el celular), en WebP.
// Una foto 360 de una escena de three: cubo en punto flotante → equirectangular, guardado en raíz con su tope (v² × tope).
export function pano360(THREE, r, escena, en, { px = 2048, ancho = 4096, tope = 5, capas = [0, 3], cerca = .05, lejos = 400 } = {}) {
  const rt = new THREE.WebGLCubeRenderTarget(px, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const c = new THREE.CubeCamera(cerca, lejos, rt); c.position.copy(en); c.children.forEach(q => capas.forEach(k => q.layers.enable(k))); escena.add(c); c.updateMatrixWorld(true);
  const xr = r.xr.enabled, ac = r.autoClear; r.autoClear = true; c.update(r, escena); r.autoClear = ac; r.xr.enabled = xr; escena.remove(c);
  const alto = ancho / 2, q = new THREE.WebGLRenderTarget(ancho, alto), s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { c: { value: rt.texture }, t: { value: tope } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform samplerCube c; uniform float t; varying vec2 u; void main(){ float a = (u.x - .5) * 6.28318530718, b = (u.y - .5) * 3.14159265359; vec3 d = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a)); vec3 k = textureCube(c, vec3(-d.x, d.y, -d.z)).rgb; k = vec3(k.r >= 0. ? k.r : 0., k.g >= 0. ? k.g : 0., k.b >= 0. ? k.b : 0.); gl_FragColor = vec4(sqrt(clamp(k / t, 0., 1.)), 1.); }' })));
  r.setRenderTarget(q); r.render(s, cam); const B = new Uint8Array(ancho * alto * 4); r.readRenderTargetPixels(q, 0, 0, ancho, alto, B); r.setRenderTarget(null);
  const k = document.createElement('canvas'); k.width = ancho; k.height = alto; const g = k.getContext('2d'), I = g.createImageData(ancho, alto); for (let y = 0; y < alto; y++) I.data.set(B.subarray((alto - 1 - y) * ancho * 4, (alto - y) * ancho * 4), y * ancho * 4); g.putImageData(I, 0, 0); return k.toDataURL('image/png');
}
