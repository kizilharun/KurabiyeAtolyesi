import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, rng } from './utils.js';

/**
 * 3B kurabiyeler: kalın tereyağlı hamur (yuvarlatılmış kenar) + üstte parlak şeker hamuru
 * + çikolata parçası / renkli şeker süsleri. Hepsi InstancedMesh: yüzlerce kurabiye tek çizimde.
 *
 * Kurabiyenin yüzü +Z'ye bakar (dik duran tekerlek gibi). Yere yatırmak için rx = -PI/2.
 */

const DEPTH = 0.16;
const BEVEL = 0.07;
const TOP = DEPTH / 2 + BEVEL; // üst yüzeyin z'si

/* ------------------------------------------------------------ şekiller (yarıçap ~1) */
function circleShape(r = 1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  return s;
}
function heartShape(r = 1) {
  const s = new THREE.Shape();
  const k = r;
  s.moveTo(0, -0.95 * k);
  s.bezierCurveTo(-1.25 * k, -0.15 * k, -1.05 * k, 0.85 * k, -0.48 * k, 0.86 * k);
  s.bezierCurveTo(-0.18 * k, 0.88 * k, 0, 0.62 * k, 0, 0.46 * k);
  s.bezierCurveTo(0, 0.62 * k, 0.18 * k, 0.88 * k, 0.48 * k, 0.86 * k);
  s.bezierCurveTo(1.05 * k, 0.85 * k, 1.25 * k, -0.15 * k, 0, -0.95 * k);
  return s;
}
function starShape(R = 1, r = 0.55, n = 5, round = 0.22) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n + Math.PI / 2;
    const rr = i % 2 ? r : R;
    pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  const s = new THREE.Shape();
  pts.forEach((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const a = p.clone().lerp(prev, round);
    const b = p.clone().lerp(next, round);
    if (i === 0) s.moveTo(a.x, a.y);
    else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  s.closePath();
  return s;
}
/** tırtıklı (fırfırlı) yuvarlak — klasik kurabiye kalıbı */
function scallopShape(R = 1, n = 12, depth = 0.08) {
  const s = new THREE.Shape();
  const N = n * 8;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = R - depth + depth * Math.abs(Math.cos((a * n) / 2));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  return s;
}

const SHAPES = {
  circle: () => circleShape(1),
  heart: () => heartShape(1),
  star: () => starShape(1.05, 0.56, 5),
  scallop: () => scallopShape(1.02, 12, 0.09),
};
export const COOKIE_SHAPES = Object.keys(SHAPES);

const geoCache = new Map();
function geometries(kind) {
  if (geoCache.has(kind)) return geoCache.get(kind);
  const shape = SHAPES[kind]();
  const curveSegments = kind === 'circle' ? 28 : 14;
  let dough = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.07, bevelSegments: 3, curveSegments });
  dough.translate(0, 0, -DEPTH / 2);
  dough = mergeVertices(dough.deleteAttribute('normal').deleteAttribute('uv'), 1e-4);
  dough.computeVertexNormals();
  // UV: üstten izdüşüm (doku)
  const p = dough.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) * 0.5 + 0.5;
    uv[i * 2 + 1] = p.getY(i) * 0.5 + 0.5;
  }
  dough.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  // şeker hamuru kaplaması: biraz küçük, ince ve kenarı yumuşak
  const icingShape = SHAPES[kind]();
  let icing = new THREE.ExtrudeGeometry(icingShape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments });
  icing.scale(0.84, 0.84, 1);
  icing.translate(0, 0, TOP - 0.03);
  icing = mergeVertices(icing.deleteAttribute('normal').deleteAttribute('uv'), 1e-4);
  icing.computeVertexNormals();

  const g = { dough, icing };
  dough.userData.shared = icing.userData.shared = true;
  geoCache.set(kind, g);
  return g;
}

let mats = null;
function materials() {
  if (mats && !mats.dough.userData.disposed) return mats;
  // hamur dokusu: altın renk, kızarmış kenar, susam gibi minik benekler
  const tex = canvasTexture(
    256,
    256,
    (g, w, h) => {
      const r = rng(31);
      const grd = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.5);
      grd.addColorStop(0, '#f5cf8e');
      grd.addColorStop(0.72, '#eab56b');
      grd.addColorStop(1, '#c98a45');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(${170 + r() * 50},${110 + r() * 40},${50 + r() * 20},${0.2 + r() * 0.35})`;
        g.beginPath();
        g.arc(r() * w, r() * h, 0.8 + r() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    },
    { srgb: true },
  );
  mats = {
    dough: new THREE.MeshStandardMaterial({ map: tex, color: '#ffffff', roughness: 0.78 }),
    icing: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.3 }),
    chip: new THREE.MeshStandardMaterial({ color: '#4a2616', roughness: 0.45 }),
    sprinkle: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
  };
  for (const m of Object.values(mats)) m.addEventListener('dispose', () => (m.userData.disposed = true));
  return mats;
}

export const SPRINKLE_COLORS = ['#ffcf4d', '#7cc6f0', '#9fe0b4', '#ff8fa8', '#c8a2f0', '#ffffff'];

/**
 * items: [{ shape, x, y, z, s, rx, ry, rz, icing?: '#renk', chips?: bool, sprinkles?: bool, dough?: '#renk' }]
 * Döndürür: THREE.Group (statik; bir kez yerleştirilir).
 */
export function createCookies(items, { castShadow = true, seed = 11 } = {}) {
  const group = new THREE.Group();
  const M = materials();
  const r = rng(seed);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  const chips = [];
  const sprinkles = [];

  const byShape = new Map();
  for (const it of items) {
    const k = it.shape || 'circle';
    if (!byShape.has(k)) byShape.set(k, []);
    byShape.get(k).push(it);
  }
  for (const [kind, list] of byShape) {
    const { dough, icing } = geometries(kind);
    const dMesh = new THREE.InstancedMesh(dough, M.dough, list.length);
    const iced = list.filter((it) => it.icing);
    const iMesh = iced.length ? new THREE.InstancedMesh(icing, M.icing, iced.length) : null;
    let ii = 0;
    list.forEach((it, i) => {
      e.set(it.rx || 0, it.ry || 0, it.rz || 0);
      q.setFromEuler(e);
      const s = it.s || 1;
      m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(s, s, s * (it.thick || 1)));
      dMesh.setMatrixAt(i, m4);
      dMesh.setColorAt(i, c.set(it.dough || '#ffffff'));
      if (it.icing) {
        iMesh.setMatrixAt(ii, m4);
        iMesh.setColorAt(ii, c.set(it.icing));
        ii++;
      }
      // süsler: kurabiyenin yerel uzayında üst yüzeye serpiştir
      const topZ = it.icing ? TOP + 0.025 : TOP - 0.01;
      if (it.chips) {
        const n = 9;
        for (let k = 0; k < n; k++) {
          const a = r() * Math.PI * 2;
          const d = Math.sqrt(r()) * 0.68;
          chips.push({ parent: m4.clone(), x: Math.cos(a) * d, y: Math.sin(a) * d, z: topZ, s: 0.12 + r() * 0.06, rz: r() * 6 });
        }
      }
      if (it.sprinkles) {
        const n = 16;
        for (let k = 0; k < n; k++) {
          const a = r() * Math.PI * 2;
          const d = Math.sqrt(r()) * 0.62;
          sprinkles.push({ parent: m4.clone(), x: Math.cos(a) * d, y: Math.sin(a) * d, z: topZ + 0.01, rz: r() * 6, color: SPRINKLE_COLORS[k % SPRINKLE_COLORS.length] });
        }
      }
    });
    for (const mesh of [dMesh, iMesh]) {
      if (!mesh) continue;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  const local = new THREE.Matrix4();
  if (chips.length) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    geo.scale(1, 1, 0.6);
    const mesh = new THREE.InstancedMesh(geo, M.chip, chips.length);
    chips.forEach((ch, i) => {
      local.compose(new THREE.Vector3(ch.x, ch.y, ch.z), q.setFromEuler(e.set(0, 0, ch.rz)), new THREE.Vector3(ch.s, ch.s, ch.s));
      mesh.setMatrixAt(i, ch.parent.clone().multiply(local));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  if (sprinkles.length) {
    const geo = new THREE.CapsuleGeometry(0.022, 0.07, 2, 6);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, M.sprinkle, sprinkles.length);
    sprinkles.forEach((sp, i) => {
      local.compose(new THREE.Vector3(sp.x, sp.y, sp.z), q.setFromEuler(e.set(0, 0, sp.rz)), new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, sp.parent.clone().multiply(local));
      mesh.setColorAt(i, c.set(sp.color));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Yere serpilmiş renkli şekerler (sprinkles) */
export function createGroundSprinkles(points, { colors = SPRINKLE_COLORS, size = 1 } = {}) {
  const geo = new THREE.CapsuleGeometry(0.03 * size, 0.1 * size, 2, 6);
  geo.rotateZ(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, materials().sprinkle, points.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  points.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(0, p.ry ?? i * 2.39, 0));
    m4.compose(new THREE.Vector3(p.x, p.y + 0.02, p.z), q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, c.set(colors[i % colors.length]));
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Yel değirmeni (buğday tarlası için). Döndürür { group, update(dt) } */
export function createWindmill({ scale = 1, body = '#fbf1e1', roof = '#c9785a', sail = '#fff7ea' } = {}) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: body, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.7 });
  const sailMat = new THREE.MeshStandardMaterial({ color: sail, roughness: 0.8, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#a8754e', roughness: 0.8 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.15, 3.2, 20), bodyMat);
  tower.position.y = 1.6;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.1, 20), roofMat);
  cap.position.y = 3.75;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.75, 0.1), woodMat);
  door.position.set(0, 0.38, 1.08);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), new THREE.MeshStandardMaterial({ color: '#ffe7a8', emissive: '#ffcf6b', emissiveIntensity: 0.6 }));
  win.position.set(0, 2.2, 0.91);
  const hub = new THREE.Group();
  hub.position.set(0, 3.15, 0.95);
  const axle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), woodMat);
  hub.add(axle);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.2, 0.05), woodMat);
    beam.position.y = 1.1;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.6), sailMat);
    cloth.position.set(0.32, 1.3, 0.02);
    arm.add(beam, cloth);
    hub.add(arm);
  }
  g.add(tower, cap, door, win, hub);
  g.scale.setScalar(scale);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return { group: g, update: (dt) => (hub.rotation.z -= dt * 0.45) };
}
