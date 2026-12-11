import * as THREE from 'three';
import { WalkWorld } from '../core/WalkWorld.js';
import { createMotes, glowTexture } from '../core/ambient.js';
import { createCookies } from '../core/cookies.js';
import { canvasTexture, rng } from '../core/utils.js';

/**
 * Atölyenin içi: karakter, pötikareli bir yolluk üzerinde uzun bir pastane boyunca yürür.
 * Arkada krem sıvalı duvar ve adaçayı lambri, kemerli pencerelerden süzülen ışık, kavanozlu raflar,
 * sarkan sarmaşıklar ve sarkıt lambalar. Ürünler ahşap şövalelerde, arkalarındaki pötikare örtülü
 * masalarda kurabiye tabakları ve fanuslu kek standları durur.
 *
 * Alt sınıflar `theme` verir ve isterse decorateRoom()/buildFinale() ile kendi süslerini ekler.
 */
const WALL_Z = -5.2; // patikaya göre arka duvar
const WALL_H = 8.5;

export class BakeryWorld extends WalkWorld {
  constructor(ctx, products, categories, theme) {
    super(
      ctx,
      products,
      {
        spacing: 8.5,
        startX: 8,
        fog: [theme.fog, 26, 70],
        frameColor: theme.frame,
        plaqueBg: theme.plaqueBg,
        plaqueInk: theme.ink,
        accent: theme.accent,
        glowColor: theme.glow,
        envIntensity: 0.35,
        camDist: 0.74, // oda içi: kamera biraz daha yakın
        focusDist: 1.0, // ürünün önünde dururken kız da şövale de kadrajda kalsın
        charHeight: 2.3, // pastacı kız ekranda belirgin olsun
        portraitK: 1.28, // telefonda kamera daha yakın: kız küçük kalmasın
        lookLift: 0.45, // bakış yukarıda, boş zemin azalsın
        shadowColor: 'rgba(90,55,35,0.45)',
      },
      categories,
    );
    this.theme = theme;
    this.cookieItems = [];
  }

  // Atölye düz bir zemin; yolluk hafifçe kıvrılır
  pathZ(x) {
    return Math.sin(x * 0.06 + 0.4) * 0.45;
  }
  groundY() {
    return 0;
  }

  async buildEnvironment() {
    const s = this.scene;
    const T = this.theme;
    const low = this.mobile;
    this.x0 = -30;
    this.x1 = this.endX + 30;
    const len = this.x1 - this.x0;
    const mid = (this.x0 + this.x1) / 2;
    this.r = rng(T.seed || 7);

    s.background = new THREE.Color(T.fog);

    // Işık: sıcak ortam + pencereden gelen güneş
    s.add(new THREE.HemisphereLight('#fff6ea', T.floorB, 1.55));
    const sun = new THREE.DirectionalLight('#ffe9c8', 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 50 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    s.add(sun, sun.target);
    this.sun = sun;

    // Zemin: bal rengi ahşap döşeme
    const floorTex = this.planksTexture();
    floorTex.repeat.set(len / 3.6, 40 / 3.6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(len, 40), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(mid, 0, 6);
    floor.receiveShadow = true;
    s.add(floor);

    // Arka duvar: sıva + lambri (tek uzun doku)
    const wallTex = this.wallTexture();
    wallTex.repeat.set(len / 4.5, 1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, WALL_H), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }));
    wall.position.set(mid, WALL_H / 2, WALL_Z);
    wall.receiveShadow = true;
    s.add(wall);
    // tavan kirişi
    const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.45, 0.6), new THREE.MeshStandardMaterial({ color: T.wood, roughness: 0.8 }));
    beam.position.set(mid, WALL_H - 0.1, WALL_Z + 0.3);
    s.add(beam);
    // süpürgelik
    const skirting = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: T.trim, roughness: 0.6 }));
    skirting.position.set(mid, 0.11, WALL_Z + 0.04);
    s.add(skirting);

    // Pencereler, raflar, lambalar, sarmaşıklar — bir düzende tekrarlanır
    this.windows = [];
    const bays = [];
    for (let x = this.x0 + 6; x < this.x1 - 4; x += 14) bays.push(x);
    bays.forEach((x, i) => this.buildWindow(x, i));
    this.buildShelves(bays);
    this.buildCounter();
    this.buildLamps();
    this.buildIvy(bays);

    // Yolluk
    s.add(this.buildRunner(this.x0 + 4, this.x1 - 4));

    // Ön planda (kameraya yakın) bulanık objeler: saksı, un çuvalı, sepet
    this.buildForeground();

    this.decorateRoom?.();

    // Pencere ışığındaki un tozu
    s.add(
      createMotes({
        count: low ? 220 : 480,
        box: new THREE.Box3(new THREE.Vector3(-8, 0.3, WALL_Z + 0.5), new THREE.Vector3(this.endX + 8, 6.5, 3)),
        uniforms: this.uniforms,
        color: '#fff4dc',
        size: 9,
        rise: 0.04,
      }),
    );

    this.buildFinale(this.endX - 0.5);
  }

  /* ---------------------------------------------------------------- dokular */
  planksTexture() {
    const T = this.theme;
    return canvasTexture(
      512,
      512,
      (g, w, h) => {
        const r = rng(12);
        const rows = 6;
        const ph = h / rows;
        for (let i = 0; i < rows; i++) {
          let x = -r() * 200;
          while (x < w) {
            const pw = 160 + r() * 200;
            const c = new THREE.Color(T.floorA).lerp(new THREE.Color(T.floorB), r());
            g.fillStyle = `#${c.getHexString()}`;
            g.fillRect(x, i * ph, pw, ph);
            // damarlar
            g.strokeStyle = 'rgba(90,55,30,0.10)';
            g.lineWidth = 1.2;
            for (let k = 0; k < 5; k++) {
              const y = i * ph + 6 + r() * (ph - 12);
              g.beginPath();
              g.moveTo(x, y);
              g.bezierCurveTo(x + pw * 0.3, y + (r() - 0.5) * 8, x + pw * 0.7, y + (r() - 0.5) * 8, x + pw, y);
              g.stroke();
            }
            g.fillStyle = 'rgba(80,45,25,0.35)';
            g.fillRect(x, i * ph, 2, ph);
            x += pw;
          }
          g.fillStyle = 'rgba(80,45,25,0.4)';
          g.fillRect(0, i * ph, w, 2);
        }
      },
      { repeat: true },
    );
  }

  wallTexture() {
    const T = this.theme;
    // 1 doku = 4.5 birim genişlik, WALL_H yükseklik
    return canvasTexture(
      512,
      1024,
      (g, w, h) => {
        const r = rng(5);
        const y = (u) => h - (u / WALL_H) * h; // birim → piksel (alttan)
        // sıva
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, T.wallTop2);
        grd.addColorStop(1, T.wallTop);
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 1400; i++) {
          g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '160,120,90'},${0.03 + r() * 0.05})`;
          g.beginPath();
          g.arc(r() * w, r() * h, 2 + r() * 9, 0, Math.PI * 2);
          g.fill();
        }
        // lambri
        const top = y(2.3);
        g.fillStyle = T.wainscot;
        g.fillRect(0, top, w, h - top);
        // tablalar
        const pw = w / 2;
        for (let k = 0; k < 2; k++) {
          const px = k * pw + 22;
          const py = top + 40;
          const ww = pw - 44;
          const hh = h - py - 50;
          g.fillStyle = T.wainscotDark;
          g.fillRect(px, py, ww, hh);
          g.fillStyle = T.wainscot;
          g.fillRect(px + 8, py + 8, ww - 16, hh - 16);
          g.strokeStyle = 'rgba(255,255,255,0.35)';
          g.lineWidth = 3;
          g.strokeRect(px + 2, py + 2, ww - 4, hh - 4);
        }
        // sandalye pervazı
        g.fillStyle = T.trim;
        g.fillRect(0, top - 14, w, 22);
        g.fillStyle = 'rgba(0,0,0,0.08)';
        g.fillRect(0, top + 8, w, 6);
      },
      { repeat: true },
    );
  }

  ginghamTexture(c1, c2, bg = '#fffaf3', size = 512, cells = 8) {
    return canvasTexture(
      size,
      size,
      (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        const c = w / cells;
        g.globalAlpha = 0.55;
        g.fillStyle = c1;
        for (let i = 0; i < cells; i += 2) g.fillRect(i * c, 0, c, h);
        for (let j = 0; j < cells; j += 2) g.fillRect(0, j * c, w, c);
        g.globalAlpha = 0.5;
        g.fillStyle = c2;
        for (let i = 0; i < cells; i += 2) for (let j = 0; j < cells; j += 2) g.fillRect(i * c, j * c, c, c);
        g.globalAlpha = 1;
        // kumaş dokusu
        g.fillStyle = 'rgba(255,255,255,0.06)';
        for (let i = 0; i < w; i += 3) g.fillRect(i, 0, 1, h);
      },
      { repeat: true },
    );
  }

  /* ---------------------------------------------------------------- yolluk */
  buildRunner(x0, x1) {
    const T = this.theme;
    const width = 2.3;
    const pos = [];
    const uv = [];
    const idx = [];
    let k = 0;
    for (let x = x0; x <= x1; x += 0.5) {
      const z = this.pathZ(x);
      const dz = (this.pathZ(x + 0.01) - z) / 0.01;
      const len = Math.hypot(1, dz);
      for (const side of [-1, 1]) {
        pos.push(x + (-dz / len) * side * width * 0.5, 0.012, z + (1 / len) * side * width * 0.5);
        uv.push(x / width, side < 0 ? 0 : 1);
      }
      if (k > 0) {
        const a = (k - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
      512,
      (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const m = 34; // saçaklı kenar
        g.fillStyle = T.runnerBg;
        g.fillRect(0, m, w, h - m * 2);
        const cells = 8;
        const c = w / cells;
        const ch = (h - m * 2) / cells;
        g.globalAlpha = 0.5;
        g.fillStyle = T.runner;
        for (let i = 0; i < cells; i += 2) g.fillRect(i * c, m, c, h - m * 2);
        for (let j = 0; j < cells; j += 2) g.fillRect(0, m + j * ch, w, ch);
        g.globalAlpha = 0.45;
        for (let i = 0; i < cells; i += 2) for (let j = 0; j < cells; j += 2) g.fillRect(i * c, m + j * ch, c, ch);
        g.globalAlpha = 1;
        // kenar şeridi
        g.fillStyle = T.runnerEdge;
        g.fillRect(0, m, w, 10);
        g.fillRect(0, h - m - 10, w, 10);
        // püsküller
        g.strokeStyle = T.runnerBg;
        g.lineWidth = 3;
        for (let x = 4; x < w; x += 9) {
          g.beginPath();
          g.moveTo(x, m);
          g.lineTo(x + 1, m - 26);
          g.moveTo(x, h - m);
          g.lineTo(x - 1, h - m + 26);
          g.stroke();
        }
      },
      { repeat: true },
    );
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }

  /* ---------------------------------------------------------------- pencere + ışık hüzmesi */
  buildWindow(x, i) {
    const T = this.theme;
    const W = 2.6;
    const H = 3.9;
    const tex = (this._winTex ||= canvasTexture(512, 768, (g, w, h) => {
      const r = rng(31);
      const arch = (inset) => {
        g.beginPath();
        g.moveTo(inset, h - inset);
        g.lineTo(inset, w / 2);
        g.arc(w / 2, w / 2, w / 2 - inset, Math.PI, 0);
        g.lineTo(w - inset, h - inset);
        g.closePath();
      };
      // dışarısı: aydınlık bahçe
      g.save();
      arch(26);
      g.clip();
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#fffaf0');
      sky.addColorStop(0.55, '#fdeedd');
      sky.addColorStop(1, '#e9efd2');
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      // yeşillik ve pembe çiçekli ağaç
      for (let k = 0; k < 90; k++) {
        g.fillStyle = `rgba(${150 + r() * 40},${180 + r() * 40},${120 + r() * 30},${0.35 + r() * 0.3})`;
        g.beginPath();
        g.arc(r() * w, h * (0.45 + r() * 0.6), 18 + r() * 40, 0, Math.PI * 2);
        g.fill();
      }
      for (let k = 0; k < 140; k++) {
        const cx = w * (0.15 + r() * 0.75);
        const cy = h * (0.12 + r() * 0.45);
        g.fillStyle = `rgba(${240 + r() * 15},${160 + r() * 50},${180 + r() * 40},${0.45 + r() * 0.4})`;
        g.beginPath();
        g.arc(cx, cy, 6 + r() * 16, 0, Math.PI * 2);
        g.fill();
      }
      // cam parlaması
      const gl = g.createLinearGradient(0, 0, w, h);
      gl.addColorStop(0.3, 'rgba(255,255,255,0)');
      gl.addColorStop(0.45, 'rgba(255,255,255,0.35)');
      gl.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.fillStyle = gl;
      g.fillRect(0, 0, w, h);
      g.restore();
      // çerçeve ve kayıtlar
      g.strokeStyle = T.windowFrame;
      g.lineWidth = 30;
      arch(15);
      g.stroke();
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(w / 2, 20);
      g.lineTo(w / 2, h - 20);
      for (const yy of [0.42, 0.68]) {
        g.moveTo(20, h * yy);
        g.lineTo(w - 20, h * yy);
      }
      g.stroke();
      g.lineWidth = 8;
      g.beginPath();
      g.arc(w / 2, w / 2, w / 4, Math.PI, 0);
      g.stroke();
    }));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, color: '#f4f0ea' }));
    win.position.set(x, 2.55 + H / 2, WALL_Z + 0.03);
    this.scene.add(win);
    // pencere pervazı + üstünde saksı
    const sill = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.12, 0.45), new THREE.MeshStandardMaterial({ color: T.trim, roughness: 0.6 }));
    sill.position.set(x, 2.55, WALL_Z + 0.22);
    sill.castShadow = sill.receiveShadow = true;
    this.scene.add(sill);
    this.addPot(x - 0.75, 2.61, WALL_Z + 0.25, 0.85, i);
    this.addPot(x + 0.8, 2.61, WALL_Z + 0.25, 0.7, i + 3);

    // ışık hüzmesi: pencereden yere doğru
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.05, 9),
      new THREE.MeshBasicMaterial({ map: (this._beamTex ||= this.beamTexture()), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false }),
    );
    beam.position.set(x + 1.1, 2.6, WALL_Z + 3.0);
    beam.rotation.set(-0.95, 0, -0.32);
    this.scene.add(beam);
    this.windows.push({ x, beam });
  }
  beamTexture() {
    return canvasTexture(128, 512, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, 'rgba(255,240,215,0.95)');
      v.addColorStop(1, 'rgba(255,240,215,0)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in';
      const hz = g.createLinearGradient(0, 0, w, 0);
      hz.addColorStop(0, 'rgba(0,0,0,0)');
      hz.addColorStop(0.3, 'rgba(0,0,0,1)');
      hz.addColorStop(0.7, 'rgba(0,0,0,1)');
      hz.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = hz;
      g.fillRect(0, 0, w, h);
    });
  }

  /** Küçük saksı + yapraklar + çiçekler (pervaz ve tezgâhlar için) */
  addPot(x, y, z, s, seed) {
    const T = this.theme;
    const r = rng(seed + 50);
    const pots = (this._pots ||= []);
    pots.push({ x, y, z, s, color: T.pot });
    const leaves = (this._leaves ||= []);
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.16 * s;
      leaves.push({ x: x + Math.cos(a) * d, y: y + (0.28 + r() * 0.25) * s, z: z + Math.sin(a) * d * 0.6, s: s * (0.07 + r() * 0.04), c: r() < 0.5 ? '#8fa77a' : '#7d9a69' });
    }
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.13 * s;
      leaves.push({ x: x + Math.cos(a) * d, y: y + (0.42 + r() * 0.18) * s, z: z + Math.sin(a) * d * 0.6 + 0.04, s: s * (0.06 + r() * 0.03), c: T.blooms[i % T.blooms.length] });
    }
  }
  flushPots() {
    const pots = this._pots || [];
    const leaves = this._leaves || [];
    if (pots.length) {
      const geo = new THREE.CylinderGeometry(0.15, 0.11, 0.26, 16);
      geo.translate(0, 0.13, 0);
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), pots.length);
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      pots.forEach((p, i) => {
        mesh.setMatrixAt(i, m.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z));
        mesh.setColorAt(i, c.set(p.color));
      });
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
    if (leaves.length) {
      const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), leaves.length);
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      leaves.forEach((l, i) => {
        mesh.setMatrixAt(i, m.makeScale(l.s, l.s * 0.8, l.s).setPosition(l.x, l.y, l.z));
        mesh.setColorAt(i, c.set(l.c));
      });
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
  }

  /* ---------------------------------------------------------------- raflar ve kavanozlar */
  buildShelves(bays) {
    const T = this.theme;
    const r = this.r;
    const shelves = [];
    const jars = [];
    const lids = [];
    const fills = [];
    bays.forEach((bx, bi) => {
      const x = bx + 7; // iki pencere arası
      for (const [y, wd] of [
        [4.1, 3.2],
        [5.4, 3.2],
      ]) {
        shelves.push({ x, y, w: wd });
        // kavanozlar
        let jx = x - wd / 2 + 0.3;
        while (jx < x + wd / 2 - 0.3) {
          const h = 0.35 + r() * 0.3;
          const rad = 0.13 + r() * 0.07;
          jars.push({ x: jx, y: y + 0.06, z: WALL_Z + 0.35, h, rad });
          fills.push({ x: jx, y: y + 0.07, z: WALL_Z + 0.35, h: h * (0.45 + r() * 0.4), rad: rad * 0.9, c: T.jarFills[Math.floor(r() * T.jarFills.length)] });
          lids.push({ x: jx, y: y + 0.06 + h, z: WALL_Z + 0.35, rad: rad * 0.85, c: r() < 0.5 ? T.wood : T.lid });
          jx += rad * 2 + 0.12 + r() * 0.25;
        }
      }
      // rafın altında kurabiye tabağı
      this.cookieItems.push({ shape: 'circle', x: x - 0.9, y: 4.25, z: WALL_Z + 0.5, s: 0.16, rx: -1.2, chips: true });
    });
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    // raf tahtaları + konsollar
    const shelfMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.09, 0.6), new THREE.MeshStandardMaterial({ color: T.wood, roughness: 0.75 }), shelves.length);
    shelves.forEach((sh, i) => shelfMesh.setMatrixAt(i, m.makeScale(sh.w, 1, 1).setPosition(sh.x, sh.y, WALL_Z + 0.3)));
    shelfMesh.castShadow = shelfMesh.receiveShadow = true;
    const glass = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false });
    const jarGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
    jarGeo.translate(0, 0.5, 0);
    const jarMesh = new THREE.InstancedMesh(jarGeo, glass, jars.length);
    jars.forEach((j, i) => jarMesh.setMatrixAt(i, m.makeScale(j.rad, j.h, j.rad).setPosition(j.x, j.y, j.z)));
    jarMesh.renderOrder = 2;
    const fillGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
    fillGeo.translate(0, 0.5, 0);
    const fillMesh = new THREE.InstancedMesh(fillGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), fills.length);
    fills.forEach((f, i) => {
      fillMesh.setMatrixAt(i, m.makeScale(f.rad, f.h, f.rad).setPosition(f.x, f.y, f.z));
      fillMesh.setColorAt(i, c.set(f.c));
    });
    const lidGeo = new THREE.CylinderGeometry(1, 1, 0.07, 18);
    const lidMesh = new THREE.InstancedMesh(lidGeo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), lids.length);
    lids.forEach((l, i) => {
      lidMesh.setMatrixAt(i, m.makeScale(l.rad, 1, l.rad).setPosition(l.x, l.y, l.z));
      lidMesh.setColorAt(i, c.set(l.c));
    });
    for (const mesh of [shelfMesh, fillMesh, lidMesh, jarMesh]) {
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
    fillMesh.castShadow = true;
  }

  /* ---------------------------------------------------------------- sarkıt lambalar */
  buildLamps() {
    const T = this.theme;
    const items = [];
    for (let x = this.x0 + 3; x < this.x1; x += 7) items.push(new THREE.Vector3(x, 6.2 + Math.sin(x) * 0.2, WALL_Z + 2.4));
    const shadeGeo = new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    shadeGeo.scale(1, 0.75, 1);
    const shade = new THREE.InstancedMesh(shadeGeo, new THREE.MeshStandardMaterial({ color: T.lamp, roughness: 0.45, side: THREE.DoubleSide }), items.length);
    const bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1cf', toneMapped: false }), items.length);
    const cordGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
    cordGeo.translate(0, 0.5, 0);
    const cord = new THREE.InstancedMesh(cordGeo, new THREE.MeshBasicMaterial({ color: '#4b3a2e' }), items.length);
    const m = new THREE.Matrix4();
    items.forEach((p, i) => {
      shade.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      bulb.setMatrixAt(i, m.makeTranslation(p.x, p.y - 0.05, p.z));
      cord.setMatrixAt(i, m.makeScale(1, WALL_H - p.y, 1).setPosition(p.x, p.y + 0.3, p.z));
    });
    const glowTex = glowTexture();
    const glows = new THREE.Group();
    items.forEach((p) => {
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd9a0', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      g.position.set(p.x, p.y - 0.25, p.z);
      g.scale.setScalar(2.4);
      glows.add(g);
    });
    for (const mesh of [shade, bulb, cord]) {
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
    this.scene.add(glows);
  }

  /* ---------------------------------------------------------------- sarmaşıklar */
  buildIvy(bays) {
    const r = this.r;
    const leaves = [];
    bays.forEach((bx) => {
      for (const ox of [-1.9, 1.7, 5.2, 8.6]) {
        const x0 = bx + ox + (r() - 0.5);
        const len = 1.2 + r() * 2.4;
        for (let t = 0; t < len; t += 0.11) {
          leaves.push({ x: x0 + Math.sin(t * 2.3 + ox) * 0.12 + (r() - 0.5) * 0.12, y: WALL_H - 0.3 - t, z: WALL_Z + 0.55 + (r() - 0.5) * 0.2, s: 0.07 + r() * 0.05, ry: r() * 6 });
        }
      }
    });
    const geo = new THREE.SphereGeometry(1, 6, 4);
    geo.scale(1, 0.25, 0.75);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), leaves.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    leaves.forEach((l, i) => {
      q.setFromEuler(e.set(0.9 + (r() - 0.5), l.ry, (r() - 0.5) * 0.8));
      m.compose(new THREE.Vector3(l.x, l.y, l.z), q, new THREE.Vector3(l.s, l.s, l.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(['#8fae74', '#7a9c62', '#a3bf86'][i % 3]));
    });
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
  }

  /* ---------------------------------------------------------------- ön plan */
  buildForeground() {
    const r = this.r;
    // ön planda seyrek, küçük saksılar: derinlik hissi verir ama kadrajı kapatmaz
    for (let x = 2, i = 0; x < this.endX + 6; x += 11 + r() * 7, i++) {
      this.addPot(x, 0, this.pathZ(x) + 3.1 + r() * 0.5, 1.15 + r() * 0.3, i + 100);
    }
  }

  /* ---------------------------------------------------------------- duvar boyu dolaplı tezgâh */
  buildCounter() {
    const T = this.theme;
    const H = 0.95;
    const D = 0.62;
    const x0 = this.x0 + 2;
    const len = this.x1 - 2 - x0;
    const doorTex = canvasTexture(
      256,
      256,
      (g, w, h) => {
        g.fillStyle = T.cabinet;
        g.fillRect(0, 0, w, h);
        // iki kapak, çerçeveli tabla ve pirinç kulp
        for (let k = 0; k < 2; k++) {
          const x = k * (w / 2) + 10;
          const ww = w / 2 - 20;
          g.fillStyle = 'rgba(0,0,0,0.10)';
          g.fillRect(x, 16, ww, h - 40);
          g.fillStyle = T.cabinet;
          g.fillRect(x + 6, 22, ww - 12, h - 52);
          g.strokeStyle = 'rgba(255,255,255,0.35)';
          g.lineWidth = 3;
          g.strokeRect(x + 14, 30, ww - 28, h - 68);
          g.fillStyle = '#c9a063';
          g.beginPath();
          g.arc(k ? x + 16 : x + ww - 16, h * 0.42, 7, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.5)';
          g.beginPath();
          g.arc(k ? x + 14 : x + ww - 18, h * 0.42 - 2, 2.5, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = 'rgba(60,40,25,0.25)';
        g.fillRect(0, h - 18, w, 18);
      },
      { repeat: true },
    );
    doorTex.repeat.set(len / 1.5, 1);
    const front = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.7 });
    const plain = new THREE.MeshStandardMaterial({ color: T.cabinet, roughness: 0.7 });
    // kutunun yalnızca ön yüzü dokulu (BoxGeometry yüz sırası: +x -x +y -y +z -z)
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, H, D), [plain, plain, plain, plain, front, plain]);
    body.position.set(x0 + len / 2, H / 2, WALL_Z + D / 2);
    const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, D + 0.12), new THREE.MeshStandardMaterial({ color: T.wood, roughness: 0.55 }));
    top.position.set(x0 + len / 2, H + 0.035, WALL_Z + D / 2 + 0.04);
    for (const m of [body, top]) {
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
    }
    this.counterTop = H + 0.07;
    // tezgâh üstünde: fanuslu kurabiye standları, kavanozlar, tabaklar
    const r = rng(77);
    const y = this.counterTop;
    const z = WALL_Z + D / 2;
    for (let x = x0 + 2; x < x0 + len - 2; x += 3.2 + r() * 2.6) {
      const kind = r();
      if (kind < 0.45) {
        this.addStand(new THREE.Vector3(x, y, z), 50 + Math.floor(r() * 50));
      } else {
        // üst üste kurabiyeler
        const n = 3 + Math.floor(r() * 4);
        for (let k = 0; k < n; k++) {
          this.cookieItems.push({ shape: T.pileShapes[k % T.pileShapes.length], x: x + (r() - 0.5) * 0.06, y: y + 0.03 + k * 0.07, z, s: 0.2, rx: -Math.PI / 2, rz: r() * 6, chips: T.chips, icing: T.icings ? T.icings[Math.floor(r() * T.icings.length)] : null });
        }
      }
    }
  }

  /* ---------------------------------------------------------------- sergi: şövale + arkada masa */
  decorateExhibit(g, { w, h, centerY, index }) {
    const T = this.theme;
    const r = rng(300 + index);
    const wood = (this._woodMat ||= new THREE.MeshStandardMaterial({ color: T.easel, roughness: 0.75 }));
    const legGeo = (this._legGeo ||= new THREE.CylinderGeometry(0.035, 0.045, 1, 6));
    const top = centerY + h / 2 + 0.05;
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

    // arkada pötikare örtülü masa: üstünde kek standı, kurabiye kavanozu, tabak
    const clothTex = (this._cloth ||= this.ginghamTexture(T.cloth, T.cloth, '#fffaf3', 256, 8));
    const tableW = w + 1.9;
    const table = new THREE.Group();
    table.position.set(0, 0, -1.25);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(tableW, 1.0, 1.1), (this._clothMat ||= new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.95 })));
    cloth.position.y = 0.5;
    cloth.castShadow = cloth.receiveShadow = true;
    table.add(cloth);
    g.add(table);
    const wp = new THREE.Vector3();
    const place = (lx, ly, lz) => {
      wp.set(lx, ly, lz - 1.25);
      return g.localToWorld(wp.clone());
    };
    g.updateMatrixWorld(true);
    // kek standı + fanus (sol uç)
    const standL = place(-tableW / 2 + 0.45, 1.0, 0.1);
    this.addStand(standL, index);
    // sağ uç: kurabiye yığını
    const pile = place(tableW / 2 - 0.45, 1.0, 0.05);
    for (let k = 0; k < 4; k++) {
      this.cookieItems.push({ shape: T.pileShapes[(index + k) % T.pileShapes.length], x: pile.x + (r() - 0.5) * 0.05, y: pile.y + 0.05 + k * 0.075, z: pile.z, s: 0.26 - k * 0.012, rx: -Math.PI / 2 + (r() - 0.5) * 0.1, rz: r() * 6, chips: T.chips, icing: T.icings ? T.icings[(index + k) % T.icings.length] : null, sprinkles: !!T.icings && k === 3 });
    }
    void r;
  }

  /** Ayaklı kek standı + cam fanus + içinde kurabiyeler */
  addStand(p, seed) {
    const T = this.theme;
    const g = new THREE.Group();
    g.position.copy(p);
    const mat = (this._standMat ||= new THREE.MeshStandardMaterial({ color: T.stand, roughness: 0.35 }));
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.04, 28), mat);
    plate.position.y = 0.24;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.13, 0.24, 14), mat);
    stem.position.y = 0.12;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      (this._domeMat ||= new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false })),
    );
    dome.scale.y = 1.15;
    dome.position.y = 0.26;
    dome.renderOrder = 3;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mat);
    knob.position.y = 0.66;
    plate.castShadow = stem.castShadow = true;
    g.add(plate, stem, dome, knob);
    this.scene.add(g);
    const r = rng(seed + 9);
    for (let k = 0; k < 3; k++) {
      this.cookieItems.push({ shape: T.pileShapes[(seed + k) % T.pileShapes.length], x: p.x + (k - 1) * 0.15, y: p.y + 0.3 + (k === 1 ? 0.06 : 0), z: p.z + (r() - 0.5) * 0.1, s: 0.11, rx: -1.0, rz: (r() - 0.5) * 0.5, chips: T.chips, icing: T.icings ? T.icings[(seed + k) % T.icings.length] : null });
    }
  }

  async buildExhibits() {
    await super.buildExhibits();
    // tüm kurabiyeler tek seferde (birkaç çizim çağrısı)
    this.flushPots();
    if (this.cookieItems.length) this.scene.add(createCookies(this.cookieItems, { seed: 3 }));
  }

  /* ---------------------------------------------------------------- tabelalar */
  makeSign(text, { w = 2.3, sub = '' } = {}) {
    const T = this.theme;
    const W = 720;
    const H = 230;
    const tex = canvasTexture(W, H, (g) => {
      // fistolu (apron gibi) kenar
      g.fillStyle = T.signEdge;
      const r = 22;
      g.beginPath();
      g.roundRect(r, r, W - r * 2, H - r * 2, 30);
      g.fill();
      for (let x = r; x <= W - r; x += 36) {
        g.beginPath();
        g.arc(x, r, 18, 0, Math.PI * 2);
        g.arc(x, H - r, 18, 0, Math.PI * 2);
        g.fill();
      }
      for (let y = r; y <= H - r; y += 36) {
        g.beginPath();
        g.arc(r, y, 18, 0, Math.PI * 2);
        g.arc(W - r, y, 18, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = T.signBg;
      g.beginPath();
      g.roundRect(r + 14, r + 14, W - (r + 14) * 2, H - (r + 14) * 2, 22);
      g.fill();
      g.strokeStyle = T.signEdge;
      g.lineWidth = 4;
      g.setLineDash([3, 12]);
      g.lineCap = 'round';
      g.beginPath();
      g.roundRect(r + 28, r + 28, W - (r + 28) * 2, H - (r + 28) * 2, 16);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = T.ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 600 74px Fraunces, Georgia, serif';
      g.fillText(text, W / 2, H / 2 + (sub ? -14 : 4), W - 130);
      if (sub) {
        g.font = '800 26px Nunito, sans-serif';
        g.fillStyle = T.accent;
        g.fillText(sub.toLocaleUpperCase('tr'), W / 2, H / 2 + 50);
      }
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, w * (H / W)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  }

  /** Kategori girişi: tavandan iplerle sarkan tabela + iki yana uzanan flama */
  buildGate(x, text) {
    const T = this.theme;
    const z = this.pathZ(x) - 0.4;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const y = 3.55;
    const sign = this.makeSign(text);
    sign.position.y = y;
    g.add(sign);
    const rope = new THREE.MeshBasicMaterial({ color: '#8a6a4f' });
    for (const sx of [-0.85, 0.85]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, WALL_H - y, 4), rope);
      c.position.set(sx, y + (WALL_H - y) / 2, 0);
      g.add(c);
    }
    this.scene.add(g);
    this.buildBunting(new THREE.Vector3(x - 6, 6.4, WALL_Z + 1.5), new THREE.Vector3(x - 1.1, y + 0.3, z), T.bunting);
    this.buildBunting(new THREE.Vector3(x + 1.1, y + 0.3, z), new THREE.Vector3(x + 6, 6.4, WALL_Z + 1.5), T.bunting);
    (this.signs ||= []).push({ group: g, phase: x });
  }

  buildBunting(a, b, colors) {
    const n = 11;
    const flags = [];
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * 0.55; // sarkma
      pts.push(p);
      if (i < n) flags.push(t);
    }
    const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4), new THREE.MeshBasicMaterial({ color: '#8a6a4f' }));
    this.scene.add(line);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.38, 0], 3));
    tri.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(tri, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), n);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let i = 0; i < n; i++) {
      const p = curve.getPoint((i + 0.5) / n);
      m.makeRotationY(-0.15).setPosition(p);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(colors[i % colors.length]));
    }
    mesh.computeBoundingSphere();
    this.scene.add(mesh);
  }

  /** Yolun sonu: alt sınıf özelleştirir */
  buildFinale() {}

  onUpdate(dt, time) {
    const c = this.character.group.position;
    this.sun.position.set(c.x - 6, 12, c.z + 9);
    this.sun.target.position.set(c.x + 1, 0, c.z - 2);
    this.signs?.forEach((sg) => (sg.group.rotation.z = Math.sin(time * 0.8 + sg.phase) * 0.012));
    this.windows?.forEach((w, i) => (w.beam.material.opacity = 0.19 + Math.sin(time * 0.5 + i) * 0.03));
  }
}
