import * as THREE from 'three';
import { radialTexture, rng } from './utils.js';

/* ------------------------------------------------- UN TOZU / IŞIK ZERRELERİ */

export function createMotes({ count, box, uniforms, color = '#fff2b8', size = 9, seed = 3, additive = true, rise = 0.1 }) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3);
  const rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = box.min.x + r() * (box.max.x - box.min.x);
    pos[i * 3 + 1] = box.min.y + r() * (box.max.y - box.min.y);
    pos[i * 3 + 2] = box.min.z + r() * (box.max.z - box.min.z);
    rnd[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: uniforms.uTime,
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size * Math.min(devicePixelRatio, 1.75) },
      uRise: { value: rise },
      uH: { value: box.max.y - box.min.y },
      uY0: { value: box.min.y },
    },
    vertexShader: /* glsl */ `
      attribute float aRnd;
      uniform float uTime, uSize, uRise, uH, uY0;
      varying float vA;
      void main() {
        vec3 p = position;
        float t = uTime * (0.4 + aRnd * 0.6);
        p.x += sin(t + aRnd * 30.0) * 0.6;
        p.z += cos(t * 0.8 + aRnd * 20.0) * 0.4;
        p.y = uY0 + mod(p.y - uY0 + uTime * uRise * (0.5 + aRnd), uH);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.5 + aRnd) * (8.0 / -mv.z);
        float edge = smoothstep(0.0, 0.15, (p.y - uY0) / uH) * smoothstep(1.0, 0.8, (p.y - uY0) / uH);
        vA = (0.45 + 0.55 * sin(uTime * 2.0 + aRnd * 40.0)) * edge;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(uColor, a * a * vA);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}


export const glowTexture = () => radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 128, 0.05);
