import * as THREE from 'three';

/**
 * Official Spatialgineers SGX Shader Suite (adapted from summit.spatialgineers.com/mcp `sgx-shaders`):
 * 1. Multi-Ripple SGX Technical Floor Shader (up to 4 simultaneous radial ripples + pillar color tint)
 * 2. SGX Energy Dome Shader (`DOME_ENERGY_FRAG` with constant-bound 4-octave FBM noise in active pillar fxPair)
 * 3. SGX Fresnel Core Shell Shader (flowing holographic plasma bands around the 3D SGX Icon GLB)
 */
export function createSgxFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPulseTimes: { value: [-10, -10, -10, -10] },
      uPulseColors: {
        value: [
          new THREE.Color('#00DDFF'),
          new THREE.Color('#FDCC0D'),
          new THREE.Color('#32527B'),
          new THREE.Color('#00DDFF'),
        ],
      },
      uGridColor: { value: new THREE.Color('#32527B') },
      uAccentColor: { value: new THREE.Color('#FDCC0D') },
      uNightFactor: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulseTimes[4];
      uniform vec3 uPulseColors[4];
      uniform vec3 uGridColor;
      uniform vec3 uAccentColor;
      uniform float uNightFactor;

      varying vec3 vWorldPos;

      float gridLine(vec2 coord, float spacing, float thickness) {
        vec2 p = abs(fract(coord / spacing - 0.5) - 0.5) / (thickness / spacing);
        float line = min(p.x, p.y);
        return 1.0 - clamp(line, 0.0, 1.0);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float dist = length(xz);
        float fade = smoothstep(48.0, 6.0, dist);
        if (fade <= 0.001) discard;

        // Primary 2m and fine 0.5m engineering grid
        float major = gridLine(xz, 2.0, 0.045);
        float minor = gridLine(xz, 0.5, 0.018) * 0.35;

        // Up to 4 simultaneous expanding radial telemetry ripples (constant-bound loop)
        vec3 rippleCol = vec3(0.0);
        float rippleEnergy = 0.0;
        for (int i = 0; i < 4; i++) {
          float age = uTime - uPulseTimes[i];
          if (age >= 0.0 && age < 2.6) {
            float waveRadius = age * 14.5;
            float ringDist = abs(dist - waveRadius);
            float ring = smoothstep(1.9, 0.0, ringDist) * (1.0 - age / 2.6);
            rippleCol += uPulseColors[i] * ring * 1.15;
            rippleEnergy += ring;
          }
        }

        // Subtle ambient breathing scan wave
        float scan = smoothstep(0.92, 1.0, sin(dist * 0.35 - uTime * 1.1)) * 0.18;

        vec3 baseCol = mix(uGridColor, uAccentColor, uNightFactor * 0.32);
        vec3 col = baseCol * (major * 0.85 + minor);
        col += rippleCol;
        col += uAccentColor * (scan * major + rippleEnergy * major * 0.55);

        float alpha = clamp((major * 0.55 + minor * 0.35 + rippleEnergy * 0.5) * fade, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * SGX Energy Dome Shader (`DOME_ENERGY_FRAG` from `sgx-shaders`)
 * Unrolled 4-octave value-noise FBM with gentle domain drift in active pillar fxPair colors.
 */
export function createSgxEnergyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#FDCC0D') },
      uColorB: { value: new THREE.Color('#00DDFF') },
      uIntensity: { value: 0.42 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uIntensity;

      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm4(vec2 p) {
        float v = 0.0;
        v += 0.5000 * vnoise(p); p *= 2.02;
        v += 0.2500 * vnoise(p); p *= 2.03;
        v += 0.1250 * vnoise(p); p *= 2.01;
        v += 0.0625 * vnoise(p);
        return v;
      }

      void main() {
        vec2 uv = vec2(atan(vDir.x, vDir.z) * 0.9, vDir.y * 2.4);
        float t = uTime * 0.08;
        float n1 = fbm4(uv * 2.2 + vec2(t, -t * 0.6));
        float n2 = fbm4(uv * 3.4 + vec2(n1 * 1.15 - t * 0.5, n1 * 0.9 + t * 0.4));

        // Subtle atmospheric horizon band so the graffiti wall stays crisp and high-contrast
        float horizonMask = smoothstep(-0.35, 0.22, vDir.y) * smoothstep(0.96, 0.2, vDir.y);
        vec3 col = mix(uColorB * 0.45, uColorA * 0.72, smoothstep(0.32, 0.76, n2));
        float energy = smoothstep(0.36, 0.84, n2) * horizonMask * uIntensity;
        gl_FragColor = vec4(col * energy, clamp(energy * 1.15, 0.0, 0.85));
      }
    `,
  });
}

/**
 * SGX Fresnel Core Shell Shader (from `sgx-shaders`) — glowing plasma bands orbiting the 3D SGX Icon.
 */
export function createSgxFresnelShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#FDCC0D') },
      uColorB: { value: new THREE.Color('#00DDFF') },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormalW), normalize(vViewDir))), 2.6);
        float bands = 0.5 + 0.5 * sin(vLocalPos.y * 8.0 - uTime * 2.4 + vLocalPos.x * 3.0);
        vec3 col = mix(uColorB, uColorA, bands);
        float alpha = clamp(fresnel * (0.45 + bands * 0.55), 0.0, 0.85);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
