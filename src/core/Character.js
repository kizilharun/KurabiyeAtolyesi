import * as THREE from 'three';
import { damp, radialTexture } from './utils.js';

const FRAMES = 4;
const IDLE_FRAME = 1; // ayakların toplandığı kare
const CELL_ASPECT = 468 / 640; // tools/build_sprite.py çıktısı

let baseTexture = null;
export async function loadCharacterTexture(renderer) {
  if (baseTexture) return baseTexture;
  const tex = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/character.png`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.userData.shared = true;
  baseTexture = tex;
  return tex;
}

/**
 * 2B sprite karakter — 3B dünyada kameraya dönük bir kart olarak yürür.
 * Yürüme karesi kat edilen mesafeye bağlı, böylece kaydırma hızıyla adımlar senkron kalır.
 */
export class Character {
  constructor(texture, { height = 1.7, shadowColor = 'rgba(60,40,40,0.55)' } = {}) {
    this.height = height;
    this.group = new THREE.Group();

    const map = texture.clone();
    map.userData.shared = false;
    map.repeat.set(1 / FRAMES, 1);
    map.needsUpdate = true;
    this.map = map;

    const w = height * CELL_ASPECT;
    const geo = new THREE.PlaneGeometry(w, height);
    geo.translate(0, height / 2, 0);
    this.material = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.08,
      toneMapped: false,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
    this.sprite = new THREE.Mesh(geo, this.material);
    this.sprite.renderOrder = 5;
    this.pivot = new THREE.Group(); // billboard dönüşü
    this.pivot.add(this.sprite);
    this.group.add(this.pivot);

    const shadowTex = radialTexture(shadowColor, 'rgba(60,40,40,0)', 128, 0.15);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.25, w * 0.5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.015;
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow);

    this.dir = 1;
    this.flip = 1;
    this.phase = 0;
    this.idle = 1;
    this.frame = 0;
    this.stride = 1.5 * (height / 1.55); // 4 karelik tam döngüde alınan yol (büyüdükçe adımlar sakinleşir)
    this.maxCycles = 1.25; // saniyedeki en fazla adım döngüsü — hızlı kaydırmada bacaklar çılgınca dönmesin
    this.time = 0;
    this.setFrame(IDLE_FRAME);
  }

  setFrame(i) {
    this.frame = i;
    this.map.offset.x = i / FRAMES;
  }

  /** dist: bu karede kat edilen işaretli yol (dünya birimi) */
  update(dt, dist, camera) {
    this.time += dt;
    const speed = Math.abs(dist) / Math.max(dt, 1e-4);
    if (dist > 0.0005) this.dir = 1;
    else if (dist < -0.0005) this.dir = -1;

    if (speed > 0.15) {
      this.idle = 0;
      this.phase += Math.min(Math.abs(dist) / this.stride, this.maxCycles * dt);
      this.setFrame(Math.floor(this.phase * FRAMES) % FRAMES);
    } else {
      this.idle += dt;
      if (this.idle > 0.18 && this.frame !== IDLE_FRAME) {
        // durunca ayaklar toplanan kareye dön
        this.phase = 0;
        this.setFrame(IDLE_FRAME);
      }
    }

    // Dönüşte kartı yatay olarak "çevir" (kısa bir sıkışma ile)
    this.flip = damp(this.flip, this.dir, 14, dt);
    this.sprite.scale.x = Math.sign(this.flip || 1) * Math.max(Math.abs(this.flip), 0.08);

    // Nefes alma / adım zıplaması
    const walking = this.idle < 0.18;
    const bob = walking ? Math.abs(Math.sin(this.phase * Math.PI * 2)) * 0.035 : 0;
    const breathe = walking ? 1 : 1 + Math.sin(this.time * 2.2) * 0.008;
    this.sprite.position.y = damp(this.sprite.position.y, bob, 20, dt);
    this.sprite.scale.y = breathe;

    // Kameraya dön (sadece y ekseni)
    if (camera) {
      const p = this.group.getWorldPosition(_v);
      this.pivot.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z) - this.group.rotation.y;
    }
    const s = 1 - bob * 0.8;
    this.shadow.scale.set(s, s, s);
  }
}
const _v = new THREE.Vector3();
