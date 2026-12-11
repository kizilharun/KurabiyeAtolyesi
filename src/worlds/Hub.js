import * as THREE from 'three';
import gsap from 'gsap';
import { createSky } from '../core/Sky.js';
import { Character } from '../core/Character.js';
import { createGrass, createFlowerField, createTrees, createMotes, Butterfly, blob, createSkyClouds } from '../core/nature.js';
import { BalloonField, archItems } from '../core/balloons.js';
import { damp, rng, isMobile } from '../core/utils.js';
import { createCookies, createGroundSprinkles, createWindmill } from '../core/cookies.js';

const R = 6.2; // ada yarıçapı

/**
 * Giriş: bulutların üstünde yüzen dev bir kurabiye-ada.
 * Sol yarısı şeker hamuru kaplı "Konsept Kurabiyeler", sağ yarısı buğday tarlası "Tereyağlı Klasikler".
 * Ortada kurabiye kulesi ve tepsisiyle karakterimiz.
 */
export class Hub {
  constructor(ctx) {
    this.ctx = ctx;
    this.mobile = isMobile();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 1500);
    this.uniforms = { uTime: { value: 0 }, uChar: { value: new THREE.Vector3() } };
    this.pointer = new THREE.Vector2(-9, -9);
    this.parallax = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.hovered = null;
    this.portals = {};
    this.followers = [];
    this.busy = false;
    this.camPos = new THREE.Vector3(0, 3.4, 13);
    this.camLook = new THREE.Vector3(0, 1.5, 0);
    this.camOverride = null;
  }

  async init() {
    const s = this.scene;
    const U = this.uniforms;
    const r = rng(5);
    const pick = (a) => a[Math.floor(r() * a.length)];
    s.fog = new THREE.Fog('#fdf0ea', 30, 120);
    s.environment = this.ctx.envMap;
    s.environmentIntensity = 0.5;

    const sky = createSky({ top: '#f1c6c9', horizon: '#fff2e2', bottom: '#fdeee6', sun: '#ffe9c4', sunDir: new THREE.Vector3(0.2, 0.25, -1), sunGlow: 0.6 });
    s.add(sky);
    this.followers.push(sky);
    s.add(createSkyClouds({ count: 14, xRange: [-220, 220], y: [20, 80], z: -260, tint: '255,252,250' }));

    s.add(new THREE.HemisphereLight('#fffaf4', '#f2c6d3', 1.25));
    const sun = new THREE.DirectionalLight('#fff3e3', 2.0);
    sun.position.set(5, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    s.add(sun);

    // Ada üst yüzeyi: sol pembe şeker hamuru, sağ altın buğday
    const top = new THREE.CircleGeometry(R, 96, 0, Math.PI * 2);
    top.rotateX(-Math.PI / 2);
    const tp = top.attributes.position;
    const cols = new Float32Array(tp.count * 3);
    const pink = new THREE.Color('#fbd3e0');
    const green = new THREE.Color('#d6b05a');
    const c = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i);
      const t = THREE.MathUtils.smoothstep(x, -0.8, 0.8);
      c.copy(pink).lerp(green, t);
      c.toArray(cols, i * 3);
      tp.setY(i, Math.sin(x * 0.8) * 0.03);
    }
    top.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    top.computeVertexNormals();
    const topMesh = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    topMesh.receiveShadow = true;
    s.add(topMesh);

    // Kurabiye gibi kızarmış hamur kenarı
    const side = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.82, 1.1, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#e5ad66', roughness: 0.85 }));
    side.position.y = -0.55;
    s.add(side);
    const rimMat = new THREE.MeshStandardMaterial({ color: '#d99a52', roughness: 0.8 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 12, 120), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02;
    s.add(rim);

    // Adanın altındaki bulutlar
    const puffs = [];
    for (let i = 0; i < 140; i++) {
      const a = r() * Math.PI * 2;
      const d = R * (0.3 + r() * 0.8);
      puffs.push({ x: Math.cos(a) * d, y: -1.1 - r() * 1.4, z: Math.sin(a) * d, s: 0.8 + r() * 1.1 });
    }
    // uzaktaki bulut denizi
    for (let i = 0; i < 160; i++) {
      const x = (r() - 0.5) * 140;
      const z = -10 - r() * 90;
      puffs.push({ x, y: -6 - r() * 4, z, s: 3 + r() * 5 });
    }
    const puffMesh = new THREE.InstancedMesh(blob(1, 2, 2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffe9ef', emissiveIntensity: 0.3 }), puffs.length);
    const m = new THREE.Matrix4();
    puffs.forEach((p, i) => puffMesh.setMatrixAt(i, m.makeScale(p.s * 1.2, p.s * 0.7, p.s).setPosition(p.x, p.y, p.z)));
    s.add(puffMesh);

    // Sağ yarı: buğday + gelincik + sonbahar ağaçları
    const inIsland = (x, z, pad = 0.4) => x * x + z * z < (R - pad) ** 2;
    s.add(
      createGrass({
        count: this.mobile ? 6000 : 14000,
        uniforms: U,
        base: '#9a772c',
        tip: '#ecc865',
        tip2: '#f8e0a0',
        place: (i, rr) => {
          const x = 0.2 + rr() * R;
          const z = (rr() - 0.5) * 2 * R;
          if (!inIsland(x, z, 0.25)) return null;
          // pembe tarafa ve karakterin önüne doğru yumuşakça seyrelsin
          const edge = THREE.MathUtils.smoothstep(x, 0.3, 2.2) * THREE.MathUtils.smoothstep(R - Math.hypot(x, z), 0.2, 1.4);
          const clear = Math.hypot((x - 1.2) * 0.8, z - 1.1) < 1.3 ? 0.15 : 1;
          if (rr() > edge * clear) return null;
          return { x, y: 0, z, h: (0.14 + rr() * 0.22) * (0.5 + edge * 0.5) };
        },
      }),
    );
    const lists = { daisy: [], cosmos: [], tulip: [], lavender: [], rose: [], pom: [] };
    const fc = { daisy: ['#ffffff'], cosmos: ['#e8483b', '#f0614a'], tulip: ['#ffd27a', '#fff0b8'], lavender: ['#6f8fe0'], rose: ['#f6b48f', '#fff0e0'], pom: ['#ffe08a'] };
    for (let i = 0; i < 360; i++) {
      const x = 0.8 + r() * R;
      const z = (r() - 0.5) * 2 * R;
      if (!inIsland(x, z, 0.5) || (Math.abs(z - 0.9) < 1.0 && x < 2.6) || (Math.abs(x - 3.3) < 1.6 && z > -2.2 && z < -0.6)) continue;
      if (r() > THREE.MathUtils.smoothstep(x, 0.8, 2.6)) continue; // kenarda seyrelt
      const type = pick(Object.keys(lists));
      lists[type].push({ x, y: 0, z, s: 0.9 + r() * 0.5, ry: r(), color: pick(fc[type]) });
    }
    createFlowerField(lists, U).forEach((mm) => s.add(mm));
    createTrees(
      [
        { x: 2.0, y: 0, z: -4.8, s: 0.75, ry: 2, variant: 1, color: '#e3a04a' },
        { x: 5.5, y: 0, z: -0.9, s: 0.6, ry: 3, variant: 2, color: '#c9a24c' },
      ],
      U,
    ).forEach((mm) => s.add(mm));

    // Sağ arkada küçük yel değirmeni
    this.mill = createWindmill({ scale: 0.62 });
    this.mill.group.position.set(4.3, 0, -3.7);
    this.mill.group.rotation.y = -0.5;
    s.add(this.mill.group);

    // Sol yarı: krema tepecikleri + renkli şekerler + balon demetleri
    const lp = [];
    for (let i = 0; i < 60; i++) {
      const x = -0.8 - r() * R;
      const z = (r() - 0.5) * 2 * R;
      if (!inIsland(x, z, 0.6) || (Math.abs(x + 3.3) < 1.7 && z > -2.2 && z < -0.6) || (Math.abs(z - 0.9) < 1.0 && x > -2.6)) continue;
      lp.push({ x, y: 0.05, z, s: 0.25 + r() * 0.35 });
    }
    const lpMesh = new THREE.InstancedMesh(blob(1, 2, 4), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffe3ec', emissiveIntensity: 0.12 }), lp.length);
    const creams = ['#ffffff', '#fbd6e2', '#e3f5ea', '#fff3cf', '#ece2ff'];
    lp.forEach((p, i) => {
      lpMesh.setMatrixAt(i, m.makeScale(p.s * 1.3, p.s * 0.7, p.s).setPosition(p.x, p.y, p.z));
      lpMesh.setColorAt(i, c.set(creams[i % creams.length]));
    });
    const sprinkles = [];
    for (let i = 0; i < 420; i++) {
      const x = -0.6 - r() * R;
      const z = (r() - 0.5) * 2 * R;
      if (!inIsland(x, z, 0.4) || (Math.abs(z - 1.1) < 0.7 && x > -1.2)) continue;
      sprinkles.push({ x, y: 0.01, z, ry: r() * 6.28 });
    }
    s.add(createGroundSprinkles(sprinkles, { size: 1.2 }));

    // Ortada kurabiye kulesi + etrafta dev kurabiyeler
    const cookies = [];
    const stack = [
      { shape: 'scallop', s: 0.95, chips: false },
      { shape: 'circle', s: 0.85, chips: true },
      { shape: 'scallop', s: 0.78, icing: '#f9c5d5', sprinkles: true },
      { shape: 'circle', s: 0.68, chips: true },
      { shape: 'circle', s: 0.58, icing: '#ffffff', sprinkles: true },
    ];
    let sy = 0.02;
    stack.forEach((it, i) => {
      const th = it.s * 0.3 + (it.icing ? 0.03 : 0);
      cookies.push({ ...it, x: (r() - 0.5) * 0.12, y: sy + th * 0.5, z: -3.2 + (r() - 0.5) * 0.12, rx: -Math.PI / 2 + (r() - 0.5) * 0.06, rz: r() * 6 });
      sy += th;
    });
    // tepedeki kalp: dik duruyor
    cookies.push({ shape: 'heart', x: 0, y: sy + 0.55, z: -3.2, s: 0.55, rx: -0.12, icing: '#f6a9c0', sprinkles: true });
    // yaslanmış dev kurabiyeler
    cookies.push({ shape: 'star', x: -1.55, y: 0.66, z: -4.1, s: 0.68, rx: -0.3, ry: 0.35, icing: '#cfe9ff', sprinkles: true });
    cookies.push({ shape: 'circle', x: 1.6, y: 0.66, z: -4.2, s: 0.68, rx: -0.3, ry: -0.35, chips: true });
    cookies.push({ shape: 'heart', x: -5.0, y: 0.4, z: 0.2, s: 0.42, rx: -0.35, ry: 0.6, icing: '#fff1b8', sprinkles: true });
    cookies.push({ shape: 'circle', x: 5.0, y: 0.06, z: 1.6, s: 0.4, rx: -Math.PI / 2 + 0.1, chips: true });
    cookies.push({ shape: 'scallop', x: 4.5, y: 0.06, z: 2.3, s: 0.3, rx: -Math.PI / 2 + 0.2, rz: 1 });
    s.add(createCookies(cookies, { seed: 9 }));
    lpMesh.castShadow = lpMesh.receiveShadow = true;
    s.add(lpMesh);

    const SOFT = ['#f9c5d5', '#ffffff', '#fde4ec', '#e7d8ff', '#f6a9c0'];
    const floatItems = [];
    [
      [-4.6, 1.2],
      [-2.0, 3.2],
      [-5.2, -2.4],
    ].forEach(([ax, az]) => {
      const anchor = new THREE.Vector3(ax, 0.05, az);
      for (let i = 0; i < 5; i++) {
        floatItems.push({
          x: ax + (r() - 0.5) * 0.8,
          y: 2.2 + r() * 0.9,
          z: az + (r() - 0.5) * 0.6,
          s: 0.26 + r() * 0.1,
          color: pick(SOFT),
          kind: r() < 0.2 ? 'pearl' : 'latex',
          string: 1,
          anchor,
          bob: 0.1,
          sway: 0.1,
          phase: r() * 6,
        });
      }
    });
    // gökyüzünde uçuşanlar (solda yoğun)
    for (let i = 0; i < 46; i++) {
      const x = -4 - r() * 22 + (r() < 0.25 ? 18 : 0);
      floatItems.push({ x, y: 4 + r() * 10, z: -6 - r() * 22, s: 0.4 + r() * 0.5, color: pick(SOFT), kind: r() < 0.15 ? 'pearl' : 'latex', string: 1.2 + r(), bob: 0.3, sway: 0.2, phase: r() * 6 });
    }
    this.floating = new BalloonField(floatItems, { castShadow: true });
    s.add(this.floating.group);

    // Kapılar
    this.portals.concept = this.makePortal('concept', new THREE.Vector3(-3.3, 0, -1.4), ['#ffd3e2', '#ffffff'], r);
    this.portals.classics = this.makePortal('classics', new THREE.Vector3(3.3, 0, -1.4), ['#ffdc8f', '#fff6dc'], r);

    // Kelebekler ve ışıltılar
    this.butterflies = [
      ['#f39a4a', '#fff1d6'],
      ['#fcd77f', '#fff9e6'],
      ['#f7a8c4', '#fff4f8'],
    ].map((col, i) => {
      const b = new Butterfly(i * 2.3 + 1, col);
      b.group.position.set(3, 1.5, 0);
      s.add(b.group);
      return b;
    });
    s.add(createMotes({ count: 260, box: new THREE.Box3(new THREE.Vector3(-8, 0.2, -6), new THREE.Vector3(8, 6, 4)), uniforms: U, color: '#fff8e6', size: 10, rise: 0.1 }));

    // Karakter
    this.character = new Character(this.ctx.charTex, { height: 1.7, shadowColor: 'rgba(150,90,100,0.45)' });
    this.character.group.position.set(0, 0.02, 1.1);
    s.add(this.character.group);
    this.charX = 0;
    this.prevCharX = 0;

    this.resize();
  }

  makePortal(key, pos, colors, r) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = key === 'concept' ? 0.28 : -0.28;
    const legs = 0.8;
    const rad = 1.25;

    // kapı içi: dönen pastel ışık
    const shape = new THREE.Shape();
    shape.moveTo(-rad, 0);
    shape.lineTo(-rad, legs);
    shape.absarc(0, legs, rad, Math.PI, 0, true);
    shape.lineTo(rad, 0);
    shape.lineTo(-rad, 0);
    const geo = new THREE.ShapeGeometry(shape, 48);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.uniforms.uTime,
        uA: { value: new THREE.Color(colors[0]) },
        uB: { value: new THREE.Color(colors[1]) },
        uHover: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uHover;
        uniform vec3 uA, uB;
        varying vec2 vP;
        void main() {
          vec2 p = (vP - vec2(0.0, ${(legs * 0.9).toFixed(2)})) / ${rad.toFixed(2)};
          float r = length(p);
          float a = atan(p.y, p.x);
          float swirl = sin(a * 3.0 + r * 7.0 - uTime * 1.6) * 0.5 + 0.5;
          float swirl2 = sin(a * 5.0 - r * 9.0 + uTime * 1.1) * 0.5 + 0.5;
          vec3 col = mix(uA, uB, swirl * 0.55 + swirl2 * 0.25);
          col += vec3(1.0) * pow(max(1.0 - r, 0.0), 2.0) * (0.55 + uHover * 0.5);
          float sparkle = pow(fract(sin(dot(floor(vP * 40.0), vec2(12.9, 78.2))) * 43758.5), 30.0) * (0.5 + 0.5 * sin(uTime * 4.0 + vP.x * 20.0));
          col += sparkle * 0.8;
          gl_FragColor = vec4(col, 0.9);
          #include <colorspace_fragment>
        }`,
    });
    const door = new THREE.Mesh(geo, mat);
    door.position.z = -0.05;
    door.userData.portal = key;
    g.add(door);

    // Kemer
    if (key === 'concept') {
      const items = archItems({ x: 0, y: 0, z: 0, radius: rad + 0.15, legs, palette: ['#f9c5d5', '#ffffff', '#f6a9c0', '#fde4ec', '#e7d8ff'], rand: r, density: 1.1, axis: 'x' });
      const field = new BalloonField(items, { castShadow: true, dynamic: false });
      g.add(field.group);
      this.portalField = field;
    } else {
      const leaves = [];
      const blooms = [];
      const steps = 70;
      const L = legs * 2 + Math.PI * (rad + 0.15);
      for (let i = 0; i <= steps; i++) {
        const sArc = (i / steps) * L;
        let x;
        let y;
        const rr = rad + 0.15;
        if (sArc < legs) {
          x = -rr;
          y = sArc;
        } else if (sArc < legs + Math.PI * rr) {
          const a = Math.PI - (sArc - legs) / rr;
          x = Math.cos(a) * rr;
          y = legs + Math.sin(a) * rr;
        } else {
          x = rr;
          y = legs - (sArc - legs - Math.PI * rr);
        }
        for (let k = 0; k < 3; k++) leaves.push(new THREE.Vector3(x + (r() - 0.5) * 0.35, y + (r() - 0.5) * 0.3, (r() - 0.5) * 0.3));
        if (i % 2 === 0) blooms.push(new THREE.Vector3(x + (r() - 0.5) * 0.3, y + (r() - 0.5) * 0.25, 0.15 + r() * 0.1));
      }
      const leafMesh = new THREE.InstancedMesh(blob(0.15, 1, 9), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), leaves.length);
      const bloomMesh = new THREE.InstancedMesh(blob(0.11, 1, 10), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55 }), blooms.length);
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      const pal = ['#e8483b', '#ffffff', '#f0614a', '#fff1a8', '#6f8fe0'];
      leaves.forEach((p, i) => leafMesh.setMatrixAt(i, m.makeScale(0.55 + r() * 0.3, 1.2 + r() * 0.5, 0.6).setPosition(p)));
      leaves.forEach((_, i) => leafMesh.setColorAt(i, c.set(['#e0b552', '#f0cd6e', '#c99a3e'][i % 3])));
      blooms.forEach((p, i) => {
        bloomMesh.setMatrixAt(i, m.makeScale(1 + r() * 0.6, 1 + r() * 0.6, 0.8).setPosition(p));
        bloomMesh.setColorAt(i, c.set(pal[i % pal.length]));
      });
      leafMesh.castShadow = bloomMesh.castShadow = true;
      g.add(leafMesh, bloomMesh);
    }

    // kapı önü taş basamak
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.1, 40), new THREE.MeshStandardMaterial({ color: key === 'concept' ? '#fbd3e0' : '#f3dcae', roughness: 0.7 }));
    step.scale.z = 0.5;
    step.position.set(0, 0.05, 0.45);
    step.receiveShadow = true;
    g.add(step);

    this.scene.add(g);
    return { group: g, door, mat, hover: 0, key };
  }

  resize() {
    const a = innerWidth / innerHeight;
    this.camera.aspect = a;
    this.portrait = a < 0.9;
    this.camera.fov = this.portrait ? 62 : 38;
    this.camera.updateProjectionMatrix();
  }

  setPointer(nx, ny) {
    this.pointer.set(nx, ny);
    this.parallax.set(nx, ny);
  }

  pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([this.portals.concept.door, this.portals.classics.door], false)[0];
    return hit ? hit.object.userData.portal : null;
  }

  portalScreenPos(key) {
    const p = this.portals[key];
    const v = new THREE.Vector3(0, -0.05, 0.6);
    p.group.localToWorld(v);
    v.project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }

  /** Karakter kapıya yürür, kamera içeri dalar */
  enter(key) {
    if (this.busy) return Promise.resolve();
    this.busy = true;
    const p = this.portals[key];
    const target = p.group.position.clone();
    return new Promise((resolve) => {
      const state = { x: this.charX, z: this.character.group.position.z, k: 0 };
      gsap.to(state, {
        x: target.x * 0.86,
        z: target.z + 0.5,
        k: 1,
        duration: 2.1,
        ease: 'power1.inOut',
        onUpdate: () => {
          this.charX = state.x;
          this.character.group.position.z = state.z;
          this.camOverride = state.k;
          this.enterKey = key;
        },
        onComplete: resolve,
      });
    });
  }

  update(dt, time) {
    this.uniforms.uTime.value = time;

    // karakter
    const ch = this.character;
    const dist = this.charX - this.prevCharX;
    this.prevCharX = this.charX;
    ch.group.position.x = this.charX;
    this.uniforms.uChar.value.copy(ch.group.position);
    // bakış yönü: üzerine gelinen kapıya dön
    if (Math.abs(dist) < 1e-4 && this.hovered) ch.dir = this.hovered === 'classics' ? 1 : -1;
    ch.update(dt, dist, this.camera);

    // kamera
    const k = this.portrait ? 1.7 : 1;
    const base = new THREE.Vector3(this.parallax.x * 0.9, 3.4 + this.parallax.y * 0.4 + (k - 1) * 1.5, 13 * k);
    const look = new THREE.Vector3(this.parallax.x * 0.2, this.portrait ? 3.6 : 1.5, 0);
    if (this.camOverride != null) {
      const p = this.portals[this.enterKey].group.position;
      const t = this.camOverride * this.camOverride;
      base.lerp(new THREE.Vector3(p.x * 0.9, 1.6, p.z + 2.2), t);
      look.lerp(new THREE.Vector3(p.x, 1.4, p.z - 1), t);
    }
    base.x += Math.sin(time * 0.25) * 0.3;
    this.camPos.lerp(base, 1 - Math.exp(-3 * dt));
    this.camLook.lerp(look, 1 - Math.exp(-4 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // kapı hover
    if (!this.busy && this.pointer.x > -2) this.hovered = this.pick();
    for (const p of Object.values(this.portals)) {
      p.hover = damp(p.hover, this.hovered === p.key || (this.busy && this.enterKey === p.key) ? 1 : 0, 6, dt);
      p.mat.uniforms.uHover.value = p.hover;
      p.group.scale.setScalar(1 + p.hover * 0.05);
    }

    this.floating.update(dt, time);
    this.mill.update(dt);
    this.portalField?.update(dt, time);
    this.butterflies.forEach((b) => b.update(dt, time, new THREE.Vector3(2.5, 0.3, -1)));
    for (const o of this.followers) o.position.copy(this.camera.position);
  }
}
