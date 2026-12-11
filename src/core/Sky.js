import * as THREE from 'three';

/** Yumuşak gradyan gökyüzü + güneş parıltısı. Kamerayı takip eden büyük bir küre. */
export function createSky({ top, horizon, bottom, sun = '#fff3d6', sunDir = new THREE.Vector3(0.3, 0.35, -1), sunSize = 0.035, sunGlow = 0.45 }) {
  const uniforms = {
    uTop: { value: new THREE.Color(top) },
    uHorizon: { value: new THREE.Color(horizon) },
    uBottom: { value: new THREE.Color(bottom) },
    uSun: { value: new THREE.Color(sun) },
    uSunDir: { value: sunDir.clone().normalize() },
    uSunSize: { value: sunSize },
    uSunGlow: { value: sunGlow },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_Position.z = gl_Position.w; // her zaman en arkada
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uBottom, uSun, uSunDir;
      uniform float uSunSize, uSunGlow;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.85, h), 0.75));
        col = mix(col, uBottom, smoothstep(0.0, -0.25, h));
        float d = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        col += uSun * pow(d, 18.0) * uSunGlow;
        col += uSun * smoothstep(1.0 - uSunSize * 0.12, 1.0 - uSunSize * 0.1, d) * 0.6;
        // çok hafif dithering — gradyan bantlarını yok eder
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        col += (n - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.toneMapped = false;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.follow = true;
  return mesh;
}
