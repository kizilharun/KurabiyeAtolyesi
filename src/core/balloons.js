import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heartShape } from './utils.js';

const M4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const P = new THREE.Vector3();

let _geo = null;
/** Damla formunda balon (yarıçap ~1, düğüm en altta y≈-1.2) */
export function balloonGeometry() {
  if (_geo) return _geo;
  const pts = [];
  // Düşük ama pürüzsüz çözünürlük: balon başına ~500 üçgen (yüzlerce örnek çiziliyor)
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI;
    const y = -Math.cos(th) * 1.13;
    const r = Math.sin(th) * (0.86 - 0.14 * Math.cos(th)); // alt kısım daha dar
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  const body = new THREE.LatheGeometry(pts, 18);
  const knot = new THREE.CylinderGeometry(0.035, 0.11, 0.12, 6, 1, true);
  knot.translate(0, -1.17, 0);
  const knot2 = new THREE.SphereGeometry(0.06, 6, 3);
  knot2.translate(0, -1.24, 0);
  // LatheGeometry kendi pürüzsüz normalleriyle gelir; yeniden hesaplamıyoruz (köşeli görünür)
  _geo = mergeGeometries([body.toNonIndexed(), knot.toNonIndexed(), knot2.toNonIndexed()]);
  _geo.userData.shared = true;
  return _geo;
}

export function latexMaterial(extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.36, // kadife parlaklığı (sheen) yerine biraz daha mat: piksel başına çok daha ucuz
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.1,
    ...extra,
  });
}
export function pearlMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    iridescence: 0.85,
    iridescenceIOR: 1.35,
    iridescenceThicknessRange: [180, 520],
    envMapIntensity: 1.6,
  });
}
export function chromeMaterial() {
  return new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.8 });
}

// Tüm balon grupları aynı malzemeleri paylaşır: daha az shader/durum değişimi
let _mats = null;
function sharedMaterials() {
  if (!_mats || _mats.latex.userData.disposed) {
    _mats = { latex: latexMaterial(), pearl: pearlMaterial(), chrome: chromeMaterial() };
    for (const m of Object.values(_mats)) m.addEventListener('dispose', () => (m.userData.disposed = true));
  }
  return _mats;
}

/**
 * Balon alanı. items: { x,y,z, s, color, kind: 'latex'|'pearl'|'chrome', string: uzunluk|0, bob: genlik, phase, rise }
 * Hareketli balonlar her karede güncellenir (sallanma + ip).
 */
export class BalloonField {
  constructor(items, { dynamic = true, stringColor = '#e9c3d1', castShadow = false } = {}) {
    this.items = items;
    this.dynamic = dynamic;
    this.group = new THREE.Group();
    const geo = balloonGeometry();
    const kinds = sharedMaterials();
    this.meshes = {};
    const c = new THREE.Color();
    for (const [kind, mat] of Object.entries(kinds)) {
      const list = items.filter((it) => (it.kind || 'latex') === kind);
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => {
        it._mesh = mesh;
        it._i = i;
        mesh.setColorAt(i, c.set(it.color));
      });
      mesh.castShadow = castShadow;
      mesh.frustumCulled = false;
      this.meshes[kind] = mesh;
      this.group.add(mesh);
    }
    const withString = items.filter((it) => it.string > 0);
    this.stringItems = withString;
    if (withString.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(withString.length * 4 * 3), 3));
      this.strings = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: stringColor, transparent: true, opacity: 0.75 }));
      this.strings.frustumCulled = false;
      this.group.add(this.strings);
    }
    this.update(0, 0, true);
    if (!dynamic) {
      // Sabit grup: bir kez yerleştir, ekran dışındaysa hiç çizme
      for (const m of Object.values(this.meshes)) {
        m.computeBoundingSphere();
        m.frustumCulled = true;
      }
    }
  }

  update(dt, t, force = false) {
    if (!this.dynamic && !force) return;
    const sp = this.strings?.geometry.attributes.position;
    let si = 0;
    for (const it of this.items) {
      const ph = it.phase || 0;
      const bob = it.bob ?? 0.08;
      let y = it.y + Math.sin(t * 0.9 + ph) * bob;
      if (it.rise) {
        it._y = (it._y ?? it.y) + it.rise * dt;
        if (it._y > it.top) it._y = it.bottom;
        y = it._y + Math.sin(t * 0.9 + ph) * bob;
      }
      const sway = Math.sin(t * 0.7 + ph * 1.3) * (it.sway ?? 0.06);
      const x = it.x + sway;
      const z = it.z + Math.cos(t * 0.6 + ph) * (it.sway ?? 0.06) * 0.6;
      const rz = -sway * 0.8 + (it.rz || 0);
      const s = it.s * (1 + Math.sin(t * 1.6 + ph * 2) * 0.008);
      M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(it.rx || 0, ph, rz)), S.set(s, s, s));
      it._mesh.setMatrixAt(it._i, M4);
      if (it.string > 0 && sp) {
        // düğümden aşağı hafif kavisli ip
        const kx = x + Math.sin(rz) * 1.24 * s;
        const ky = y - Math.cos(rz) * 1.24 * s;
        const ex = it.anchor ? it.anchor.x : x - sway * 2;
        const ey = it.anchor ? it.anchor.y : ky - it.string;
        const ez = it.anchor ? it.anchor.z : z;
        const mx = (kx + ex) / 2 + Math.sin(t * 1.1 + ph) * 0.06;
        const my = (ky + ey) / 2;
        const mz = (z + ez) / 2;
        sp.setXYZ(si * 4, kx, ky, z);
        sp.setXYZ(si * 4 + 1, mx, my, mz);
        sp.setXYZ(si * 4 + 2, mx, my, mz);
        sp.setXYZ(si * 4 + 3, ex, ey, ez);
        si++;
      }
    }
    for (const m of Object.values(this.meshes)) m.instanceMatrix.needsUpdate = true;
    if (sp) sp.needsUpdate = true;
  }
}

/** Organik balon kemeri: z ekseninde patikayı aşan yarım daire */
export function archItems({ x, y, z, radius = 1.7, legs = 0.6, palette, rand, density = 1, scale = 1, axis = 'z' }) {
  const items = [];
  const steps = Math.round(46 * density);
  const L = legs * 2 + Math.PI * radius;
  for (let i = 0; i <= steps; i++) {
    const s = (i / steps) * L;
    let a;
    let py;
    let pz;
    if (s < legs) {
      py = s;
      pz = -radius;
    } else if (s < legs + Math.PI * radius) {
      a = Math.PI - (s - legs) / radius;
      py = legs + Math.sin(a) * radius;
      pz = Math.cos(a) * radius;
    } else {
      py = legs - (s - legs - Math.PI * radius);
      pz = radius;
    }
    const n = 3;
    for (let k = 0; k < n; k++) {
      const big = rand() < 0.3;
      const sz = (big ? 0.28 + rand() * 0.08 : 0.14 + rand() * 0.1) * scale;
      const off = new THREE.Vector3((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4).multiplyScalar(scale);
      const kind = rand() < 0.1 ? 'chrome' : rand() < 0.22 ? 'pearl' : 'latex';
      const lx = axis === 'z' ? off.x : pz + off.x;
      const lz = axis === 'z' ? pz + off.z : off.z;
      items.push({
        x: x + lx,
        y: y + py * scale + off.y + sz,
        z: z + lz,
        s: sz,
        color: kind === 'chrome' ? (rand() < 0.5 ? '#f3d7a6' : '#f5c2cf') : palette[Math.floor(rand() * palette.length)],
        kind,
        string: 0,
        bob: 0.015,
        sway: 0.01,
        phase: rand() * 6.28,
        rx: (rand() - 0.5) * 1.5,
        rz: (rand() - 0.5) * 1.5,
      });
    }
  }
  return items;
}

export function heartGeometry() {
  const g = new THREE.ExtrudeGeometry(heartShape(1), { depth: 0.18, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2, curveSegments: 7 });
  g.center();
  g.computeVertexNormals();
  return g;
}
