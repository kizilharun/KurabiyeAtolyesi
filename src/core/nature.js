import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { addWind, maskedTint, paint, canvasTexture, radialTexture, rng, damp } from './utils.js';

const M4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const P = new THREE.Vector3();

const tf = (geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) => {
  M4.compose(P.set(...p), Q.setFromEuler(E.set(...r)), S.set(...s));
  return geo.applyMatrix4(M4);
};

/* ------------------------------------------------------------------ ÇİMEN */

/**
 * GPU'da rüzgârla salınan, karakter yaklaşınca kenara eğilen çimen yaprakları.
 * place(i) → { x, y, z, h } döndürür; null dönerse o örnek atlanır.
 */
export function createGrass({ count, place, uniforms, base = '#4f7a3a', tip = '#b9d77e', tip2 = '#e6e59a', width = 0.055 }) {
  const blade = new THREE.BufferGeometry();
  const w = width;
  const pos = new Float32Array([-w, 0, 0, w, 0, 0, -w * 0.6, 0.5, 0, w * 0.6, 0.5, 0, 0, 1, 0]);
  blade.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);

  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index;
  geo.attributes.position = blade.attributes.position;

  const offsets = [];
  const params = [];
  const r = rng(7);
  let n = 0;
  for (let i = 0; i < count; i++) {
    const p = place(i, r);
    if (!p) continue;
    offsets.push(p.x, p.y, p.z);
    params.push(p.h, r() * Math.PI * 2, r(), (r() - 0.5) * 0.15);
    n++;
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(offsets), 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(new Float32Array(params), 4));
  geo.instanceCount = n;

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uBase: { value: new THREE.Color(base) },
        uTip: { value: new THREE.Color(tip) },
        uTip2: { value: new THREE.Color(tip2) },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aParams;
      uniform float uTime;
      uniform vec3 uChar;
      varying float vH;
      varying float vVar;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        float h = p.y;
        p.y *= aParams.x;
        p.x *= 0.7 + aParams.x;
        float c = cos(aParams.y), s = sin(aParams.y);
        p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
        vec3 world = aOffset + p;
        float wind = sin(uTime * 1.7 + aOffset.x * 0.42 + aOffset.z * 0.31) * 0.55
                   + sin(uTime * 3.3 + aOffset.x * 1.7 + aOffset.z) * 0.15;
        vec2 bend = vec2(wind * 0.22 + aParams.w, wind * 0.08);
        vec2 d = world.xz - uChar.xz;
        float dl = length(d);
        float push = (1.0 - smoothstep(0.0, 0.85, dl)) * 0.6;
        bend += (d / max(dl, 0.001)) * push;
        world.xz += bend * h * h * aParams.x;
        world.y -= length(bend) * h * h * 0.35 * aParams.x;
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vH = h;
        vVar = aParams.z;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uTip, uTip2;
      varying float vH;
      varying float vVar;
      #include <fog_pars_fragment>
      void main() {
        vec3 tip = mix(uTip, uTip2, vVar * vVar);
        vec3 col = mix(uBase * (0.75 + vVar * 0.3), tip, smoothstep(0.0, 1.0, vH));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uTime = uniforms.uTime;
  mat.uniforms.uChar = uniforms.uChar;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------------------------------------------------------------- ÇİÇEKLER */

function petalRing(count, len, wid, thick, tilt, y, mask = 1, color = '#ffffff') {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const g = new THREE.SphereGeometry(1, 6, 3);
    tf(g, { s: [len, thick, wid] });
    tf(g, { p: [len * 0.95, 0, 0] });
    tf(g, { r: [0, 0, tilt] });
    tf(g, { r: [0, a, 0] });
    tf(g, { p: [0, y, 0] });
    parts.push(paint(g, color, mask));
  }
  return parts;
}
const stem = (h, r = 0.012, color = '#6f9a4f') => paint(tf(new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1), { p: [0, h / 2, 0] }), color, 0);
const leaf = (y, a, len = 0.12, color = '#7fae5c') => // yaprak: düşük çözünürlük yeterli
  paint(tf(tf(new THREE.SphereGeometry(1, 6, 4), { s: [len, 0.008, 0.035], p: [len * 0.9, 0, 0] }), { r: [0, a, 0.5], p: [0, y, 0] }), color, 0);

/** Bir çiçek başını kameraya doğru (+z) hafifçe eğer */
const faceCam = (parts, y, tilt = 0.75) => parts.map((g) => tf(tf(tf(g, { p: [0, -y, 0] }), { r: [tilt, 0, 0] }), { p: [0, y, 0] }));

export function flowerGeometries() {
  const H = 0.42;
  const daisy = mergeGeometries([
    stem(H),
    leaf(0.12, 0.4),
    leaf(0.2, 3.4),
    ...faceCam([...petalRing(13, 0.055, 0.018, 0.006, 0.12, H), paint(tf(new THREE.SphereGeometry(0.03, 10, 6), { p: [0, H + 0.006, 0], s: [1, 0.55, 1] }), '#f4c542', 0)], H),
  ]);

  const cosmos = mergeGeometries([
    stem(H * 1.15, 0.01),
    leaf(0.15, 1.2, 0.1),
    ...faceCam(
      [...petalRing(8, 0.07, 0.04, 0.008, 0.18, H * 1.15), paint(tf(new THREE.SphereGeometry(0.022, 8, 6), { p: [0, H * 1.15 + 0.01, 0] }), '#e8b33a', 0)],
      H * 1.15,
      0.6,
    ),
  ]);

  const cupPts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    cupPts.push(new THREE.Vector2(Math.sin(t * Math.PI * 0.95) * 0.055 * (1 - t * 0.25) + 0.002, t * 0.12));
  }
  const tulip = mergeGeometries([
    stem(H * 1.1, 0.013),
    paint(tf(new THREE.SphereGeometry(1, 6, 4), { s: [0.03, 0.2, 0.008], p: [0.03, 0.15, 0], r: [0, 0, -0.25] }), '#78a957', 0),
    paint(tf(new THREE.SphereGeometry(1, 6, 4), { s: [0.03, 0.17, 0.008], p: [-0.03, 0.13, 0], r: [0, 1.2, 0.3] }), '#78a957', 0),
    paint(tf(new THREE.LatheGeometry(cupPts, 8), { p: [0, H * 1.1 - 0.01, 0] }), '#ffffff', 1),
  ]);

  const lav = [stem(H * 1.3, 0.008, '#7a9a5e')];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const a = i * 2.4;
    const r = 0.012;
    const g = new THREE.IcosahedronGeometry(0.024 * (1 - t * 0.5), 0);
    tf(g, { p: [Math.cos(a) * r, H * 1.3 - 0.18 + t * 0.2, Math.sin(a) * r] });
    lav.push(paint(g, '#ffffff', 1));
  }
  const lavender = mergeGeometries(lav);

  const pom = mergeGeometries([stem(H * 1.25, 0.009), leaf(0.1, 2.2, 0.14), paint(tf(new THREE.IcosahedronGeometry(0.07, 1), { p: [0, H * 1.25 + 0.04, 0] }), '#ffffff', 1)]);

  // gül: iç içe yaprak katmanları
  const roseParts = [];
  [0.06, 0.045, 0.03].forEach((r, k) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.6;
      const g = new THREE.SphereGeometry(1, 6, 4, 0, Math.PI);
      tf(g, { s: [r, r * 0.9, r * 0.5] });
      tf(g, { r: [-0.35 - k * 0.2, a, 0], p: [Math.cos(a) * r * 0.5, 0.02 + k * 0.012, Math.sin(a) * r * 0.5] });
      roseParts.push(paint(g, '#ffffff', 1));
    }
  });
  const rose = mergeGeometries([stem(H * 1.05, 0.011, '#5f8c45'), leaf(0.18, 0.9), leaf(0.24, 4.0), ...faceCam(roseParts.map((g) => tf(g, { p: [0, H * 1.05, 0] })), H * 1.05, 0.5)]);

  return { daisy, cosmos, tulip, lavender, pom, rose };
}

/** Çiçek tarlası: type → [{x,y,z,s,ry,color}] listesinden InstancedMesh'ler */
export function createFlowerField(lists, uniforms, { shadows = false } = {}) {
  const geos = flowerGeometries();
  const meshes = [];
  for (const [type, items] of Object.entries(lists)) {
    if (!items.length || !geos[type]) continue;
    const mat = maskedTint(addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), uniforms, type === 'lavender' ? 0.5 : 0.35, 1.5));
    const mesh = new THREE.InstancedMesh(geos[type], mat, items.length);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      M4.compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0)), S.setScalar(it.s));
      mesh.setMatrixAt(i, M4);
      mesh.setColorAt(i, c.set(it.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    meshes.push(mesh);
  }
  return meshes;
}

/* ----------------------------------------------------------------- AĞAÇLAR */

export function blob(radius, detail, seed) {
  let g = new THREE.IcosahedronGeometry(radius, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const r = rng(seed);
  const o1 = r() * 10;
  const o2 = r() * 10;
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i);
    const n = Math.sin(P.x * 3 + o1) * Math.sin(P.y * 2.6 + o2) * Math.sin(P.z * 3.1) * 0.12;
    P.multiplyScalar(1 + n);
    p.setXYZ(i, P.x, P.y, P.z);
  }
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
  return g;
}

export function treeGeometry(variant = 0) {
  const r = rng(100 + variant);
  const parts = [];
  const trunkH = 1.6 + variant * 0.4;
  const trunk = new THREE.CylinderGeometry(0.1, 0.18, trunkH, 7);
  tf(trunk, { p: [0, trunkH / 2, 0] });
  parts.push(paint(trunk, '#8a6448', 0));
  // dallar
  for (let i = 0; i < 2; i++) {
    const b = new THREE.CylinderGeometry(0.04, 0.07, 0.9, 5);
    tf(b, { p: [0, 0.45, 0] });
    tf(b, { r: [0, 0, (i ? -1 : 1) * 0.7] });
    tf(b, { p: [0, trunkH * 0.7, 0] });
    parts.push(paint(b, '#8a6448', 0));
  }
  const blobs = 6 + variant * 2;
  for (let i = 0; i < blobs; i++) {
    const a = r() * Math.PI * 2;
    const rad = 0.55 + r() * 0.5;
    const d = i === 0 ? 0 : 0.6 + r() * 0.5;
    const g = blob(rad, 2, variant * 10 + i);
    tf(g, { p: [Math.cos(a) * d, trunkH + 0.5 + r() * 0.9 - d * 0.3, Math.sin(a) * d * 0.8] });
    const shade = 0.82 + r() * 0.3;
    parts.push(paint(g, new THREE.Color(shade, shade, shade), 1));
  }
  return mergeGeometries(parts);
}

export function createTrees(items, uniforms, { variants = 3, castShadow = true } = {}) {
  const meshes = [];
  for (let v = 0; v < variants; v++) {
    const list = items.filter((t) => t.variant % variants === v);
    if (!list.length) continue;
    const mat = maskedTint(addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), uniforms, 0.012, 0.9));
    const mesh = new THREE.InstancedMesh(treeGeometry(v), mat, list.length);
    const c = new THREE.Color();
    list.forEach((t, i) => {
      M4.compose(P.set(t.x, t.y, t.z), Q.setFromEuler(E.set(0, t.ry, 0)), S.setScalar(t.s));
      mesh.setMatrixAt(i, M4);
      mesh.setColorAt(i, c.set(t.color));
    });
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    meshes.push(mesh);
  }
  return meshes;
}

/** Yumuşak çalı kümeleri */
export function createBushes(items, color = '#8bb86b') {
  const geo = blob(1, 2, 3);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const c = new THREE.Color();
  items.forEach((b, i) => {
    M4.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(0, b.ry || 0, 0)), S.set(b.s, b.s * (b.sy || 0.75), b.s));
    mesh.setMatrixAt(i, M4);
    mesh.setColorAt(i, c.set(b.color || color));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/* ----------------------------------------------------------- POLEN / IŞIK */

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

/* -------------------------------------------------------- DÜŞEN YAPRAKLAR */

export class FallingPetals {
  constructor({ count = 120, colors = ['#f9c8d6', '#fde3ea', '#ffffff', '#f6b3c6'], area = [26, 7, 14], size = 0.07 }) {
    const g = new THREE.SphereGeometry(1, 6, 4);
    tf(g, { s: [size, size * 0.12, size * 0.7] });
    // hafif kıvrık yaprak
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + p.getX(i) * p.getX(i) * 6);
    g.computeVertexNormals();
    // ışıksız malzeme: ters ışıkta gri/kahverengi görünmesinler, hep pastel kalsınlar
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), count);
    this.mesh.frustumCulled = false;
    this.area = area;
    const r = rng(9);
    this.items = Array.from({ length: count }, () => ({
      x: (r() - 0.3) * area[0],
      y: r() * area[1],
      z: (r() - 0.5) * area[2],
      vy: 0.25 + r() * 0.35,
      ph: r() * 10,
      rs: (r() - 0.5) * 3,
    }));
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
    this.center = new THREE.Vector3();
  }
  update(dt, t, center) {
    const [ax, ay, az] = this.area;
    this.items.forEach((it, i) => {
      it.y -= it.vy * dt;
      it.x += Math.sin(t * 0.8 + it.ph) * 0.3 * dt + 0.15 * dt;
      if (it.y < 0) {
        it.y = ay;
        it.x = center.x + (Math.random() - 0.3) * ax;
        it.z = center.z + (Math.random() - 0.6) * az;
      }
      if (it.x < center.x - ax * 0.4) it.x += ax;
      if (it.x > center.x + ax * 0.7) it.x -= ax;
      const rx = t * it.rs + it.ph;
      M4.compose(
        P.set(it.x + Math.sin(t * 1.3 + it.ph) * 0.3, it.y, it.z),
        Q.setFromEuler(E.set(Math.sin(rx) * 1.2, rx, Math.cos(rx * 0.7) * 0.8)),
        S.setScalar(1),
      );
      this.mesh.setMatrixAt(i, M4);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- KELEBEK */

const wingTex = (c1, c2) =>
  canvasTexture(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(10, h / 2, 4, 30, h / 2, 110);
    grd.addColorStop(0, c2);
    grd.addColorStop(1, c1);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(4, h / 2);
    g.bezierCurveTo(30, -10, 128, 0, 118, 50);
    g.bezierCurveTo(112, 66, 60, 62, 40, 64);
    g.bezierCurveTo(90, 72, 110, 118, 70, 124);
    g.bezierCurveTo(40, 128, 12, 90, 4, h / 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    [
      [90, 34, 7],
      [70, 100, 6],
      [100, 52, 4],
    ].forEach(([x, y, r]) => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    });
  });

export class Butterfly {
  constructor(seed, colors = ['#f7a8c4', '#fff4d6']) {
    this.group = new THREE.Group();
    const tex = wingTex(colors[0], colors[1]);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.1, toneMapped: false });
    const geo = new THREE.PlaneGeometry(0.22, 0.22);
    geo.translate(0.11, 0, 0);
    this.left = new THREE.Mesh(geo, mat);
    this.right = new THREE.Mesh(geo, mat);
    this.right.scale.x = -1;
    this.left.rotation.x = this.right.rotation.x = -Math.PI / 2;
    this.wingL = new THREE.Group();
    this.wingR = new THREE.Group();
    this.wingL.add(this.left);
    this.wingR.add(this.right);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.09, 3, 6), new THREE.MeshStandardMaterial({ color: '#5a4038' }));
    body.rotation.x = Math.PI / 2;
    this.group.add(this.wingL, this.wingR, body);
    this.seed = seed;
    this.vel = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.prev = new THREE.Vector3();
  }
  update(dt, t, anchor) {
    const k = this.seed;
    this.target.set(
      anchor.x + 1.5 + Math.sin(t * 0.37 + k * 2.1) * 3.2,
      anchor.y + 1.2 + Math.sin(t * 0.9 + k) * 0.5 + Math.sin(t * 2.3 + k * 3) * 0.12,
      anchor.z - 0.8 + Math.cos(t * 0.29 + k * 1.3) * 2.2,
    );
    this.prev.copy(this.group.position);
    this.group.position.x = damp(this.group.position.x, this.target.x, 1.2, dt);
    this.group.position.y = damp(this.group.position.y, this.target.y, 2.4, dt);
    this.group.position.z = damp(this.group.position.z, this.target.z, 1.2, dt);
    const dx = this.group.position.x - this.prev.x;
    const dz = this.group.position.z - this.prev.z;
    if (Math.abs(dx) + Math.abs(dz) > 1e-5) this.group.rotation.y = damp(this.group.rotation.y, Math.atan2(dx, dz), 5, dt);
    const flap = Math.sin(t * 16 + k * 5) * 1.05 + 0.2;
    this.wingL.rotation.x = 0;
    this.wingL.rotation.z = flap;
    this.wingR.rotation.z = -flap;
  }
}

/* ------------------------------------------------------------------ BULUT */

export function cloudTexture(tint = '255,255,255') {
  return canvasTexture(256, 160, (g, w, h) => {
    const r = rng(42);
    for (let i = 0; i < 22; i++) {
      const x = w * 0.18 + r() * w * 0.64;
      const y = h * 0.45 + (r() - 0.5) * h * 0.3;
      const rad = 22 + r() * 40;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `rgba(${tint},0.55)`);
      grd.addColorStop(1, `rgba(${tint},0)`);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export function createSkyClouds({ count = 12, xRange = [-120, 220], y = [45, 110], z = -320, tint, opacity = 0.9, seed = 5 }) {
  const tex = cloudTexture(tint);
  const r = rng(seed);
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, fog: false, depthWrite: false }));
    const sc = 60 + r() * 90;
    s.scale.set(sc, sc * 0.55, 1);
    s.position.set(xRange[0] + r() * (xRange[1] - xRange[0]), y[0] + r() * (y[1] - y[0]), z - r() * 80);
    group.add(s);
  }
  return group;
}

export const glowTexture = () => radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 128, 0.05);
