import * as THREE from 'three';

/** Direction of the key light, shared with the scene so paint and model agree. */
export const KEY_LIGHT = new THREE.Vector3(0.45, 0.75, 0.6).normalize();

/**
 * One material for every stroke. Each particle is a small disc lying on the
 * surface: the fragment shader intersects the point sprite with the plane of
 * its normal, so paint foreshortens and follows the shape of the model.
 */
export function createSprayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 500 },
      uKey: { value: KEY_LIGHT },
      /** Cuánta luz hay en el lugar: de noche solo queda encendido el neón. */
      uLuz: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec4 aColor;
      attribute vec4 aNormal;
      uniform float uScale;
      uniform vec3 uKey;
      varying vec4 vColor;
      varying vec3 vN;
      varying vec3 vL;
      varying float vFinish;
      varying float vFlat;
      vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
      void main() {
        vColor = vec4(toLinear(aColor.rgb), aColor.a);
        vFinish = aNormal.w;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFlat = step(0.3, length(aNormal.xyz));
        vN = vFlat > 0.5 ? normalize(normalMatrix * aNormal.xyz) : vec3(0.0, 0.0, 1.0);
        vL = normalize((viewMatrix * vec4(uKey, 0.0)).xyz);
        // Seen from behind or edge-on, the particle is hidden by its own surface.
        float facing = dot(vN, normalize(-mv.xyz));
        gl_PointSize = facing < 0.04 ? 0.0 : max(aSize * uScale / -mv.z, 1.5);
        gl_Position = projectionMatrix * mv;
        // Nudge towards the camera so paint never fights the surface it sits on.
        vec4 near = projectionMatrix * vec4(mv.xyz * (1.0 - 0.02 / length(mv.xyz) * vFlat), 1.0);
        gl_Position.z = near.z / near.w * gl_Position.w;
        if (facing < 0.04) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLuz;
      varying vec4 vColor;
      varying vec3 vN;
      varying vec3 vL;
      varying float vFinish;
      varying float vFlat;
      void main() {
        vec2 p = vec2(gl_PointCoord.x * 2.0 - 1.0, 1.0 - gl_PointCoord.y * 2.0);
        vec3 n = normalize(vN);
        float z = vFlat * -dot(n.xy, p) / max(n.z, 0.2);
        float d = length(vec3(p, z));
        float a = (1.0 - smoothstep(0.55, 1.0, d)) * vColor.a;
        if (a < 0.02) discard;
        float lit = max(dot(n, vL), 0.0);
        vec3 mate = vColor.rgb * (0.3 + 0.95 * lit);
        vec3 h = normalize(vL + vec3(0.0, 0.0, 1.0));
        vec3 metal = vColor.rgb * (0.22 + 0.7 * lit) + mix(vColor.rgb, vec3(1.0), 0.5) * pow(max(dot(n, h), 0.0), 26.0) * 1.1;
        // El tubo: su color al máximo y lo que le falte de blanco para prender el brillo, también en azul o violeta.
        vec3 puro = vColor.rgb / max(max(vColor.r, max(vColor.g, vColor.b)), 0.05) * 1.7 * (0.35 + 0.65 * smoothstep(0.0, 0.2, max(vColor.r, max(vColor.g, vColor.b))));
        vec3 neon = puro + max(0.0, 1.15 - dot(puro, vec3(0.2126, 0.7152, 0.0722))) * 0.62;
        vec3 c = vFinish > 0.75 ? neon : (vFinish > 0.25 ? metal : mix(vColor.rgb * 0.85, mate, vFlat)) * uLuz;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}
