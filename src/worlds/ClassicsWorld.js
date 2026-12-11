import * as THREE from 'three';
import { BakeryWorld } from './BakeryWorld.js';
import { createCookies } from '../core/cookies.js';
import { rng, canvasTexture } from '../core/utils.js';

/**
 * Klasik Lezzetler — atölyenin fırın tarafı: krem duvarlar, adaçayı lambri, ahşap raflar,
 * çikolata parçacıklı kurabiyeler, un çuvalları; yolun sonunda sıcacık bir fırın.
 */
export const CLASSIC_THEME = {
  seed: 11,
  fog: '#f4e6d2',
  wallTop: '#f5e4cc',
  wallTop2: '#f8ecdb',
  wainscot: '#a9b894',
  wainscotDark: '#95a681',
  cabinet: '#9cae86',
  trim: '#fbf3e6',
  wood: '#b98a5e',
  easel: '#c39466',
  floorA: '#cf9f6a',
  floorB: '#b7875a',
  runner: '#d9a3a6',
  runnerBg: '#fffaf2',
  runnerEdge: '#d38f96',
  windowFrame: '#f8f1e4',
  lamp: '#a9b894',
  lid: '#e8c9a0',
  pot: '#f4ece0',
  stand: '#fbf6ee',
  cloth: '#d9a3a6',
  blooms: ['#f3a6b5', '#fbd0da', '#ffffff'],
  jarFills: ['#5b3524', '#f6efe2', '#e2b977', '#7a4a2c', '#f2e1c2'],
  pileShapes: ['circle', 'circle', 'scallop'],
  chips: true,
  icings: null,
  bunting: ['#fffaf2', '#d9a3a6', '#a9b894', '#f3dfc0'],
  frame: '#fffaf2',
  plaqueBg: '#fffaf2',
  ink: '#5a3a2a',
  accent: '#c0803d',
  glow: '#fff1d6',
  signBg: '#fffaf2',
  signEdge: '#a9b894',
};

export class ClassicsWorld extends BakeryWorld {
  constructor(ctx, products, categories = []) {
    super(ctx, products, categories, CLASSIC_THEME);
  }

  decorateRoom() {
    const r = rng(41);
    // duvar dibinde un çuvalları ve ahşap kasalar
    const sacks = [];
    const crates = [];
    for (let x = -6; x < this.endX + 8; x += 7 + r() * 5) {
      const z = -4.05;
      sacks.push({ x, z, s: 0.9 + r() * 0.3, ry: r() * 0.6 - 0.3 });
      if (r() < 0.6) sacks.push({ x: x + 0.75, z: z + 0.15, s: 0.75 + r() * 0.2, ry: r() });
      if (r() < 0.5) crates.push({ x: x - 1.0, z: z - 0.05, ry: (r() - 0.5) * 0.3 });
    }
    // çuval: geniş gövde, iple büzülmüş boyun, üstte kabarık ağız
    const prof = [
      [0, 0], [0.3, 0.01], [0.4, 0.08], [0.43, 0.3], [0.41, 0.55], [0.33, 0.72], [0.17, 0.82],
      [0.13, 0.86], [0.2, 0.93], [0.22, 1.0], [0.12, 1.04], [0, 1.05],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const sackGeo = new THREE.LatheGeometry(prof, 20);
    sackGeo.scale(1, 1, 0.78);
    const burlap = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#efe2c9';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(150,110,70,0.12)';
      for (let i = 0; i < w; i += 4) g.fillRect(i, 0, 1.5, h);
      for (let j = 0; j < h; j += 4) g.fillRect(0, j, w, 1.5);
    }, { repeat: true });
    burlap.repeat.set(4, 3);
    const sackMesh = new THREE.InstancedMesh(sackGeo, new THREE.MeshStandardMaterial({ map: burlap, roughness: 1 }), sacks.length);
    const m = new THREE.Matrix4();
    sacks.forEach((s, i) => sackMesh.setMatrixAt(i, m.makeRotationY(s.ry).scale(new THREE.Vector3(s.s, s.s, s.s)).setPosition(s.x, 0, s.z)));
    const crateMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.55, 0.6), new THREE.MeshStandardMaterial({ color: '#c6976a', roughness: 0.85 }), Math.max(crates.length, 1));
    crateMesh.count = crates.length;
    crates.forEach((c, i) => crateMesh.setMatrixAt(i, m.makeRotationY(c.ry).setPosition(c.x, 0.275, c.z)));
    for (const mesh of [sackMesh, crateMesh]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
    // kasaların üstünde kurabiyeler
    crates.forEach((c) => {
      for (let k = 0; k < 3; k++) this.cookieItems.push({ shape: 'circle', x: c.x + (k - 1) * 0.2, y: 0.6, z: c.z, s: 0.14, rx: -Math.PI / 2 + 0.2, rz: k, chips: true });
    });
  }

  /** Yolun sonu: krem emaye, içi kızıl ışıklı bir fırın ve üstünde tepsi */
  buildFinale(x) {
    const z = this.pathZ(x) - 2.6;
    const g = new THREE.Group();
    g.position.set(x + 1.2, 0, z);
    g.rotation.y = -0.15;
    const enamel = new THREE.MeshStandardMaterial({ color: '#f3e6cf', roughness: 0.35, metalness: 0.05 });
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a063', roughness: 0.3, metalness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 1.2), enamel);
    body.position.y = 0.95;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 1.1), new THREE.MeshStandardMaterial({ color: '#6a4a36' }));
    plinth.position.y = 0.075;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 0.06), enamel);
    door.position.set(-0.3, 0.88, 0.62);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.5), new THREE.MeshBasicMaterial({ color: '#ffb35c', toneMapped: false }));
    glass.position.set(-0.3, 0.92, 0.656);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 10), brass);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.3, 1.42, 0.7);
    const knobs = [0.62, 0.86].map((kx) => {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), brass);
      k.rotation.x = Math.PI / 2;
      k.position.set(kx, 1.3, 0.62);
      return k;
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 1.3), new THREE.MeshStandardMaterial({ color: '#5b4a42', roughness: 0.5 }));
    top.position.y = 1.79;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5, 14), brass);
    pipe.position.set(0.8, 4.3, -0.4);
    const light = new THREE.PointLight('#ffb066', 6, 5, 2); // fırın ağzının sıcak ışığı
    light.position.set(-0.3, 0.9, 1.3);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.85), new THREE.MeshStandardMaterial({ color: '#8b8f96', roughness: 0.35, metalness: 0.7 }));
    tray.position.set(-0.35, 1.86, 0.05);
    g.add(body, plinth, door, glass, handle, ...knobs, top, pipe, light, tray);
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    this.scene.add(g);
    g.updateMatrixWorld(true);
    const items = [];
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Vector3(-0.75 + (i % 3) * 0.4, 1.93, -0.15 + Math.floor(i / 3) * 0.4);
      g.localToWorld(p);
      items.push({ shape: 'circle', x: p.x, y: p.y, z: p.z, s: 0.17, rx: -Math.PI / 2, rz: i, chips: true });
    }
    this.scene.add(createCookies(items, { seed: 8 }));

    const sign = this.makeSign('Afiyet olsun', { sub: 'Taze, tereyağlı, el yapımı' });
    sign.position.set(x + 1.0, 3.35, z + 0.3);
    this.scene.add(sign);
  }
}
