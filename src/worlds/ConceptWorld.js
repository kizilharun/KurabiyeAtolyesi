import * as THREE from 'three';
import { WalkWorld } from '../core/WalkWorld.js';
import { createSky } from '../core/Sky.js';
import { createMotes, FallingPetals, createSkyClouds, blob } from '../core/nature.js';
import { BalloonField, archItems, heartGeometry, latexMaterial } from '../core/balloons.js';
import { canvasTexture, radialTexture, rng, smoothstep, softNoise } from '../core/utils.js';
import { createCookies, createGroundSprinkles, SPRINKLE_COLORS } from '../core/cookies.js';

const ICING = ['#f6a9c0', '#9fd3f5', '#a8e2bf', '#ffe07a', '#c9b0f2', '#ffffff', '#ff9fb5'];

const PINKS = ['#f9c5d5', '#fbd6e1', '#f6a9c0', '#ffffff', '#fde4ec', '#f3b8cb'];
const SOFT = ['#f9c5d5', '#ffffff', '#fde4ec', '#e7d8ff', '#ffe9d6', '#f6a9c0', '#d9ecff'];

/**
 * Konsept Kurabiyeler — pastel bir şeker diyarı: krema tepecikleri, yere serpilmiş renkli şekerler,
 * dev şeker hamuru kaplı kurabiyeler, çubuklu kurabiye ağaçları ve kutlama balonları.
 */
export class ConceptWorld extends WalkWorld {
  constructor(ctx, products, categories = []) {
    super(ctx, products, {
      spacing: 9.5,
      startX: 9,
      fog: ['#fdeff4', 20, 110],
      frameColor: '#ffffff',
      plaqueBg: '#ffffff',
      plaqueInk: '#7a4a5c',
      accent: '#e98aa8',
      glowColor: '#ffe3ee',
      envIntensity: 0.6,
      shadowColor: 'rgba(200,110,140,0.45)',
    }, categories);
  }

  pathZ(x) {
    return Math.sin(x * 0.075 + 0.6) * 1.9 + Math.sin(x * 0.027 + 2.2) * 2.0;
  }

  groundY(x, z) {
    const d = z - this.pathZ(x);
    const ad = Math.abs(d);
    const behind = d < 0 ? 1 : 0.3;
    return smoothstep(2.8, 20, ad) * (0.8 + softNoise(x * 0.8, z * 0.8) * 0.7) * behind + (d < 0 ? smoothstep(20, 70, ad) * 3 : 0);
  }

  async buildEnvironment() {
    const s = this.scene;
    const U = this.uniforms;
    const r = rng(33);
    const x0 = -45;
    const x1 = this.endX + 70;
    const low = this.mobile;
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const pathZ = (x) => this.pathZ(x);
    const exPos = this.productX.map((_, i) => this.exhibitPos(i));
    const nearExhibit = (x, z, rad) => exPos.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < rad * rad);

    const sky = createSky({ top: '#d9c4f2', horizon: '#fff6f9', bottom: '#ffeef4', sun: '#ffffff', sunDir: new THREE.Vector3(-0.3, 0.3, -1), sunGlow: 0.4 });
    s.add(sky);
    this.followers.push(sky);
    s.add(createSkyClouds({ count: 18, xRange: [x0 - 80, x1 + 80], y: [30, 100], tint: '255,250,252', opacity: 0.95 }));

    s.add(new THREE.HemisphereLight('#ffffff', '#f2b5c9', 1.3));
    const sun = new THREE.DirectionalLight('#fff4f7', 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 60 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    s.add(sun, sun.target);
    this.sun = sun;

    // Pastel pembe gökkuşağı
    const rainbow = new THREE.Group();
    ['#ffd1dc', '#ffe4c7', '#fff5c9', '#dff5e3', '#d9ecff', '#e9dcff'].forEach((c, i) => {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(70 - i * 2.4, 1.25, 8, 96, Math.PI),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, fog: false, depthWrite: false, toneMapped: false }),
      );
      rainbow.add(m);
    });
    rainbow.position.set(this.endX * 0.55, -8, -190);
    s.add(rainbow);

    // Bulut zemin
    const zA = -85;
    const zB = 22;
    const ground = new THREE.PlaneGeometry(x1 - x0, zB - zA, 220, 110);
    ground.rotateX(-Math.PI / 2);
    const gp = ground.attributes.position;
    const cols = new Float32Array(gp.count * 3);
    const cA = new THREE.Color('#fdeef3');
    const cB = new THREE.Color('#f6c4d5');
    const cM = new THREE.Color('#d9f2e4');
    const cL = new THREE.Color('#fff1c6');
    const tmp = new THREE.Color();
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i) + (x0 + x1) / 2;
      const z = gp.getZ(i) + (zA + zB) / 2;
      gp.setXYZ(i, x, this.groundY(x, z), z);
      tmp.copy(cA).lerp(cB, (softNoise(x * 0.6, z * 0.6) * 0.5 + 0.5) * 0.7);
      // pastel krema lekeleri: nane ve limon
      tmp.lerp(cM, smoothstep(0.35, 0.7, softNoise(x * 0.18 + 7, z * 0.2)) * 0.8);
      tmp.lerp(cL, smoothstep(0.4, 0.75, softNoise(x * 0.15 - 3, z * 0.17 + 5)) * 0.7);
      tmp.toArray(cols, i * 3);
    }
    ground.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    ground.computeVertexNormals();
    const groundMesh = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    groundMesh.receiveShadow = true;
    s.add(groundMesh);

    s.add(this.buildPath(x0 + 10, x1 - 10));

    // Krema / beze tepecikleri
    const puffs = [];
    const puffCount = low ? 900 : 1700;
    for (let i = 0; i < puffCount; i++) {
      const x = x0 + 20 + r() * (x1 - x0 - 30);
      const side = r() < 0.72 ? -1 : 1;
      const dist = 2.3 + Math.pow(r(), 1.3) * (side < 0 ? 40 : 8);
      const z = pathZ(x) + side * dist;
      if (nearExhibit(x, z, 1.6)) continue;
      const sz = (0.3 + r() * 0.55) * (1 + dist * 0.06) * (dist < 3.2 ? 0.6 : 1);
      puffs.push({ x, y: this.groundY(x, z) + sz * 0.15, z, s: sz, color: pick(['#ffffff', '#f9c5d5', '#cdeedd', '#ffeeb8', '#e2d4ff', '#cfe6ff']) });
    }
    const puffMesh = new THREE.InstancedMesh(blob(1, 1, 8), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, emissive: '#ffe8f0', emissiveIntensity: 0.02 }), puffs.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    puffs.forEach((p, i) => {
      m.makeScale(p.s * 1.3, p.s * 0.75, p.s).setPosition(p.x, p.y, p.z);
      puffMesh.setMatrixAt(i, m);
      puffMesh.setColorAt(i, c.set(p.color));
    });
    puffMesh.receiveShadow = true;
    puffMesh.castShadow = false; // yüzlerce bulut gölge geçişine girmesin
    puffMesh.computeBoundingSphere();
    s.add(puffMesh);

    // Tek kemer: dünyanın girişi. Ürünlerin arasında kemer yok, yerde küçük balon yığınları var
    const archList = archItems({ x: 3.2, y: this.groundY(3.2, pathZ(3.2)), z: pathZ(3.2), radius: 1.75, legs: 0.7, palette: PINKS, rand: r, density: 1.25 });
    this.productX.forEach((px, i) => {
      if (this.productX[i + 1] - px !== this.cfg.spacing) return; // bölge sınırında boş bırak
      const ax = px + this.cfg.spacing / 2 + (r() - 0.5);
      const side = i % 2 ? 1 : -1;
      const az = pathZ(ax) + side * (side > 0 ? 1.7 : 1.9);
      const pal = i % 3 === 0 ? SOFT : PINKS;
      // alt sırada 4, üstte 2-3 balon: yere bırakılmış bir balon yığını
      for (let k = 0; k < 7; k++) {
        const top = k >= 4;
        const a = (k / (top ? 3 : 4)) * Math.PI * 2 + r();
        const sz = top ? 0.22 + r() * 0.06 : 0.26 + r() * 0.08;
        const rad = top ? 0.18 : 0.38;
        archList.push({
          x: ax + Math.cos(a) * rad,
          y: this.groundY(ax, az) + sz * 1.05 + (top ? 0.42 : 0),
          z: az + Math.sin(a) * rad * 0.7,
          s: sz,
          color: r() < 0.1 ? '#f3d7a6' : pal[Math.floor(r() * pal.length)],
          kind: r() < 0.1 ? 'chrome' : r() < 0.25 ? 'pearl' : 'latex',
          string: 0,
          rx: (r() - 0.5) * 0.8,
          rz: (r() - 0.5) * 0.8,
          phase: r() * 6,
        });
      }
    });
    const arches = new BalloonField(archList, { castShadow: true, dynamic: false });
    s.add(arches.group);
    this.arches = arches;

    // Dev şeker hamuru kurabiyeler: balon yığınlarının karşı tarafında
    const cookies = [];
    const shapes = ['heart', 'star', 'scallop', 'circle'];
    this.productX.forEach((px, i) => {
      if (this.productX[i + 1] - px !== this.cfg.spacing) return;
      const x = px + this.cfg.spacing / 2 + (r() - 0.5) * 0.8;
      const side = i % 2 ? -1 : 1; // balonların tersi
      const z = pathZ(x) + (side < 0 ? -3.0 : 2.2);
      const sc = side < 0 ? 0.8 + r() * 0.25 : 0.45;
      const shape = shapes[i % shapes.length];
      cookies.push({ shape, x, y: this.groundY(x, z) + sc * 0.95, z, s: sc, rx: -0.28, ry: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.25, icing: pick(ICING), sprinkles: r() < 0.6, dough: r() < 0.25 ? '#b9794c' : '#ffffff' });
    });
    // Arkadaki "kurabiye ağaçları": krema tepelerine dikilmiş çubuklu kurabiyeler
    const pops = [];
    for (let i = 0; i < (low ? 30 : 60); i++) {
      const x = x0 + 25 + r() * (x1 - x0 - 40);
      const z = pathZ(x) - 6 - Math.pow(r(), 0.8) * 26;
      if (nearExhibit(x, z, 2.5)) continue;
      const sc = 0.5 + r() * 0.7 + Math.max(0, -z - 10) * 0.02;
      const stick = 1.2 + r() * 1.6;
      const y = this.groundY(x, z);
      pops.push({ x, y, z, stick, sc });
      cookies.push({ shape: pick(shapes), x, y: y + stick + sc * 0.8, z, s: sc, rx: -0.12, ry: (r() - 0.5) * 0.6, rz: (r() - 0.5) * 0.5, icing: pick(ICING), sprinkles: r() < 0.5, dough: r() < 0.2 ? '#b9794c' : '#ffffff' });
    }
    s.add(createCookies(cookies, { seed: 44 }));
    {
      const geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
      geo.translate(0, 0.5, 0);
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.6 }), pops.length);
      const mm = new THREE.Matrix4();
      pops.forEach((p, i) => mesh.setMatrixAt(i, mm.makeScale(1 + p.sc * 0.6, p.stick + p.sc * 0.4, 1 + p.sc * 0.6).setPosition(p.x, p.y, p.z)));
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      s.add(mesh);
    }
    // Yol kenarına serpilmiş renkli şekerler
    const sp = [];
    for (let i = 0; i < (low ? 1400 : 2600); i++) {
      const x = -8 + r() * (this.endX + 14);
      const side = r() < 0.6 ? -1 : 1;
      const z = pathZ(x) + side * (1.15 + Math.pow(r(), 1.6) * 5);
      if (nearExhibit(x, z, 0.8)) continue;
      sp.push({ x, y: this.groundY(x, z), z, ry: r() * 6.28 });
    }
    s.add(createGroundSprinkles(sp, { size: 1.1 }));

    // Tabela
    const sign = this.makeSign('Konsept Kurabiyeler');
    const sz = pathZ(3.2);
    sign.position.set(3.35, 3.55, sz + 0.2);
    sign.rotation.y = -0.15;
    s.add(sign);

    // Uçuşan balonlar (ipleriyle)
    const floating = [];
    const fCount = low ? 70 : 140;
    for (let i = 0; i < fCount; i++) {
      const x = -15 + r() * (this.endX + 40);
      const side = r() < 0.8 ? -1 : 1;
      const z = pathZ(x) + side * (3 + r() * (side < 0 ? 26 : 4));
      const y = (side > 0 ? 4.2 : 2.2) + r() * 7 + Math.max(0, -z) * 0.05;
      const kind = r() < 0.12 ? 'chrome' : r() < 0.25 ? 'pearl' : 'latex';
      floating.push({
        x,
        y,
        z,
        s: 0.3 + r() * 0.22,
        color: kind === 'chrome' ? pick(['#f3d7a6', '#f5c2cf', '#f7cdb8']) : pick(SOFT),
        kind,
        string: 1.2 + r() * 1.4,
        bob: 0.15 + r() * 0.2,
        sway: 0.12,
        phase: r() * 6.28,
      });
    }
    // Arka planda yavaşça yükselen dev balonlar
    for (let i = 0; i < (low ? 16 : 30); i++) {
      const x = x0 + r() * (x1 - x0);
      const z = pathZ(x) - 30 - r() * 60;
      floating.push({
        x,
        y: r() * 40,
        z,
        s: 1.4 + r() * 2.2,
        color: pick(SOFT),
        kind: r() < 0.2 ? 'pearl' : 'latex',
        string: 0,
        bob: 0.3,
        sway: 0.4,
        phase: r() * 6.28,
        rise: 0.5 + r() * 0.6,
        top: 55,
        bottom: -6,
      });
    }
    this.floating = new BalloonField(floating);
    s.add(this.floating.group);

    // Süzülen kalpler
    const hearts = [];
    for (let i = 0; i < (low ? 30 : 60); i++) {
      const x = -10 + r() * (this.endX + 20);
      const z = pathZ(x) - 2 - r() * 14;
      hearts.push({ x, y: 1.8 + r() * 5, z, s: 0.12 + r() * 0.14, ph: r() * 6.28, color: pick(['#f6a9c0', '#ffffff', '#f9c5d5', '#f3d7a6']) });
    }
    const heartMat = latexMaterial({ roughness: 0.25 });
    this.hearts = new THREE.InstancedMesh(heartGeometry(), heartMat, hearts.length);
    hearts.forEach((h, i) => this.hearts.setColorAt(i, c.set(h.color)));
    this.hearts.frustumCulled = false;
    this.heartItems = hearts;
    s.add(this.hearts);

    // Işıltılar
    s.add(
      createMotes({
        count: low ? 260 : 600,
        box: new THREE.Box3(new THREE.Vector3(-10, 0.2, -14), new THREE.Vector3(this.endX + 10, 7, 6)),
        uniforms: U,
        color: '#ffffff',
        size: 11,
        rise: 0.12,
        seed: 12,
      }),
    );
    // Havada süzülen şeker serpintisi
    this.confetti = new FallingPetals({ count: low ? 70 : 150, colors: SPRINKLE_COLORS, size: 0.05 });
    s.add(this.confetti.mesh);

    // Final: dev kalp balon kümesi
    this.buildFinale(this.endX - 1);
  }

  /**
   * Kategori işareti: kapı değil, bir balon demetinin havada taşıdığı tabela.
   * Patikanın yanında süzülür, hafifçe sallanır.
   */
  buildGate(x, text, gate) {
    const r = rng(700 + Math.round(x * 10));
    const gi = this.gates.indexOf(gate);
    const z = this.pathZ(x) - 1.0;
    const g = new THREE.Group();
    g.position.set(x + 0.4, this.groundY(x, z), z);
    g.rotation.y = -0.12;
    g.scale.setScalar(1.25);

    const SIGN_Y = 2.35;
    const sign = this.makeSign(text);
    sign.position.set(0, SIGN_Y, 0);
    g.add(sign);

    // Tabelanın üst köşelerine bağlı iki demet
    const palette = gi % 2 ? SOFT : PINKS;
    const items = [];
    const corners = [-0.82, 0.82];
    corners.forEach((cx, ci) => {
      const anchor = new THREE.Vector3(cx, SIGN_Y + 0.3, 0);
      const n = 9;
      for (let k = 0; k < n; k++) {
        const a = r() * Math.PI * 2;
        const rr = Math.sqrt(r()) * 0.5;
        const sz = 0.2 + r() * 0.13;
        const kind = r() < 0.12 ? 'chrome' : r() < 0.25 ? 'pearl' : 'latex';
        items.push({
          x: cx * 1.15 + Math.cos(a) * rr + (ci ? 0.1 : -0.1),
          y: SIGN_Y + 1.55 + Math.sin(a) * rr * 0.8 + r() * 0.3,
          z: (r() - 0.5) * 0.5,
          s: sz,
          color: kind === 'chrome' ? (r() < 0.5 ? '#f3d7a6' : '#f5c2cf') : palette[Math.floor(r() * palette.length)],
          kind,
          string: k < 5 ? 1 : 0, // birkaç ip yeterli
          anchor,
          rx: (r() - 0.5) * 0.5,
          rz: (r() - 0.5) * 0.6,
          phase: r() * 6,
        });
      }
    });
    const field = new BalloonField(items, { castShadow: true, dynamic: false });
    g.add(field.group);

    // Zeminde yumuşak gölge: tabelanın havada süzüldüğü hissi
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.9),
      new THREE.MeshBasicMaterial({ map: radialTexture('rgba(214,120,150,0.35)', 'rgba(214,120,150,0)', 128, 0.1), transparent: true, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    g.add(shadow);

    this.scene.add(g);
    (this.signs ||= []).push({ group: g, baseY: g.position.y, phase: gi * 1.7 });
  }

  makeSign(text) {
    const W = 640;
    const H = 180;
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(8, 8, W - 16, H - 16, 80);
      g.fill();
      g.strokeStyle = '#f3a9bf';
      g.lineWidth = 6;
      g.setLineDash([2, 14]);
      g.lineCap = 'round';
      g.beginPath();
      g.roundRect(24, 24, W - 48, H - 48, 66);
      g.stroke();
      g.fillStyle = '#c8607f';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 600 80px Fraunces, Georgia, serif';
      g.fillText(text, W / 2, H / 2 + 4, W - 90);
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1 * (H / W)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  }

  buildPath(x0, x1) {
    const width = 2.1;
    const pos = [];
    const uv = [];
    const idx = [];
    let k = 0;
    for (let x = x0; x <= x1; x += 0.5) {
      const z = this.pathZ(x);
      const dz = (this.pathZ(x + 0.01) - z) / 0.01;
      const len = Math.hypot(1, dz);
      const nx = -dz / len;
      const nz = 1 / len;
      for (const side of [-1, 1]) {
        const px = x + nx * side * width * 0.5;
        const pz = z + nz * side * width * 0.5;
        pos.push(px, this.groundY(px, pz) + 0.03, pz);
        uv.push(x * 0.3, side < 0 ? 0 : 1);
      }
      if (k > 0) {
        const a = (k - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      k++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tex = canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#f2a7bf';
        g.fillRect(0, 26, w, h - 52);
        // fistolu kenar
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 8; i++) {
          g.beginPath();
          g.arc(i * 32 + 16, 26, 16, 0, Math.PI * 2);
          g.arc(i * 32 + 16, h - 26, 16, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#f2a7bf';
        g.fillRect(0, 36, w, h - 72);
        // puantiyeler
        g.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 3; j++) {
            g.beginPath();
            g.arc(i * 64 + 32 + (j % 2) * 32, 80 + j * 48, 9, 0, Math.PI * 2);
            g.fill();
          }
        }
      },
      { repeat: true },
    );
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }

  buildFinale(x) {
    const r = rng(91);
    const z = this.pathZ(x) - 3.2;
    const items = [];
    // kalp formunda balon duvarı
    for (let i = 0; i < 160; i++) {
      const t = r() * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const k = 0.11 * (0.75 + r() * 0.3);
      items.push({
        x: x + hx * k,
        y: 2.6 + hy * k,
        z: z + (r() - 0.5) * 0.4,
        s: 0.15 + r() * 0.12,
        color: r() < 0.15 ? '#ffffff' : pick(['#f6a9c0', '#f9c5d5', '#f3b8cb']),
        kind: r() < 0.15 ? 'pearl' : 'latex',
        string: 0,
        bob: 0.02,
        sway: 0.01,
        phase: r() * 6,
        rx: (r() - 0.5),
        rz: (r() - 0.5),
      });
    }
    function pick(a) {
      return a[Math.floor(r() * a.length)];
    }
    this.finale = new BalloonField(items, { castShadow: true, dynamic: false });
    this.scene.add(this.finale.group);
    // balon kalbin önünde dev, kalp şeklinde kurabiye
    const y = this.groundY(x, z + 0.6);
    this.scene.add(createCookies([{ shape: 'heart', x, y: y + 1.0, z: z + 0.6, s: 1.0, rx: -0.15, icing: '#f6a9c0', sprinkles: true }], { seed: 3 }));
  }

  decorateExhibit(g, { w, h, centerY, index }) {
    const r = rng(500 + index);
    // Pembe kaide
    const ped = (this._pedMat ||= new THREE.MeshPhysicalMaterial({ color: '#fde4ec', roughness: 0.4, clearcoat: 0.6 }));
    const gold = (this._goldMat ||= new THREE.MeshStandardMaterial({ color: '#f3d7a6', roughness: 0.25, metalness: 1 }));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.32, 40), ped);
    base.position.y = 0.16;
    base.castShadow = base.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.02, 8, 48), gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.32;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, centerY - h / 2, 12), gold);
    post.position.set(0, (centerY - h / 2) / 2 + 0.3, -0.12);
    g.add(base, rim, post);

    // Çerçevenin köşelerinde balon kümeleri
    const items = [];
    const corners = [
      [-w / 2 - 0.05, centerY + h / 2],
      [w / 2 + 0.05, centerY + h / 2 - 0.3],
    ];
    corners.forEach(([cx, cy], ci) => {
      const n = ci === 0 ? 7 : 4;
      for (let i = 0; i < n; i++) {
        const sz = 0.12 + r() * 0.12;
        const kind = r() < 0.14 ? 'chrome' : r() < 0.2 ? 'pearl' : 'latex';
        items.push({
          x: cx + (r() - 0.5) * 0.45,
          y: cy + (r() - 0.3) * 0.4,
          z: 0.05 + (r() - 0.5) * 0.3,
          s: sz,
          color: kind === 'chrome' ? (r() < 0.5 ? '#f3d7a6' : '#f5c2cf') : PINKS[Math.floor(r() * PINKS.length)],
          kind,
          string: 0,
          bob: 0.02,
          sway: 0.015,
          phase: r() * 6,
          rx: (r() - 0.5) * 1.2,
          rz: (r() - 0.5) * 1.4,
        });
      }
    });
    // üstte ipli üç balon
    for (let i = 0; i < 3; i++) {
      items.push({
        x: -w / 2 + 0.1 + i * 0.22,
        y: centerY + h / 2 + 1.0 + r() * 0.4,
        z: 0,
        s: 0.24,
        color: ['#f6a9c0', '#ffffff', '#f9c5d5'][i],
        kind: i === 1 ? 'pearl' : 'latex',
        string: 1,
        anchor: new THREE.Vector3(-w / 2 - 0.05, centerY + h / 2, 0.05),
        bob: 0.08,
        sway: 0.08,
        phase: r() * 6,
      });
    }
    const field = new BalloonField(items, { castShadow: false, dynamic: false });
    g.add(field.group);
    (this.exhibitBalloons ||= []).push(field);
  }

  onUpdate(dt, time) {
    const c = this.character.group.position;
    this.sun.position.set(c.x - 6, 14, c.z + 8);
    this.sun.target.position.set(c.x + 1, 0, c.z - 1);
    this.floating.update(dt, time);
    // sabit balon grupları güncellenmez; kategori tabelaları sadece grup olarak hafifçe sallanır
    this.signs?.forEach((sg) => {
      sg.group.position.y = sg.baseY + Math.sin(time * 0.9 + sg.phase) * 0.06;
      sg.group.rotation.z = Math.sin(time * 0.7 + sg.phase) * 0.025;
    });
    this.confetti.update(dt, time, c);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    this.heartItems.forEach((h, i) => {
      e.set(Math.sin(time * 0.6 + h.ph) * 0.3, time * 0.5 + h.ph, Math.sin(time * 0.8 + h.ph) * 0.15);
      v.set(h.x, h.y + Math.sin(time * 0.9 + h.ph) * 0.25, h.z);
      m.compose(v, q.setFromEuler(e), sc.setScalar(h.s));
      this.hearts.setMatrixAt(i, m);
    });
    this.hearts.instanceMatrix.needsUpdate = true;
  }
}
