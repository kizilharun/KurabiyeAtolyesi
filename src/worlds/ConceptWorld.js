import * as THREE from 'three';
import { BakeryWorld } from './BakeryWorld.js';
import { createCookies } from '../core/cookies.js';
import { rng } from '../core/utils.js';

/**
 * Konsept Kurabiyeler — atölyenin süsleme odası: pudra pembe duvarlar, nane yeşili lambri,
 * flamalar, kurdeleli hediye kutuları ve şeker hamuru kaplı kurabiyeler.
 */
export const CONCEPT_THEME = {
  seed: 23,
  fog: '#f8e6e4',
  wallTop: '#f9e3e1',
  wallTop2: '#fcefec',
  wainscot: '#bfdcca',
  wainscotDark: '#a9cbb6',
  cabinet: '#fbf1ec',
  trim: '#fff8f4',
  wood: '#c99a78',
  easel: '#f4dfe0',
  floorA: '#d8ae86',
  floorB: '#c49870',
  runner: '#efb3bd',
  runnerBg: '#fff8f6',
  runnerEdge: '#e79aa8',
  windowFrame: '#fffaf6',
  lamp: '#f2b8c2',
  lid: '#f6d7dc',
  pot: '#fde9ec',
  stand: '#fff6f6',
  cloth: '#efb3bd',
  blooms: ['#f3a6b5', '#ffffff', '#ffd6e0'],
  jarFills: ['#f6b9c6', '#bfe3cf', '#fff1b8', '#d9c8f2', '#ffffff', '#f8d0a8'],
  pileShapes: ['heart', 'star', 'scallop', 'circle'],
  chips: false,
  icings: ['#f6a9bd', '#ffffff', '#a8dcc0', '#ffe39a', '#c9b3ef', '#9fd0f0'],
  bunting: ['#f6a9bd', '#ffffff', '#a8dcc0', '#ffe39a', '#c9b3ef'],
  frame: '#ffffff',
  plaqueBg: '#ffffff',
  ink: '#6b3f4c',
  accent: '#d66f8a',
  glow: '#ffe6ee',
  signBg: '#fffafa',
  signEdge: '#f2b3c0',
};

export class ConceptWorld extends BakeryWorld {
  constructor(ctx, products, categories = []) {
    super(ctx, products, categories, CONCEPT_THEME);
  }

  /** Duvar dibinde kurdeleli hediye kutusu kuleleri */
  decorateRoom() {
    const r = rng(77);
    const boxes = [];
    for (let x = -6; x < this.endX + 8; x += 6 + r() * 5) {
      let y = 0;
      let s = 0.85 + r() * 0.25;
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        boxes.push({ x: x + (r() - 0.5) * 0.1, y, z: -4.1, s, ry: (r() - 0.5) * 0.5, c: ['#fff6f2', '#f6c6cf', '#cfe8da', '#fbe8b8'][Math.floor(r() * 4)] });
        y += s * 0.62;
        s *= 0.78;
      }
    }
    this.giftBoxes(boxes);
  }

  giftBoxes(boxes) {
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.62, 0.9), new THREE.MeshStandardMaterial({ roughness: 0.6 }), boxes.length);
    const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.64, 0.92), new THREE.MeshStandardMaterial({ color: '#e58fa3', roughness: 0.4 }), boxes.length * 2);
    const bow = new THREE.InstancedMesh(new THREE.TorusGeometry(0.13, 0.04, 8, 20), new THREE.MeshStandardMaterial({ color: '#e58fa3', roughness: 0.4 }), boxes.length * 2);
    const turn = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    const c = new THREE.Color();
    boxes.forEach((b, i) => {
      const base = new THREE.Matrix4().compose(
        new THREE.Vector3(b.x, b.y + 0.31 * b.s, b.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.ry, 0)),
        new THREE.Vector3(b.s, b.s, b.s),
      );
      box.setMatrixAt(i, base);
      box.setColorAt(i, c.set(b.c));
      rib.setMatrixAt(i * 2, base);
      rib.setMatrixAt(i * 2 + 1, base.clone().multiply(turn));
      for (const k of [0, 1]) {
        const local = new THREE.Matrix4().compose(
          new THREE.Vector3(k ? 0.12 : -0.12, 0.38, 0),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, k ? -0.5 : 0.5)),
          new THREE.Vector3(1, 1, 1),
        );
        bow.setMatrixAt(i * 2 + k, base.clone().multiply(local));
      }
    });
    for (const mesh of [box, rib, bow]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
  }

  /** Yolun sonu: hediye kutusu kulesi ve önünde dev bir kalp kurabiye */
  buildFinale(x) {
    const z = this.pathZ(x) - 2.6;
    const boxes = [];
    let y = 0;
    let s = 2.0;
    for (let k = 0; k < 3; k++) {
      boxes.push({ x: x + 1.4, y, z, s, ry: k * 0.25 - 0.2, c: ['#f6c6cf', '#fff6f2', '#cfe8da'][k] });
      y += s * 0.62;
      s *= 0.72;
    }
    this.giftBoxes(boxes);
    this.scene.add(createCookies([{ shape: 'heart', x: x - 0.3, y: 1.0, z: z + 0.9, s: 0.95, rx: -0.12, ry: 0.2, icing: '#f6a9bd', sprinkles: true }], { seed: 5 }));
    const sign = this.makeSign('Tatlı kutlamalar', { sub: 'Size özel tasarlıyoruz' });
    sign.position.set(x + 0.6, 4.4, z + 0.4);
    this.scene.add(sign);
  }
}
