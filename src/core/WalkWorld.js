import * as THREE from 'three';
import { Character } from './Character.js';
import { clamp, damp, dampV3, lerp, smootherstep, smoothstep, roundedMask, roundedRectShape, canvasTexture, radialTexture, isMobile } from './utils.js';
import { formatPrice } from '../ui.js';

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

/**
 * Kaydırmayla ilerlenen dünya.
 * - Karakter x ekseni boyunca kıvrımlı bir patikada yürür (z = pathZ(x)).
 * - Her ürün bir "durak"tır: kaydırma ilerlemesi duraklarda yavaşlar, karakter ürünün yanında durur.
 * - Alt sınıflar: buildEnvironment(), decorateExhibit(), onUpdate() uygular.
 */
export class WalkWorld {
  constructor(ctx, products, cfg = {}, categories = []) {
    this.ctx = ctx;
    this.cfg = {
      spacing: 9,
      startX: 8,
      endPad: 10,
      gateGap: 6, // bölge kapısından ilk ürüne mesafe
      regionGap: 2.5, // bölgeler arası ek boşluk
      exhibitZ: -1.9,
      frameColor: '#ffffff',
      plaqueBg: '#fffaf5',
      plaqueInk: '#5b3a3a',
      accent: '#e98aa8',
      fog: ['#ffffff', 25, 120],
      ...cfg,
    };
    this.mobile = isMobile();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 1500);
    this.uniforms = { uTime: { value: 0 }, uChar: { value: new THREE.Vector3() } };
    this.exhibits = [];
    this.hits = [];
    this.followers = []; // kamerayı takip eden nesneler (gökyüzü)
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-9, -9);
    this.parallax = new THREE.Vector2();
    this.hovered = null;
    this.active = -1;
    this.x = 0;
    this.prevX = 0;

    // Ürünleri kategori sırasına göre diz; her dolu kategori patikada bir "bölge" olur
    const { startX, spacing, endPad, gateGap, regionGap } = this.cfg;
    this.products = [];
    this.productX = [];
    this.gates = []; // { category, x, first }
    let x = startX;
    const place = (items) => {
      for (const p of items) {
        this.products.push(p);
        this.productX.push(x);
        x += spacing;
      }
    };
    const known = new Set(categories.map((c) => c.id));
    for (const category of categories) {
      const items = products.filter((p) => p.category === category.id);
      if (!items.length) continue; // boş kategori yolda görünmez
      this.gates.push({ category, x, first: this.products.length });
      x += gateGap;
      place(items);
      x += regionGap;
    }
    place(products.filter((p) => !known.has(p.category))); // kategorisiz ürünler sona
    const lastX = this.productX.length ? this.productX[this.productX.length - 1] : startX;
    this.endX = lastX + endPad;
    this.stops = [0, ...[...this.gates.map((g) => g.x), ...this.productX].sort((a, b) => a - b), this.endX];
    this.activeCategory = -1;

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this._first = true;
  }

  /** Patikanın kıvrımı */
  pathZ(x) {
    return Math.sin(x * 0.085) * 1.7 + Math.sin(x * 0.031 + 1.3) * 2.4;
  }
  groundY() {
    return 0;
  }
  /** i. ürün sergisinin zemindeki konumu (patikanın arka tarafında) */
  exhibitPos(i, target = new THREE.Vector3()) {
    const x = this.productX[i] + 1.45; // karakterin hemen sağında, önünü kapatmadan
    const z = this.pathZ(x) + this.cfg.exhibitZ - (i % 2) * 0.35;
    return target.set(x, this.groundY(x, z), z);
  }
  pathPoint(x, target = new THREE.Vector3()) {
    const z = this.pathZ(x);
    return target.set(x, this.groundY(x, z), z);
  }

  /** Kaydırma (0..1) → patika üzerindeki x. Duraklarda yumuşakça yavaşlar. */
  progressToX(p) {
    const seg = this.stops.length - 1;
    const f = clamp(p, 0, 1) * seg;
    const i = Math.min(Math.floor(f), seg - 1);
    const t = f - i;
    const s = lerp(t, smootherstep(t), 0.85);
    return lerp(this.stops[i], this.stops[i + 1], s);
  }
  progressForX(x) {
    return this.stops.indexOf(x) / (this.stops.length - 1);
  }
  progressForProduct(i) {
    return this.progressForX(this.productX[i]);
  }
  progressForCategory(g) {
    return this.progressForX(this.gates[g].x);
  }
  /** Her ürün için ~1 ekran kaydırma */
  get scrollScreens() {
    return (this.stops.length - 1) * 1.4 + 1; // ürünler arası ~1.4 ekran kaydırma
  }

  async init() {
    const { fog } = this.cfg;
    this.scene.fog = new THREE.Fog(fog[0], fog[1], fog[2]);
    this.scene.environment = this.ctx.envMap;
    this.scene.environmentIntensity = this.cfg.envIntensity ?? 0.35;

    await this.buildEnvironment();
    // Bölge kapıları: kız kapının hemen önünde durur, tabelayı okuyup altından geçer
    this.gates.forEach((g) => this.buildGate(g.x + 1.1, g.category.name, g));
    await this.buildExhibits();

    this.character = new Character(this.ctx.charTex, { height: this.cfg.charHeight ?? 1.55, shadowColor: this.cfg.shadowColor });
    this.scene.add(this.character.group);
    this.x = this.prevX = 0;
    this.pathPoint(0, this.character.group.position);
    this.resize();
    this.update(0.016, 0, 0);
  }

  async buildEnvironment() {}
  buildGate() {}
  decorateExhibit() {}
  onUpdate() {}

  async buildExhibits() {
    const loader = new THREE.TextureLoader();
    const mask = roundedMask(0.05);
    const frameMat = new THREE.MeshStandardMaterial({ color: this.cfg.frameColor, roughness: 0.55, metalness: 0.0 });
    const glowTex = radialTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)', 128, 0.1);

    const textures = await Promise.all(
      this.products.map((p) =>
        loader.loadAsync(p.image).catch(() =>
          canvasTexture(400, 500, (g, w, h) => {
            g.fillStyle = '#f6eef0';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#c99';
            g.font = '28px sans-serif';
            g.textAlign = 'center';
            g.fillText('Görsel yüklenemedi', w / 2, h / 2);
          }),
        ),
      ),
    );

    this.products.forEach((product, i) => {
      const tex = textures[i];
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.ctx.renderer.capabilities.getMaxAnisotropy();
      const img = tex.image;
      const aspect = img && img.width ? img.width / img.height : 0.8;
      const maxH = 2.25;
      const maxW = 2.1;
      let h = maxH;
      let w = h * aspect;
      if (w > maxW) {
        w = maxW;
        h = w / aspect;
      }

      const g = new THREE.Group();
      this.exhibitPos(i, g.position);
      g.rotation.y = -0.12 + Math.sin(i * 2.1) * 0.06;

      const holder = new THREE.Group(); // odaklanınca büyüyen kısım
      const centerY = 1.25 + h / 2 + 0.25;
      holder.position.y = centerY;
      g.add(holder);

      const pad = 0.09;
      const frameGeo = new THREE.ExtrudeGeometry(roundedRectShape(w + pad * 2, h + pad * 2, 0.11), {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 3,
        curveSegments: 8,
      });
      frameGeo.translate(0, 0, -0.09);
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.castShadow = true;
      holder.add(frame);

      const pic = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex, alphaMap: mask, transparent: true, toneMapped: false }),
      );
      pic.position.z = 0.012;
      pic.userData.index = i;
      holder.add(pic);
      this.hits.push(pic);

      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 2.1, h * 1.8),
        new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, color: this.cfg.glowColor || '#fff', blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      glow.position.z = -0.2;
      holder.add(glow);

      const plaque = this.makePlaque(product);
      plaque.position.set(0, -h / 2 - pad - 0.3, 0.06);
      holder.add(plaque);

      this.decorateExhibit(g, { w, h, centerY, index: i, product });
      this.scene.add(g);
      this.exhibits.push({ group: g, holder, glow, pic, focus: 0, hover: 0, product, w, h, centerY });
    });
  }

  makePlaque(product) {
    const W = 512;
    const H = 150;
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = this.cfg.plaqueBg;
      g.beginPath();
      g.roundRect(6, 6, W - 12, H - 12, 60);
      g.fill();
      g.strokeStyle = this.cfg.accent;
      g.globalAlpha = 0.35;
      g.lineWidth = 4;
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = this.cfg.plaqueInk;
      g.textAlign = 'center';
      g.font = 'italic 600 46px Fraunces, Georgia, serif';
      g.fillText(product.name, W / 2, 68, W - 60);
      g.font = '700 32px Nunito, sans-serif';
      g.fillStyle = this.cfg.accent;
      g.fillText(formatPrice(product.price), W / 2, 112);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25 * (H / W)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    return m;
  }

  setPointer(nx, ny) {
    this.pointer.set(nx, ny);
    this.parallax.set(nx, ny);
  }

  /** Tıklama: ürün görseline isabet ettiyse index döner */
  pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.hits, false)[0];
    return hit ? hit.object.userData.index : -1;
  }

  resize() {
    const a = innerWidth / innerHeight;
    this.camera.aspect = a;
    this.portrait = a < 0.9;
    this.camera.fov = this.portrait ? 50 : 40;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time, progress) {
    this.uniforms.uTime.value = time;
    this.prevX = this.x;
    this.x = this.progressToX(progress);
    const dist = this.x - this.prevX;

    const ch = this.character;
    this.pathPoint(this.x, ch.group.position);
    this.uniforms.uChar.value.copy(ch.group.position);

    // en yakın ürün
    let nearest = -1;
    let nd = Infinity;
    this.productX.forEach((px, i) => {
      const d = Math.abs(px - this.x);
      if (d < nd) {
        nd = d;
        nearest = i;
      }
    });
    const w = nearest >= 0 ? 1 - smoothstep(0.4, 4.2, nd) : 0;
    this.active = nearest >= 0 && nd < 2.2 ? nearest : -1;
    this.focusAmount = w;
    this.activeCategory = -1;
    this.gates.forEach((g, gi) => {
      if (this.x >= g.x - 0.6) this.activeCategory = gi;
    });

    // Kamera
    const k = this.portrait ? (this.cfg.portraitK ?? 1.55) : 1;
    const kd = k * (this.cfg.camDist ?? 1);
    const lift = this.cfg.lookLift ?? 0;
    const c = ch.group.position;
    const baseOff = _v.set(-1.4 * kd, 2.25 + (k - 1) * 0.2 + lift * 0.5, 8.4 * kd);
    const kf = k * (this.cfg.focusDist ?? this.cfg.camDist ?? 1);
    const focOff = _v2.set(0.3 * kf, 1.9 + (k - 1) * 0.2 + lift * 0.5, 6.6 * kf);
    baseOff.lerp(focOff, w);
    // Bölge kapısına yaklaşırken kamera biraz geri çekilip tabelayı kadraja alır
    let gw = 0;
    let gateX = 0;
    for (const g of this.gates) {
      const v = 1 - smoothstep(0.4, 4.5, Math.abs(this.x - g.x));
      if (v > gw) {
        gw = v;
        gateX = g.x + 1.1;
      }
    }
    baseOff.z += (this.portrait ? 0.6 : 2.2) * gw;
    baseOff.y += 0.5 * gw;
    const desiredPos = baseOff.add(c);
    desiredPos.x += this.parallax.x * 0.6;
    desiredPos.y += this.parallax.y * 0.3;

    // portre ekranda bakış biraz yukarıda: ön plandaki boş zemin azalır
    const look = new THREE.Vector3(c.x + (this.portrait ? 0.75 : 1.8), c.y + 1.15 + lift + (this.portrait ? 1.0 : 0), c.z - 0.6);
    if (nearest >= 0) {
      const ex = this.exhibits[nearest];
      if (ex) {
        const eTarget = new THREE.Vector3(ex.group.position.x - 0.55, ex.group.position.y + ex.centerY * 0.72, (ex.group.position.z + c.z) / 2);
        if (this.portrait) eTarget.y += 0.6;
        look.lerp(eTarget, w * 0.85);
      }
    }
    if (gw > 0) look.lerp(new THREE.Vector3(gateX, c.y + 2.1 + (this.portrait ? 0.6 : 0), this.pathZ(gateX)), gw * 0.8);
    if (this._first) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(look);
      this._first = false;
    }
    dampV3(this.camPos, desiredPos, 3.2, dt);
    dampV3(this.camLook, look, 3.8, dt);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    ch.update(dt, dist, this.camera);

    // Ürün odak / üzerine gelme
    if (this.pointer.x > -2) {
      const hi = this.pick();
      this.hovered = hi;
    }
    this.exhibits.forEach((ex, i) => {
      ex.focus = damp(ex.focus, i === this.active ? 1 : 0, 4, dt);
      ex.hover = damp(ex.hover, i === this.hovered ? 1 : 0, 10, dt);
      const s = 1 + ex.focus * 0.06 + ex.hover * 0.04;
      ex.holder.scale.setScalar(s);
      ex.holder.position.y = ex.centerY + Math.sin(time * 1.3 + i) * 0.02 * (1 + ex.focus);
      ex.glow.material.opacity = ex.focus * 0.38 + ex.hover * 0.25;
    });

    // gökyüzü kamerayı takip eder
    for (const o of this.followers) o.position.copy(this.camera.position);

    this.onUpdate(dt, time, progress, dist);
  }

  /** Aktif ürün kartının ekran konumu (HTML etiketi için) */
  activeScreenPos() {
    if (this.active < 0) return null;
    const ex = this.exhibits[this.active];
    _v.set(0, ex.h / 2 + 0.25, 0);
    ex.holder.localToWorld(_v);
    _v.project(this.camera);
    return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, visible: _v.z < 1 };
  }
}
