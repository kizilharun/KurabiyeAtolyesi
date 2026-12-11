import * as THREE from 'three';
import { WalkWorld } from '../core/WalkWorld.js';
import { createSky } from '../core/Sky.js';
import { createGrass, createFlowerField, createTrees, createBushes, createMotes, FallingPetals, Butterfly, createSkyClouds } from '../core/nature.js';
import { canvasTexture, rng, smoothstep, softNoise } from '../core/utils.js';
import { createCookies, createWindmill } from '../core/cookies.js';

const FLOWER_COLORS = {
  daisy: ['#ffffff', '#fffaf0', '#fff6e4'],
  cosmos: ['#e8483b', '#f0614a', '#d93a32', '#f57a5c'], // gelincik
  tulip: ['#ffd27a', '#ffc36a', '#fff0b8'],
  lavender: ['#6f8fe0', '#7f9cf0', '#9bb2ff'], // peygamber çiçeği
  pom: ['#ffe08a', '#fff1b8', '#f7c873'],
  rose: ['#f6b48f', '#ffd0b0', '#fff0e0'],
};

/**
 * Tereyağlı Klasikler — altın saatte bir buğday tarlası: dönen yel değirmenleri, gelincikler,
 * havada un tozu ve tarlaya yerleştirilmiş dev tereyağlı kurabiyeler.
 */
export class ClassicsWorld extends WalkWorld {
  constructor(ctx, products, categories = []) {
    super(ctx, products, {
      spacing: 9.5,
      startX: 9,
      fog: ['#f7e4c2', 22, 105],
      frameColor: '#fffaf3',
      plaqueBg: '#fffaf2',
      plaqueInk: '#4f3b2c',
      accent: '#c0803d',
      glowColor: '#fff3d1',
      envIntensity: 0.3,
      shadowColor: 'rgba(80,50,20,0.5)',
    }, categories);
  }

  groundY(x, z) {
    const d = z - this.pathZ(x);
    const ad = Math.abs(d);
    const behind = d < 0 ? 1 : 0.25;
    const hills = smoothstep(2.6, 26, ad) * (1.4 + softNoise(x, z) * 1.3) * behind;
    const far = d < 0 ? smoothstep(25, 70, ad) * (5 + softNoise(x * 0.5, z * 0.5) * 4) : 0;
    const micro = smoothstep(1.2, 3, ad) * softNoise(x * 3.1, z * 2.7) * 0.06;
    return hills + far + micro;
  }

  async buildEnvironment() {
    const s = this.scene;
    const U = this.uniforms;
    const r = rng(21);
    const x0 = -45;
    const x1 = this.endX + 70;
    const low = this.mobile;

    // Gökyüzü
    const sky = createSky({ top: '#93c3e4', horizon: '#ffe0b0', bottom: '#f6e4c0', sun: '#ffe3a6', sunDir: new THREE.Vector3(0.45, 0.14, -1), sunSize: 0.05, sunGlow: 0.85 });
    s.add(sky);
    this.followers.push(sky);
    s.add(createSkyClouds({ count: 16, xRange: [x0 - 80, x1 + 80], tint: '255,236,214', opacity: 0.85 }));

    // Işıklar
    s.add(new THREE.HemisphereLight('#fff2dc', '#a5844a', 1.45));
    const sun = new THREE.DirectionalLight('#ffdca6', 2.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    const sc = sun.shadow.camera;
    sc.left = -16;
    sc.right = 16;
    sc.top = 12;
    sc.bottom = -12;
    sc.near = 1;
    sc.far = 60;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    s.add(sun, sun.target);
    this.sun = sun;

    // Zemin
    const segX = 260;
    const segZ = 120;
    const zA = -85;
    const zB = 22;
    const ground = new THREE.PlaneGeometry(x1 - x0, zB - zA, segX, segZ);
    ground.rotateX(-Math.PI / 2);
    const gp = ground.attributes.position;
    const cols = new Float32Array(gp.count * 3);
    const cA = new THREE.Color('#b38d3e');
    const cB = new THREE.Color('#d6b25d');
    const cPath = new THREE.Color('#dcc58f');
    const tmp = new THREE.Color();
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i) + (x0 + x1) / 2;
      const z = gp.getZ(i) + (zA + zB) / 2;
      gp.setXYZ(i, x, this.groundY(x, z), z);
      const n = softNoise(x * 0.7, z * 0.9) * 0.5 + 0.5;
      tmp.copy(cA).lerp(cB, n);
      const near = 1 - smoothstep(1, 3.5, Math.abs(z - this.pathZ(x)));
      tmp.lerp(cPath, near * 0.5);
      tmp.toArray(cols, i * 3);
    }
    ground.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    ground.computeVertexNormals();
    const groundMesh = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    groundMesh.receiveShadow = true;
    s.add(groundMesh);

    // Patika
    s.add(this.buildPath(x0 + 10, x1 - 10));

    // Çimen
    const pathZ = (x) => this.pathZ(x);
    const exPos = this.productX.map((_, i) => this.exhibitPos(i));
    const nearExhibit = (x, z, rad) => exPos.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < rad * rad);
    const grassCount = low ? 32000 : 72000;
    const span = this.endX + 30;
    s.add(
      createGrass({
        count: grassCount,
        uniforms: U,
        base: '#9a772c',
        tip: '#ecc865',
        tip2: '#f8e0a0',
        width: 0.05,
        place: (i, rr) => {
          const x = -14 + rr() * span;
          // patikaya yakın yoğun, uzakta seyrek
          const side = rr() < 0.66 ? -1 : 1;
          const dist = 1.1 + Math.pow(rr(), 1.5) * (side < 0 ? 22 : 7);
          const z = pathZ(x) + side * dist;
          if (dist < 1.35 && rr() > 0.3) return null;
          if (nearExhibit(x, z, 0.9) && rr() > 0.3) return null;
          let h = 0.26 + rr() * 0.3 + (dist > 3 && side < 0 ? 0.22 : 0); // arkada boylu başaklar
          if (side > 0) h *= 0.72; // kameraya yakın tarafta kısa çimen
          if (dist < 1.8) h *= 0.6; // patika kenarı biçilmiş gibi
          return { x, y: this.groundY(x, z), z, h };
        },
      }),
    );

    // Çiçekler
    const lists = { daisy: [], cosmos: [], tulip: [], lavender: [], pom: [], rose: [] };
    const types = ['cosmos', 'cosmos', 'daisy', 'lavender', 'cosmos', 'pom'];
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const flowerCount = low ? 900 : 1700;
    for (let i = 0; i < flowerCount; i++) {
      const x = -12 + r() * span;
      const side = r() < 0.7 ? -1 : 1;
      const dist = 1.4 + Math.pow(r(), 1.35) * (side < 0 ? 16 : 4.2);
      const z = pathZ(x) + side * dist;
      if (nearExhibit(x, z, 1.3)) continue;
      // çiçekleri kümeler halinde renklendir
      const patch = Math.floor((x + 100) / 4.5) + Math.floor(z / 3) * 7;
      const t = types[Math.abs(patch) % types.length];
      const type = r() < 0.75 ? t : pick(types);
      const s0 = (0.8 + r() * 0.55) * (side > 0 ? 0.85 : 1);
      lists[type].push({ x, y: this.groundY(x, z) - 0.02, z, s: s0, ry: (r() - 0.5) * 0.8, color: pick(FLOWER_COLORS[type]) });
    }

    // Sergilerin önüne çalı + çiçek kümeleri
    const bushes = [];
    exPos.forEach((p, i) => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + i;
        const rad = 0.75 + r() * 0.35;
        const bx = p.x + Math.cos(a) * rad;
        const bz = p.z + Math.sin(a) * rad * 0.55 + 0.25;
        bushes.push({ x: bx, y: this.groundY(bx, bz), z: bz, s: 0.38 + r() * 0.2, color: pick(['#c9a24c', '#b8923f', '#d8b55e']) });
        for (let f = 0; f < 4; f++) {
          const fx = bx + (r() - 0.5) * 0.5;
          const fz = bz + 0.15 + r() * 0.3;
          const type = pick(['cosmos', 'daisy', 'cosmos', 'lavender']);
          lists[type].push({ x: fx, y: this.groundY(fx, fz) - 0.05, z: fz, s: 0.75 + r() * 0.3, ry: r(), color: pick(FLOWER_COLORS[type]) });
        }
      }
    });
    createFlowerField(lists, U).forEach((m) => s.add(m));

    // Ağaçlar: sonbahar renginde, tarlanın arkasında
    const trees = [];
    const blossom = ['#e3a04a', '#d9822f', '#efc15c', '#c96a35'];
    const green = ['#a7a84f', '#8f9d4a', '#b9b45a', '#9aa955'];
    for (let x = x0; x < x1; x += 2.2 + r() * 2.8) {
      const rows = r() < 0.5 ? 1 : 2;
      for (let k = 0; k < rows; k++) {
        const dz = 12 + k * 9 + r() * 10 + (k === 0 ? 0 : 4);
        const tx = x + (r() - 0.5) * 2;
        const tz = pathZ(tx) - dz;
        if (nearExhibit(tx, tz, 3)) continue;
        const isBlossom = r() < 0.45;
        trees.push({ x: tx, y: this.groundY(tx, tz) - 0.1, z: tz, s: 0.85 + r() * 0.75 + k * 0.2, ry: r() * 6.28, variant: Math.floor(r() * 3), color: pick(isBlossom ? blossom : green), near: k === 0 });
      }
    }
    // uzak tepeler üzerinde ufak ağaçlar
    for (let i = 0; i < 160; i++) {
      const tx = x0 + r() * (x1 - x0);
      const tz = pathZ(tx) - 32 - r() * 45;
      trees.push({ x: tx, y: this.groundY(tx, tz) - 0.2, z: tz, s: 1.2 + r() * 1.2, ry: r() * 6, variant: Math.floor(r() * 3), color: pick([...green, ...blossom.slice(0, 2)]), near: false });
    }
    // sadece patikaya en yakın sıra gölge düşürür; uzak ağaçlar gölge hesabına girmez
    createTrees(trees.filter((t) => t.near), U).forEach((m) => s.add(m));
    createTrees(trees.filter((t) => !t.near), U, { castShadow: false }).forEach((m) => s.add(m));
    s.add(createBushes(bushes));

    // Yel değirmenleri (arkada, yavaşça dönen kanatlar)
    this.mills = [];
    for (const [mx, dz, sc] of [
      [6, 15, 1.25],
      [this.endX * 0.45, 19, 1.5],
      [this.endX * 0.78, 14, 1.15],
      [this.endX + 8, 22, 1.6],
    ]) {
      const mz = pathZ(mx) - dz;
      const mill = createWindmill({ scale: sc });
      mill.group.position.set(mx, this.groundY(mx, mz) - 0.1, mz);
      mill.group.rotation.y = 0.25 + r() * 0.3;
      s.add(mill.group);
      this.mills.push(mill);
    }

    // Saman balyaları
    const bales = [];
    for (let x = -6; x < this.endX + 10; x += 5 + r() * 7) {
      const dz = 4.5 + r() * 6;
      const z = pathZ(x) - dz;
      if (nearExhibit(x, z, 2.2)) continue;
      bales.push({ x, z, ry: r() * 3 });
      if (r() < 0.5) bales.push({ x: x + 1.15, z: z + (r() - 0.5) * 0.4, ry: r() * 3 });
    }
    {
      const geo = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 20);
      geo.rotateZ(Math.PI / 2);
      const tex = canvasTexture(256, 128, (g, w, h) => {
        const rr = rng(8);
        g.fillStyle = '#e2bd62';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) {
          g.strokeStyle = `rgba(${150 + rr() * 90},${110 + rr() * 70},${40 + rr() * 30},0.5)`;
          g.lineWidth = 1 + rr();
          const x = rr() * w;
          const y = rr() * h;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (rr() - 0.5) * 30, y + (rr() - 0.5) * 6);
          g.stroke();
        }
      });
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }), bales.length);
      const m = new THREE.Matrix4();
      bales.forEach((b, i) => mesh.setMatrixAt(i, m.makeRotationY(b.ry).setPosition(b.x, this.groundY(b.x, b.z) + 0.5, b.z)));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      s.add(mesh);
    }

    // Dev tereyağlı kurabiyeler: tarlaya dikilmiş ve yere yatmış
    const cookies = [];
    const shapes = ['circle', 'scallop', 'circle', 'heart', 'star'];
    this.productX.forEach((px, i) => {
      // iki sergi arasına, patikanın arkasına bir dev kurabiye
      const x = px + this.cfg.spacing * 0.5 + (r() - 0.5) * 1.5;
      const z = pathZ(x) - 3.2 - r() * 1.5;
      if (nearExhibit(x, z, 2)) return;
      const sc = 0.75 + r() * 0.35;
      const shape = shapes[i % shapes.length];
      cookies.push({ shape, x, y: this.groundY(x, z) + sc * 0.92, z, s: sc, rx: -0.32, ry: (r() - 0.5) * 0.6, rz: (r() - 0.5) * 0.3, chips: shape === 'circle', icing: shape === 'heart' ? '#f4b6c4' : shape === 'star' ? '#fff3d6' : null });
      // yanında yere düşmüş küçük bir kurabiye
      const x2 = x + 1.1;
      const z2 = z + 0.6;
      cookies.push({ shape: 'circle', x: x2, y: this.groundY(x2, z2) + 0.06, z: z2, s: 0.32, rx: -Math.PI / 2 + 0.1, rz: r() * 6, chips: true });
    });
    // uzakta tarla içinde kocaman kurabiyeler
    for (let i = 0; i < 8; i++) {
      const x = -8 + r() * (this.endX + 16);
      const z = pathZ(x) - 9 - r() * 10;
      const sc = 1.4 + r() * 1.0;
      cookies.push({ shape: pick(shapes), x, y: this.groundY(x, z) + sc * 0.85, z, s: sc, rx: -0.2, ry: (r() - 0.5) * 0.8, chips: r() < 0.6 });
    }
    s.add(createCookies(cookies, { seed: 5 }));

    // Giriş kemeri ve son durak
    this.buildArch(3.2);
    this.buildBench(this.endX - 1.2);

    // Ön planda çit parçaları
    this.buildFence(r, exPos);

    // Polen ve ışık zerreleri
    s.add(
      createMotes({
        count: low ? 220 : 520,
        box: new THREE.Box3(new THREE.Vector3(-10, 0.2, -12), new THREE.Vector3(this.endX + 10, 4.5, 6)),
        uniforms: U,
        color: '#fff8e6',
        size: 10,
        rise: 0.06,
      }),
    );

    // Düşen çiçek yaprakları
    // süzülen başak kabukları / un tozları
    this.petals = new FallingPetals({ count: low ? 60 : 120, colors: ['#f7e3a8', '#fff6e0', '#e9c46a', '#f3d58a'], size: 0.055 });
    s.add(this.petals.mesh);

    // Kelebekler
    const wingColors = [
      ['#f39a4a', '#fff1d6'],
      ['#fcd77f', '#fff9e6'],
      ['#ffffff', '#fff1dc'],
      ['#e8705a', '#ffe9dc'],
      ['#9ed3f0', '#f3fbff'],
    ];
    this.butterflies = wingColors.map((c, i) => {
      const b = new Butterfly(i * 1.7 + 0.3, c);
      b.group.position.set(i * 1.5, 1.5, -1);
      s.add(b.group);
      return b;
    });
  }

  buildPath(x0, x1) {
    const width = 2.0;
    const step = 0.5;
    const pos = [];
    const uv = [];
    const idx = [];
    let k = 0;
    for (let x = x0; x <= x1; x += step) {
      const z = this.pathZ(x);
      const dz = (this.pathZ(x + 0.01) - z) / 0.01;
      const len = Math.hypot(1, dz);
      const nx = -dz / len;
      const nz = 1 / len;
      for (const side of [-1, 1]) {
        const px = x + nx * side * width * 0.5;
        const pz = z + nz * side * width * 0.5;
        pos.push(px, this.groundY(px, pz) + 0.025, pz);
        uv.push(x * 0.25, side < 0 ? 0 : 1);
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
      512,
      256,
      (g, w, h) => {
        const r = rng(4);
        g.clearRect(0, 0, w, h);
        // yumuşak kenarlı toprak yol
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, 'rgba(226,205,166,0)');
        grd.addColorStop(0.2, 'rgba(226,205,166,0.85)');
        grd.addColorStop(0.5, 'rgba(236,218,184,1)');
        grd.addColorStop(0.8, 'rgba(226,205,166,0.85)');
        grd.addColorStop(1, 'rgba(226,205,166,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
        // çakıl taşları
        for (let i = 0; i < 260; i++) {
          const y = h * (0.2 + r() * 0.6);
          g.fillStyle = `rgba(${180 + r() * 50},${160 + r() * 40},${130 + r() * 30},${0.35 + r() * 0.4})`;
          g.beginPath();
          g.ellipse(r() * w, y, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
        // basamak taşları
        for (let i = 0; i < 4; i++) {
          const x = (i + 0.5) * (w / 4) + (r() - 0.5) * 30;
          g.fillStyle = 'rgba(244,234,214,0.9)';
          g.beginPath();
          g.ellipse(x, h * (0.45 + (r() - 0.5) * 0.15), 34 + r() * 10, 24 + r() * 8, r(), 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(190,170,140,0.35)';
          g.lineWidth = 3;
          g.stroke();
        }
      },
      { repeat: true },
    );
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }

  /** Kategori bölgesinin girişi: çiçekli kemer + tabela */
  buildGate(x, text) {
    this.buildArch(x, text);
  }

  buildArch(x, text = 'Tereyağlı Klasikler') {
    const g = new THREE.Group();
    const z = this.pathZ(x);
    g.position.set(x, this.groundY(x, z), z);
    const wood = new THREE.MeshStandardMaterial({ color: '#c99563', roughness: 0.75 });
    const R = 1.45;
    const postH = 2.1;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, postH, 10), wood);
      post.position.set(0, postH / 2, side * R);
      post.castShadow = true;
      g.add(post);
    }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.06, 8, 40, Math.PI), wood);
    arc.rotation.y = Math.PI / 2;
    arc.position.y = postH;
    arc.castShadow = true;
    g.add(arc);

    // kemeri saran başaklar ve gelincikler
    const r = rng(77);
    const leaves = [];
    const blooms = [];
    const pts = [];
    for (let i = 0; i < 70; i++) {
      const t = i / 69;
      const L = postH * 2 + Math.PI * R;
      const s = t * L;
      let p;
      if (s < postH) p = new THREE.Vector3(0, s, -R);
      else if (s < postH + Math.PI * R) {
        const a = Math.PI - (s - postH) / R;
        p = new THREE.Vector3(0, postH + Math.sin(a) * R, Math.cos(a) * R);
      } else p = new THREE.Vector3(0, postH - (s - postH - Math.PI * R), R);
      pts.push(p);
    }
    pts.forEach((p, i) => {
      if (p.y < 0.4) return;
      for (let k = 0; k < 2; k++) leaves.push(p.clone().add(new THREE.Vector3((r() - 0.5) * 0.3, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25)));
      if (i % 2 === 0) blooms.push(p.clone().add(new THREE.Vector3(0.12 + r() * 0.1, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2)));
    });
    const leafMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.085, 1), new THREE.MeshStandardMaterial({ color: '#e0b552', roughness: 0.85 }), leaves.length);
    const bloomMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 1), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.6 }), blooms.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const pal = ['#e8483b', '#ffffff', '#f0614a', '#fff1a8', '#6f8fe0'];
    leaves.forEach((p, i) => leafMesh.setMatrixAt(i, m.makeScale(0.6 + r() * 0.3, 1.4 + r() * 0.6, 0.6 + r() * 0.3).setPosition(p)));
    blooms.forEach((p, i) => {
      bloomMesh.setMatrixAt(i, m.makeScale(1 + r() * 0.5, 1 + r() * 0.5, 1 + r() * 0.5).setPosition(p));
      bloomMesh.setColorAt(i, c.set(pal[i % pal.length]));
    });
    leafMesh.castShadow = true;
    g.add(leafMesh, bloomMesh);

    // tabela
    const sign = this.makeSign(text, '#fff8ec', '#6b4429', '#d39a4f');
    sign.position.set(0.12, postH + R + 0.35, 0);
    sign.rotation.y = -0.15;
    g.add(sign);
    this.scene.add(g);
  }

  makeSign(text, bg, ink, accent) {
    const W = 640;
    const H = 180;
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = bg;
      g.beginPath();
      g.roundRect(8, 8, W - 16, H - 16, 80);
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = 6;
      g.setLineDash([2, 14]);
      g.lineCap = 'round';
      g.beginPath();
      g.roundRect(24, 24, W - 48, H - 48, 66);
      g.stroke();
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 600 78px Fraunces, Georgia, serif';
      g.fillText(text, W / 2, H / 2 + 4, W - 90);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1 * (H / W)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
    return m;
  }

  buildBench(x) {
    const z = this.pathZ(x) - 2.4;
    const g = new THREE.Group();
    g.position.set(x, this.groundY(x, z), z);
    g.rotation.y = -0.2;
    const wood = new THREE.MeshStandardMaterial({ color: '#c99563', roughness: 0.75 });
    const box = (w, h, d, px, py, pz) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
      b.position.set(px, py, pz);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
    };
    for (let i = 0; i < 3; i++) box(1.6, 0.05, 0.12, 0, 0.45, -0.14 + i * 0.15);
    for (let i = 0; i < 2; i++) box(1.6, 0.1, 0.04, 0, 0.75 + i * 0.18, -0.25);
    for (const sx of [-0.7, 0.7]) {
      box(0.06, 0.45, 0.06, sx, 0.22, 0.12);
      box(0.06, 1.0, 0.06, sx, 0.5, -0.25);
    }
    const sign = this.makeSign('Afiyet olsun', '#fff8ec', '#6b4429', '#d39a4f');
    sign.position.set(0, 1.65, -0.3);
    sign.scale.setScalar(0.7);
    g.add(sign);
    this.scene.add(g);
  }

  buildFence(r, exPos) {
    const pickets = [];
    const rails = [];
    for (let x = -6; x < this.endX + 6; x += 0.32) {
      const seg = Math.floor((x + 6) / 7);
      if (seg % 3 === 1) continue; // aralıklı parçalar
      const z = this.pathZ(x) + 2.7;
      pickets.push(new THREE.Vector3(x, this.groundY(x, z), z));
    }
    const geo = new THREE.BoxGeometry(0.07, 0.42, 0.03);
    geo.translate(0, 0.21, 0);
    // sivri uç
    const tip = new THREE.ConeGeometry(0.05, 0.08, 4);
    const mat = new THREE.MeshStandardMaterial({ color: '#d8ad7a', roughness: 0.75 });
    const mesh = new THREE.InstancedMesh(geo, mat, pickets.length);
    const tips = new THREE.InstancedMesh(tip, mat, pickets.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
    pickets.forEach((p, i) => {
      const lean = (r() - 0.5) * 0.06;
      m.makeRotationZ(lean).setPosition(p);
      mesh.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(p.x - lean * 0.42, p.y + 0.46, p.z), q, new THREE.Vector3(1, 1, 0.45));
      tips.setMatrixAt(i, m);
    });
    // yatay kirişler
    for (let i = 1; i < pickets.length; i++) {
      const a = pickets[i - 1];
      const b = pickets[i];
      if (b.x - a.x > 0.5) continue;
      rails.push([a, b]);
    }
    const railGeo = new THREE.BoxGeometry(1, 0.035, 0.02);
    const railMesh = new THREE.InstancedMesh(railGeo, mat, rails.length * 2);
    rails.forEach(([a, b], i) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      const ang = Math.atan2(-(b.z - a.z), b.x - a.x);
      for (const [k, y] of [
        [0, 0.12],
        [1, 0.3],
      ]) {
        m.compose(new THREE.Vector3(mid.x, mid.y + y, mid.z - 0.025), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang), new THREE.Vector3(len, 1, 1));
        railMesh.setMatrixAt(i * 2 + k, m);
      }
    });
    for (const im of [mesh, tips, railMesh]) {
      im.castShadow = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    }
  }

  decorateExhibit(g, { w, h, centerY }) {
    // Ahşap şövale
    const wood = (this._wood ||= new THREE.MeshStandardMaterial({ color: '#c79a72', roughness: 0.8 }));
    const top = centerY + h / 2 + 0.05;
    const legGeo = (this._legGeo ||= new THREE.CylinderGeometry(0.035, 0.045, 1, 6));
    const leg = (x, z, tilt, tiltX, len) => {
      const m = new THREE.Mesh(legGeo, wood);
      m.scale.y = len;
      m.position.set(x, len / 2 - 0.02, z);
      m.rotation.set(tiltX, 0, tilt);
      m.castShadow = true;
      g.add(m);
    };
    const span = w * 0.42;
    leg(-span, -0.08, 0.12, 0, top);
    leg(span, -0.08, -0.12, 0, top);
    leg(0, -0.55, 0, -0.32, top * 0.95);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.06, 0.18), wood);
    ledge.position.set(0, centerY - h / 2 - 0.12, 0.02);
    ledge.castShadow = true;
    g.add(ledge);
  }

  onUpdate(dt, time) {
    const c = this.character.group.position;
    this.sun.position.set(c.x + 7, 13, c.z - 9);
    this.sun.target.position.set(c.x + 2, 0, c.z - 1);
    this.petals.update(dt, time, c);
    this.butterflies.forEach((b) => b.update(dt, time, c));
    this.mills.forEach((m) => m.update(dt));
  }
}
