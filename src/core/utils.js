import * as THREE from 'three';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Kare hızından bağımsız yumuşak yaklaşım */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const dampV3 = (v, target, lambda, dt) => v.lerp(target, 1 - Math.exp(-lambda * dt));

/** Tekrarlanabilir rastgele sayı üreteci */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Basit, düzgün 2B gürültü (sinüs toplamı) — arazi için yeterli ve hızlı */
export const softNoise = (x, z) =>
  Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.7) * 0.5 +
  Math.sin(z * 0.13 + x * 0.05) * 0.35 +
  Math.sin((x + z) * 0.31) * 0.12 +
  Math.sin(x * 0.53 - z * 0.41) * 0.06;

export const isMobile = () => matchMedia('(pointer: coarse)').matches || innerWidth < 760;

export function canvasTexture(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Yumuşak radyal ışık lekesi (parıltı, gölge, polen) */
export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128, stop = 0) {
  return canvasTexture(size, size, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, inner);
    if (stop) grd.addColorStop(stop, inner);
    grd.addColorStop(1, outer);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

/** Köşeleri yuvarlatılmış alfa maskesi (ürün görselleri için) */
export function roundedMask(radius = 0.06, size = 512) {
  return canvasTexture(
    size,
    size,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      const r = radius * w;
      g.beginPath();
      g.roundRect(0, 0, w, h, r);
      g.fill();
    },
    { srgb: false },
  );
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function heartShape(size = 1) {
  const s = new THREE.Shape();
  const k = size / 10;
  s.moveTo(0, -3 * k);
  s.bezierCurveTo(-1 * k, -5 * k, -9 * k, -3.5 * k, -8 * k, 2 * k);
  s.bezierCurveTo(-7.4 * k, 5.5 * k, -2.5 * k, 6.5 * k, 0, 3 * k);
  s.bezierCurveTo(2.5 * k, 6.5 * k, 7.4 * k, 5.5 * k, 8 * k, 2 * k);
  s.bezierCurveTo(9 * k, -3.5 * k, 1 * k, -5 * k, 0, -3 * k);
  return s;
}

/** Sahnedeki her şeyi serbest bırakır (dünya değişiminde bellek sızıntısını önler) */
export function disposeScene(scene) {
  const seen = new Set();
  scene.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) {
      seen.add(o.geometry);
      o.geometry.dispose();
    }
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const k in m) {
        const v = m[k];
        if (v && v.isTexture && !v.userData.shared && !seen.has(v)) {
          seen.add(v);
          v.dispose();
        }
      }
      if (m.uniforms) {
        for (const u of Object.values(m.uniforms)) {
          if (u.value && u.value.isTexture && !u.value.userData.shared) u.value.dispose();
        }
      }
      m.dispose();
    }
  });
}

/** Rüzgâr salınımı: yerel y yüksekliğine göre bükülen instanced bitkiler */
export function addWind(material, uniforms, amp = 0.08, freq = 1.6) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
          float sway = sin(uTime * ${freq.toFixed(2)} + ip.x * 0.35 + ip.z * 0.27) + 0.4 * sin(uTime * ${(freq * 2.3).toFixed(2)} + ip.x * 0.9);
          float bend = max(position.y, 0.0);
          transformed.x += sway * ${amp.toFixed(3)} * bend * bend;
          transformed.z += cos(uTime * ${(freq * 0.8).toFixed(2)} + ip.z * 0.4) * ${(amp * 0.5).toFixed(3)} * bend * bend;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => `wind-${amp}-${freq}`;
  return material;
}

/** BufferGeometry'ye tek renkli vertex rengi + (opsiyonel) taç yaprağı maskesi ekler */
export function paint(geo, color, mask = 0) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  const m = new Float32Array(n).fill(mask);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('tintMask', new THREE.BufferAttribute(m, 1));
  if (geo.index) return geo.toNonIndexed();
  return geo;
}

/**
 * instanceColor'u sadece tintMask=1 olan köşelere uygular (ör. sapı yeşil kalan,
 * taç yaprakları her örnekte farklı renk alan çiçekler).
 */
export function maskedTint(material) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.(shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tintMask;')
      .replace(
        '#include <color_vertex>',
        `vColor = vec4( 1.0 );
        #ifdef USE_COLOR
          vColor.rgb *= color.rgb;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(vColor.rgb, vColor.rgb * instanceColor.rgb, tintMask);
        #endif`,
      );
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '-tint';
  return material;
}
